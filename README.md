# LaoBank Simulator

A full-stack **mock banking system** for learning and testing payment APIs: accounts,
atomic transfers, signed QR payments, merchant payment requests and HMAC-signed
webhooks with retries.

> **This is a simulation.** It connects to no real bank, no real account and no real
> payment network. Every balance in the system is virtual test money.

```
Frontend  http://localhost:5173      React + TypeScript + Vite + Tailwind
Backend   http://localhost:3100      Node + Express + TypeScript + Zod
Merchant  http://localhost:4100      Mock callback server (webhook receiver)
Database  Supabase                   PostgreSQL + Auth + RLS + Realtime
```

---

## 1. Architecture

```
                          +------------------------------------------+
                          |  BROWSER  (http://localhost:5173)        |
                          |                                          |
                          |  React SPA                               |
                          |   - React Router (role-aware routes)     |
                          |   - Zustand (session, toasts)            |
                          |   - React Hook Form + Zod (forms)        |
                          |   - html5-qrcode (camera + image scan)   |
                          |   - qrcode (QR rendering)                |
                          +------+-----------------------+-----------+
                                 |                       |
                Axios + Bearer JWT                  anon key
                (ALL reads and writes)        (Realtime subscribe only)
                                 |                       |
                                 v                       |
      +--------------------------------------------+     |
      |  API  (http://localhost:3100)              |     |
      |                                            |     |
      |  routes/      thin HTTP surface            |     |
      |  middleware/  auth - roles - rate limit -  |     |
      |               Zod validation - errors      |     |
      |  services/    business rules               |     |
      |  utils/       PIN hash - HMAC - QR codec   |     |
      |                                            |     |
      |  Holds the SERVICE ROLE key.               |     |
      |  Never shipped to the browser.             |     |
      +------+-------------------------+-----------+     |
             |                         |                 |
  service role (bypasses RLS)   POST + HMAC signature    |
             |                         |                 |
             v                         v                 |
+------------------------------+  +---------------------- + -------+
|  SUPABASE / POSTGRESQL       |  |  MERCHANT CALLBACK SERVER      |
|                              |  |  (http://localhost:4100)       |
|  Auth (email + password)     |  |                                |
|  8 tables + idempotency keys |  |  POST /api/webhook/payment     |
|  RLS on every table          |  |   1. verify X-Bank-Signature   |
|                              |  |   2. log payload               |
|  SQL functions own the money:|  |   3. answer per WEBHOOK_MODE   |
|   - transfer_funds()         |  |      (ok / fail / timeout /    |
|   - pay_payment_request()    |  |       flaky)                   |
|   - create_bank_account()    |  +--------------------------------+
|   - expire_payment_requests()|
|   - admin_stats()            |
|                              |
|  Realtime publication -------+------------> browser (RLS applies)
+------------------------------+
```

**Why the money lives in SQL.** `transfer_funds()` locks both accounts in a
deterministic order, checks the balance while holding the locks, then writes the
debit, the credit, the transaction row and both notifications. One function call is
one PostgreSQL transaction, so "sender debited, receiver never credited" cannot
happen. Nothing outside those functions is allowed to write `bank_accounts.balance`.

---

## 2. Database relationships

```
auth.users
    | 1:1
    v
profiles ------------< bank_accounts ------+--< transactions (sender_account_id)
    |  |  |                   |            +--< transactions (receiver_account_id)
    |  |  |                   |
    |  |  |                   +-- settlement_account_id --+
    |  |  |                                              |
    |  |  +----< notifications                           |
    |  +-------< audit_logs                              |
    |                                                    |
    +-----------< merchants <-----------------------------+
                     |
                     +--< payment_requests --< transactions.payment_request_id
                     |            |
                     |            +--< webhook_logs.payment_request_id
                     +--< webhook_logs

idempotency_keys      (standalone; keyed by the client-supplied request key)
```

| Table              | Rows are owned by | Written by                         |
| ------------------ | ----------------- | ---------------------------------- |
| `profiles`         | the user          | API (registration, PIN change)     |
| `bank_accounts`    | the user          | **SQL functions only**             |
| `transactions`     | both parties      | **SQL functions only**             |
| `merchants`        | the merchant user | API                                |
| `payment_requests` | the merchant      | API + `pay_payment_request()`      |
| `webhook_logs`     | the merchant      | API (one row per delivery attempt) |
| `notifications`    | the user          | SQL functions + API                |
| `audit_logs`       | the actor         | API                                |

---

## 3. Setup

### 3.1 Create the Supabase project

Either a cloud project (<https://supabase.com/dashboard>) or the local CLI
(`supabase start`). You need three values:

| Value                       | Where to find it                  | Goes to                  |
| --------------------------- | --------------------------------- | ------------------------ |
| Project URL                 | Settings -> API -> Project URL    | backend **and** frontend |
| `anon` / publishable key    | Settings -> API -> Project keys   | backend **and** frontend |
| `service_role` / secret key | Settings -> API -> Project keys   | **backend only**         |

> The `service_role` key bypasses Row Level Security. It must never appear in
> `frontend/.env`, in the browser, or in a commit.

### 3.2 Apply the schema

Three ways, in order of convenience.

**a. The bundled migration runner** (no CLI, no dashboard):

```bash
# backend/.env needs DATABASE_URL - dashboard -> Project Settings -> Database
#   -> Connection string -> URI, with [YOUR-PASSWORD] replaced
cd backend
npm run migrate            # applies every migration, in order
npm run migrate 0002       # or just one, matched by filename
```

It finishes by calling `generate_reference('TST')` and reporting the result, so
you know the money path works before touching the UI.

**b. The Supabase CLI:**

```bash
supabase link --project-ref <your-project-ref>
supabase db push
```

**c. By hand** - paste each file into the Supabase SQL editor:

```
supabase/migrations/0001_schema.sql      tables, enums, indexes, triggers
supabase/migrations/0002_functions.sql   account numbers + ATOMIC money movement
supabase/migrations/0003_rls.sql         RLS policies, guards, realtime
```

See [supabase/README.md](supabase/README.md) for details and verification queries.

### 3.3 Configure and install

```bash
# from the repository root
cp backend/.env.example                   backend/.env
cp frontend/.env.example                  frontend/.env
cp merchant-callback-server/.env.example  merchant-callback-server/.env

npm run install:all      # or run npm install in each of the three folders
```

Fill in `backend/.env`:

```ini
SUPABASE_URL=https://YOUR-PROJECT.supabase.co
SUPABASE_ANON_KEY=eyJ...
SUPABASE_SERVICE_ROLE_KEY=eyJ...          # server only

QR_SIGNING_SECRET=<a long random string>
WEBHOOK_DEFAULT_SECRET=<a long random string>

SEED_PASSWORD=<password for the demo accounts>
SEED_PIN=<6 digits, e.g. 246810>
```

and `frontend/.env`:

```ini
VITE_API_URL=http://localhost:3100/api
VITE_SUPABASE_URL=https://YOUR-PROJECT.supabase.co
VITE_SUPABASE_ANON_KEY=eyJ...             # anon key ONLY
VITE_DEFAULT_LANGUAGE=lo
```

Generate the two secrets with:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

### 3.4 Run

Three terminals:

```bash
cd backend                   && npm run dev    # http://localhost:3100
cd frontend                  && npm run dev    # http://localhost:5173
cd merchant-callback-server  && npm run dev    # http://localhost:4100
```

Or one, from the root (installs `concurrently` first):

```bash
npm install && npm run dev
```

Check the API is alive:

```bash
curl http://localhost:3100/api/health
```

> **Ports.** This project runs on **3100** (API) and **4100** (merchant callback)
> because 3000 and 4000 are commonly taken by other tools - Grafana, for one. To
> move them, set `PORT` in `backend/.env` (and `VITE_API_URL` in `frontend/.env` to
> match) or `PORT` in `merchant-callback-server/.env` (and the merchant's callback
> URL to match).

---

## 4. Demo accounts

Passwords and PINs are **not** in the source. The seeder reads them from
`backend/.env`, so you choose them:

```bash
# backend/.env
SEED_PASSWORD=Choose-A-Password-1
SEED_PIN=246810
```

```bash
npm run seed --prefix backend
```

It creates (and on re-runs resets) four accounts:

| Email                 | Role     | Opening balance  |
| --------------------- | -------- | ---------------- |
| `user1@test.local`    | USER     | 5,000,000 LAK    |
| `user2@test.local`    | USER     | 3,000,000 LAK    |
| `merchant@test.local` | MERCHANT | 1,000,000 LAK    |
| `admin@test.local`    | ADMIN    | 0 LAK            |

plus the merchant **Demo Coffee Shop** (`MCH-DEMOCOFFEE`) with its callback URL
pointed at `http://localhost:4100/api/webhook/payment`.

The seeder prints the merchant **API key once** - it is stored only as a SHA-256
hash and cannot be shown again. Lost it? Rotate a new one in
**Merchant -> Settings -> Rotate API key**.

Re-running the seeder is safe: existing auth users are reused, passwords are reset
to the current `SEED_PASSWORD`, and the two demo balances are restored.

You can also just register through the UI at <http://localhost:5173/register> -
every new account is provisioned with `INITIAL_ACCOUNT_BALANCE` (default
1,000,000 LAK) of virtual money.

`supabase/seed.sql` is a SQL-only companion for topping balances up or promoting a
role for users that already exist. It never touches passwords.

---

## 5. Sample test flow

The whole system, end to end, in about five minutes.

### A. Account-number transfer

1. Log in as `user1@test.local`. The dashboard shows 5,000,000 LAK.
2. Open **Accounts** in a second browser profile as `user2@test.local` and copy that
   account number (`LAO-1000000xx`).
3. As user1: **Transfer** -> paste the number. The receiver's name appears as soon as
   the number is complete - that is the live lookup.
4. Enter `250,000`, add a description, continue, enter the PIN.
5. Success screen shows the transaction reference and the new balance.
6. As user2: the balance is up 250,000 and **Alerts** has a "Money received" entry.

Try the guard rails:

- transfer more than the balance -> `422 INSUFFICIENT_BALANCE`, nothing moves;
- transfer to your own account -> blocked before the PIN step;
- enter a wrong PIN -> the PIN screen reports it and, after 5 tries in 5 minutes,
  rate-limits you.

### B. User-to-user QR

1. As user2: **Receive** -> pick an account, optionally fix an amount -> **Generate QR**.
2. Download the PNG (or leave it on screen).
3. As user1: **Scan** -> *Upload QR image* (or use the camera), then confirm and enter
   the PIN.
4. Both sides get notifications; the transaction type is `QR_TRANSFER`.

Tamper test: copy the payload, change the amount by hand, paste it into
*Or paste a QR payload* -> `QR_SIGNATURE_INVALID`. The payload is HMAC-signed.

### C. Merchant QR payment + webhook

1. Start the callback server (`cd merchant-callback-server && npm run dev`).
2. Log in as `merchant@test.local` -> **Merchant -> Settings**, copy the **webhook
   secret** into `merchant-callback-server/.env` as `MERCHANT_WEBHOOK_SECRET`,
   restart that server.
3. **New payment**: amount `45,000`, order ID `ORDER-001`, expiry 15 min. A live QR
   appears with a countdown.
4. As user1: **Scan** the QR -> the merchant name, amount and order ID are read back
   from the database (not from the QR) -> pay with the PIN.
5. The merchant's QR screen flips to **Success** on its own.
6. The callback server terminal prints the delivery:

```
=== webhook received ===
event      : payment.success
reference  : PAY-20260827-A1B2C3
order_id   : ORDER-001
amount     : LAK 45000
signature  : VALID
responded  : 200
```

7. **Merchant -> Webhooks** lists the attempt with its HTTP status and payload.

### D. Double payment and expiry

- Scan the same paid QR again -> `409 PAYMENT_ALREADY_PAID`. The payment row is
  locked `FOR UPDATE` before its status is read, so two simultaneous scans cannot
  both succeed.
- Create a payment request, wait for the countdown to hit zero, then scan ->
  `410 PAYMENT_EXPIRED` and the status becomes `EXPIRED`.

### E. Webhook retries

In `merchant-callback-server/.env`:

```ini
WEBHOOK_MODE=flaky      # 500 for the first FLAKY_FAILURES attempts, then 200
```

Restart it, pay a fresh QR, and watch **Merchant -> Webhooks**: attempt 1 and 2 are
`FAILED` with HTTP 500, attempt 3 is `SUCCESS`. `WEBHOOK_MODE=fail` exhausts the
retries; `WEBHOOK_MODE=timeout` never answers, so the bank times out
(`WEBHOOK_TIMEOUT_MS`) and retries with exponential backoff.

Failed deliveries can be replayed from the same screen with **Retry now**.

### F. Idempotency

Every transfer and payment carries an `idempotencyKey`. Repeat one:

```bash
TOKEN=... ; ACCOUNT=... ; TO=LAO-100000002
for i in 1 2; do
  curl -s -X POST http://localhost:3100/api/transfers/account \
    -H "Authorization: Bearer $TOKEN" -H 'content-type: application/json' \
    -d "{\"senderAccountId\":\"$ACCOUNT\",\"receiverAccountNumber\":\"$TO\",
         \"amount\":1000,\"pin\":\"246810\",\"idempotencyKey\":\"demo-key-001\"}"
  echo
done
```

The second call returns the **same** transaction reference with
`"idempotent_replay": true`, and only 1,000 LAK ever moved.

### G. Admin

Log in as `admin@test.local` -> **Admin**: totals, virtual money in circulation,
every user, account, transaction, merchant, payment request, webhook delivery and
audit event, each with search and filters.

---

## 6. Project layout

```
laobank-simulator/
├── backend/                       Express API (holds the service role key)
│   ├── src/
│   │   ├── config/                env validation, Supabase clients
│   │   ├── controllers/           HTTP in, HTTP out
│   │   ├── middleware/            auth, roles, API keys, rate limits, errors
│   │   ├── routes/                URL -> validator -> controller
│   │   ├── services/              business rules (the money path lives here)
│   │   ├── scripts/seed.ts        demo data seeder
│   │   ├── types/                 shared row + payload types
│   │   ├── utils/                 PIN hashing, HMAC, QR codec, errors
│   │   └── validators/            Zod schemas per endpoint
│   ├── API.md                     full endpoint reference
│   └── .env.example
│
├── frontend/                      React SPA
│   ├── src/
│   │   ├── components/            UI kit (buttons, PIN pad, QR, tables...)
│   │   ├── layouts/               app shell (sidebar + bottom nav), auth shell
│   │   ├── pages/                 public / user / merchant / admin screens
│   │   ├── routes/                router + role guards
│   │   ├── services/              typed API client
│   │   ├── store/                 auth session, toasts
│   │   ├── hooks/                 data fetching, realtime, polling, countdown
│   │   ├── i18n/                  Lao + English dictionaries
│   │   ├── types/                 API response types
│   │   └── utils/                 LAK formatting, errors, QR, idempotency
│   └── .env.example
│
├── merchant-callback-server/      Mock merchant webhook receiver
│   ├── src/index.ts               signature verification + failure simulation
│   ├── README.md
│   └── .env.example
│
├── supabase/
│   ├── migrations/
│   │   ├── 0001_schema.sql
│   │   ├── 0002_functions.sql
│   │   └── 0003_rls.sql
│   ├── seed.sql
│   └── README.md
│
├── package.json                   convenience scripts for all three apps
└── README.md
```

---

## 7. Security model

Simulated money, but the security is modelled properly.

| Concern              | How it is handled                                                                   |
| -------------------- | ----------------------------------------------------------------------------------- |
| PIN storage          | bcrypt (cost 10). Plaintext PINs are never stored, logged or returned.               |
| PIN brute force      | 5 attempts / 5 min per user, successes not counted; every try is audited.            |
| Login brute force    | 10 attempts / 15 min per IP + email.                                                |
| Session              | Supabase JWT validated server-side per request; role read from the DB, not the JWT.  |
| Authorisation        | `requireRole()` on merchant and admin routes; ownership re-checked in every service. |
| Service role key     | Backend only. The frontend gets the anon key, and only for Realtime.                 |
| RLS                  | On all nine tables. Users get SELECT on their own rows; writes go through the API.   |
| Balance integrity    | `balance >= 0` CHECK plus a balance test inside the locked transaction.              |
| Direct balance edits | No RLS policy grants INSERT/UPDATE on `bank_accounts` to any client role.            |
| Privilege escalation | Triggers reject client-side changes to `profiles.role`, `pin_hash`, merchant keys.   |
| Double payment       | Payment row locked `FOR UPDATE` before status is read; unique `(merchant, order_id)`.|
| Duplicate requests   | `idempotency_keys`; a replay returns the original result instead of moving money.    |
| Merchant API keys    | `lbk_<prefix>_<secret>`, stored as SHA-256 only, shown once, rotatable.              |
| Webhook authenticity | `X-Bank-Signature` = HMAC-SHA256 over `${timestamp}.${rawBody}`, per-merchant secret.|
| Webhook replay       | `X-Bank-Timestamp` with a tolerance window checked by the receiver.                  |
| QR tampering         | QR payloads are HMAC-signed; merchant QRs are re-validated against the DB anyway.   |
| Input validation     | Zod on body, query and params; parsed values replace the raw request data.           |
| Search injection     | Search text is stripped of PostgREST filter metacharacters before use.               |
| Audit trail          | Registration, login, logout, PIN checks, transfers, payments, webhooks, rotations.   |

---

## 8. Business rules

- **Balance never goes negative.** Checked in the locked transaction and enforced by
  a CHECK constraint.
- **LAK only.** `currency` is `char(3)` with `CHECK (currency = 'LAK')` on accounts,
  transactions and payment requests.
- **Transfers are atomic.** Debit, credit, transaction row and notifications commit
  together or not at all.
- **No self-transfer.** Sender and receiver must be different accounts.
- **Merchant QRs expire.** `expires_at` is mandatory; a sweeper flips stale `PENDING`
  rows to `EXPIRED` every minute and before every list read.
- **A paid request cannot be paid again**, nor cancelled.
- **Order IDs are unique per merchant.**
- **Only registration hands out virtual money.** Extra accounts open at 0 LAK, so a
  user cannot mint balance by opening accounts.
- **Max 5 accounts per user** (`MAX_ACCOUNTS_PER_USER`).

---

## 9. API

Full reference with request/response examples: **[backend/API.md](backend/API.md)**.

```
Auth                                   QR
POST   /api/auth/register              POST   /api/qr/generate
POST   /api/auth/login                 POST   /api/qr/validate
POST   /api/auth/refresh
POST   /api/auth/logout                Merchant
GET    /api/auth/me                    POST   /api/merchant/register
POST   /api/auth/verify-pin            GET    /api/merchant/me
POST   /api/auth/change-pin            POST   /api/merchant/payment-requests
                                       GET    /api/merchant/payment-requests
Accounts                               GET    /api/merchant/payment-requests/:id
GET    /api/accounts                   POST   /api/merchant/payment-requests/:id/cancel
POST   /api/accounts                   PUT    /api/merchant/callback-url
GET    /api/accounts/:id               PUT    /api/merchant/settlement-account
GET    /api/accounts/number/:number    POST   /api/merchant/api-key/rotate
                                       GET    /api/merchant/webhook-logs
Transfers                              POST   /api/merchant/webhook-logs/:id/retry
POST   /api/transfers/account          POST   /api/merchant/webhooks/test
POST   /api/transfers/qr
GET    /api/transactions               Admin
GET    /api/transactions/:id           GET    /api/admin/dashboard
                                       GET    /api/admin/users
Notifications                          GET    /api/admin/accounts
GET    /api/notifications              GET    /api/admin/transactions
POST   /api/notifications/:id/read     GET    /api/admin/merchants
POST   /api/notifications/read-all     GET    /api/admin/payments
                                       GET    /api/admin/webhook-logs
GET    /api/health                     GET    /api/admin/audit-logs
```

Every response is enveloped:

```json
{ "success": true,  "data": {} }
```

```json
{ "success": false, "error": { "code": "INSUFFICIENT_BALANCE", "message": "..." } }
```

---

## 10. Interface

- Mobile-first: bottom navigation, bottom-sheet dialogs, an on-screen PIN pad,
  large tap targets.
- Desktop: a sidebar shell at `lg` and up; console screens keep a horizontal tab
  strip so they work on both.
- Blue/white banking palette with restrained gradients; balance card with a
  hide-balance toggle.
- Loading skeletons, inline field errors, toasts, and dedicated success / failure
  screens for every money movement.
- **Lao and English**, switchable anywhere and remembered; `Noto Sans Lao` for Lao
  script. LAK amounts are grouped (`5,000,000`) with tabular figures so columns
  line up.

---

## 11. Scripts

| From                        | Command             | Does                                     |
| --------------------------- | ------------------- | ---------------------------------------- |
| root                        | `npm run dev`       | all three servers (needs `concurrently`) |
| root                        | `npm run typecheck` | typecheck all three projects             |
| root                        | `npm run build`     | build all three projects                 |
| `backend/`                  | `npm run dev`       | API with reload                          |
| `backend/`                  | `npm run migrate`   | apply supabase/migrations over DATABASE_URL |
| `backend/`                  | `npm run seed`      | seed the demo accounts                   |
| `frontend/`                 | `npm run dev`       | Vite dev server                          |
| `merchant-callback-server/` | `npm run dev`       | mock webhook receiver                    |

---

## 12. Limitations

- Simulation only: no real bank, account, card network or KYC.
- Emails are auto-confirmed; there is no verification, reset or MFA flow.
- Webhook retries run in the request process. A production system would use a
  durable queue so retries survive a restart.
- The rate limiter is in-memory, so limits are per process.
- No automated test suite; section 5 is the manual acceptance script.

---

Built as a learning sandbox. Modern mobile-banking styling, no real brand assets.
**All money in this system is virtual.**
