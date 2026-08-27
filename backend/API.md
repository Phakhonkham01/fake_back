# LaoBank Simulator API

Base URL: `http://localhost:3100/api`

> Mock banking API. All amounts are virtual LAK.

## Conventions

Every response uses the same envelope:

```json
{ "success": true, "data": { } }
```

```json
{
  "success": false,
  "error": {
    "code": "INSUFFICIENT_BALANCE",
    "message": "Insufficient balance for this transfer.",
    "details": [{ "path": "amount", "message": "Amount must be greater than zero" }]
  }
}
```

`details` appears only for `VALIDATION_ERROR`.

### Authentication

Send the access token from `POST /auth/login`:

```
Authorization: Bearer <accessToken>
```

Merchant endpoints accept **either** a `MERCHANT` (or `ADMIN`) session **or** a
server-to-server API key:

```
X-Api-Key: lbk_<prefix>_<secret>
```

### Idempotency

`POST /transfers/account` and `POST /transfers/qr` accept an idempotency key, in the
body as `idempotencyKey` or as an `Idempotency-Key` header. Replaying a key returns
the original transaction with `"idempotent_replay": true` and moves no further money.

### Currency and amounts

`LAK` only. Amounts are numbers (not strings), max 2 decimals, and must be > 0.

### Pagination

List endpoints take `page` (default 1) and `pageSize` (default 20, max 100) and
return:

```json
{ "items": [], "page": 1, "pageSize": 20, "total": 0, "totalPages": 1 }
```

### Rate limits

| Scope             | Limit                | Key             |
| ----------------- | -------------------- | --------------- |
| All requests      | 300 / minute         | IP              |
| `POST /auth/login`| 10 / 15 minutes      | IP + email      |
| PIN endpoints     | 5 / 5 minutes        | user            |
| `POST /auth/register` | 20 / hour        | IP              |

Exceeding a limit returns `429` with code `RATE_LIMITED`, `LOGIN_RATE_LIMITED` or
`PIN_RATE_LIMITED`.

---

## Health

### `GET /health`

```json
{ "success": true, "data": { "status": "ok", "service": "laobank-simulator-api", "time": "2026-08-27T10:00:00.000Z" } }
```

---

## Authentication

### `POST /auth/register`

Creates the auth user, the profile, the first bank account (funded with
`INITIAL_ACCOUNT_BALANCE`), a welcome notification and an audit entry. If any step
after the auth user fails, the auth user is deleted again so the email stays free.

```json
{
  "fullName": "Somchai Vongsa",
  "phone": "02012345678",
  "email": "somchai@test.local",
  "password": "Secret123",
  "pin": "246810",
  "confirmPin": "246810",
  "nationalId": "LAOID123456"
}
```

`201`:

```json
{
  "success": true,
  "data": {
    "profile": {
      "id": "8f14e45f-ceea-467a-9f2b-1c2d3e4f5a6b",
      "full_name": "Somchai Vongsa",
      "phone": "02012345678",
      "email": "somchai@test.local",
      "national_id": "LAOID123456",
      "role": "USER",
      "created_at": "2026-08-27T10:00:00.000Z",
      "updated_at": "2026-08-27T10:00:00.000Z"
    },
    "account": {
      "id": "1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed",
      "account_number": "LAO-100000007",
      "account_name": "Somchai Vongsa - Main",
      "currency": "LAK",
      "balance": 1000000,
      "status": "ACTIVE",
      "is_primary": true
    }
  }
}
```

Rules: password >= 8 chars with a letter and a digit; PIN exactly 6 digits; phone
matches `+856...` or `0...`; email, phone and national ID must be unique.

Errors: `EMAIL_TAKEN`, `PHONE_TAKEN`, `NATIONAL_ID_TAKEN` (409),
`VALIDATION_ERROR` (400).

### `POST /auth/login`

```json
{ "email": "user1@test.local", "password": "Secret123" }
```

```json
{
  "success": true,
  "data": {
    "session": {
      "accessToken": "eyJhbGciOi...",
      "refreshToken": "v1.M2Rk...",
      "expiresAt": 1787900000,
      "tokenType": "bearer"
    },
    "profile": { "id": "...", "role": "USER", "full_name": "Test User One" }
  }
}
```

Errors: `INVALID_CREDENTIALS` (401), `LOGIN_RATE_LIMITED` (429).

### `POST /auth/refresh`

```json
{ "refreshToken": "v1.M2Rk..." }
```

Returns a new `session`. Errors: `REFRESH_FAILED` (401).

### `POST /auth/logout`  *(auth)*

Revokes the current session. `{ "loggedOut": true }`

### `GET /auth/me`  *(auth)*

Returns `{ "profile": { ... } }` - the authoritative role, read from the database.

### `POST /auth/verify-pin`  *(auth, PIN limit)*

```json
{ "pin": "246810" }
```

`{ "valid": true }`, or `401 INVALID_PIN`. Both outcomes are audited.

### `POST /auth/change-pin`  *(auth, PIN limit)*

```json
{ "currentPin": "246810", "newPin": "135791" }
```

`{ "changed": true }`. Errors: `INVALID_PIN` (401).

---

## Accounts

### `GET /accounts`  *(auth)*

```json
{
  "success": true,
  "data": {
    "accounts": [
      {
        "id": "1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed",
        "account_number": "LAO-100000001",
        "account_name": "Test User One - Main",
        "currency": "LAK",
        "balance": 5000000,
        "status": "ACTIVE",
        "is_primary": true,
        "created_at": "2026-08-27T09:00:00.000Z",
        "updated_at": "2026-08-27T09:00:00.000Z"
      }
    ],
    "totalBalance": 5000000
  }
}
```

`totalBalance` sums `ACTIVE` accounts only.

### `POST /accounts`  *(auth)*

```json
{ "accountName": "Savings" }
```

`201` with the new account. New accounts open at **0 LAK** - only registration hands
out virtual money.

Errors: `ACCOUNT_LIMIT_REACHED` (409) past `MAX_ACCOUNTS_PER_USER`.

### `GET /accounts/:id`  *(auth)*

One of your own accounts. Errors: `ACCOUNT_NOT_FOUND` (404),
`ACCOUNT_FORBIDDEN` (403).

### `GET /accounts/number/:accountNumber`  *(auth)*

Receiver lookup for the transfer form. Returns only what a sender needs to confirm
they are paying the right person - never a balance or a user id.

```json
{
  "success": true,
  "data": {
    "account_number": "LAO-100000002",
    "account_name": "Test User Two - Main",
    "holder_name": "Test User Two",
    "currency": "LAK",
    "status": "ACTIVE",
    "is_own": false
  }
}
```

Errors: `ACCOUNT_NOT_FOUND` (404), `VALIDATION_ERROR` (400) if the number is not
`LAO-` plus 9 digits.

---

## Transfers

### `POST /transfers/account`  *(auth, PIN limit)*

Account-number transfer. Executes `transfer_funds()`, so the debit, the credit, the
transaction row and both notifications commit together.

```json
{
  "senderAccountId": "1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed",
  "receiverAccountNumber": "LAO-100000002",
  "amount": 250000,
  "description": "Lunch",
  "pin": "246810",
  "idempotencyKey": "transfer-3f2b1c9e"
}
```

`201`:

```json
{
  "success": true,
  "data": {
    "transaction": {
      "id": "7c9e6679-7425-40de-944b-e07fc1f90ae7",
      "transaction_reference": "TXN-20260827-8F3A1C2D9E4B",
      "amount": 250000,
      "currency": "LAK",
      "transaction_type": "ACCOUNT_TRANSFER",
      "status": "SUCCESS",
      "description": "Lunch",
      "created_at": "2026-08-27T10:00:00.000Z",
      "completed_at": "2026-08-27T10:00:00.000Z",
      "sender": {
        "account_id": "1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed",
        "account_number": "LAO-100000001",
        "account_name": "Test User One - Main",
        "holder_name": "Test User One",
        "balance_after": 4750000
      },
      "receiver": {
        "account_id": "9a8b7c6d-5e4f-3a2b-1c0d-9e8f7a6b5c4d",
        "account_number": "LAO-100000002",
        "account_name": "Test User Two - Main",
        "holder_name": "Test User Two"
      }
    }
  }
}
```

Errors: `INVALID_PIN` (401), `SENDER_ACCOUNT_FORBIDDEN` (403),
`RECEIVER_ACCOUNT_NOT_FOUND` (404), `SELF_TRANSFER_NOT_ALLOWED` (400),
`SENDER_ACCOUNT_INACTIVE` / `RECEIVER_ACCOUNT_INACTIVE` (409),
`INSUFFICIENT_BALANCE` (422), `PIN_RATE_LIMITED` (429).

### `POST /transfers/qr`  *(auth, PIN limit)*

Pays whatever the scanned QR says. A `BANK_TRANSFER` payload becomes a
`QR_TRANSFER`; a `MERCHANT_PAYMENT` payload runs `pay_payment_request()` and then
fires the merchant webhook in the background.

```json
{
  "senderAccountId": "1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed",
  "qrPayload": "{\"type\":\"MERCHANT_PAYMENT\",\"version\":\"1.0\", ... ,\"sig\":\"...\"}",
  "amount": 50000,
  "pin": "246810",
  "idempotencyKey": "qrpay-a1b2c3d4"
}
```

`amount` is required only when the QR leaves it open (`amountEditable: true` from
`/qr/validate`). Sending an amount that disagrees with a fixed-amount QR is rejected
with `AMOUNT_MISMATCH`.

`201`:

```json
{
  "success": true,
  "data": {
    "kind": "MERCHANT_PAYMENT",
    "transaction": { "transaction_reference": "TXN-20260827-1A2B3C4D5E6F", "status": "SUCCESS" },
    "payment": {
      "payment_reference": "PAY-20260827-A1B2C3",
      "order_id": "ORDER-001",
      "amount": 45000,
      "status": "SUCCESS",
      "merchant_name": "Demo Coffee Shop",
      "paid_at": "2026-08-27T10:00:00.000Z"
    },
    "webhookQueued": true
  }
}
```

Errors: `QR_MALFORMED`, `QR_SIGNATURE_INVALID`, `QR_UNSIGNED`,
`QR_VERSION_UNSUPPORTED`, `AMOUNT_REQUIRED`, `AMOUNT_MISMATCH` (400),
`QR_EXPIRED` / `PAYMENT_EXPIRED` (410), `PAYMENT_ALREADY_PAID` (409),
`INSUFFICIENT_BALANCE` (422).

The webhook is deliberately **not** awaited: a merchant server that is down must not
fail the customer's payment.

### `GET /transactions`  *(auth)*

Query: `page`, `pageSize`, `accountId`, `type`, `status`, `direction` (`IN`|`OUT`),
`from`, `to` (ISO 8601), `search` (reference or description).

Each item carries a `direction` (`IN`/`OUT`/`SELF`) computed against the caller's
accounts, and a `counterparty` for display:

```json
{
  "items": [
    {
      "id": "7c9e6679-7425-40de-944b-e07fc1f90ae7",
      "transaction_reference": "TXN-20260827-8F3A1C2D9E4B",
      "amount": 250000,
      "transaction_type": "ACCOUNT_TRANSFER",
      "status": "SUCCESS",
      "direction": "OUT",
      "counterparty": { "account_number": "LAO-100000002", "name": "Test User Two" },
      "sender": { "account_number": "LAO-100000001", "holder_name": "Test User One" },
      "receiver": { "account_number": "LAO-100000002", "holder_name": "Test User Two" },
      "created_at": "2026-08-27T10:00:00.000Z"
    }
  ],
  "page": 1, "pageSize": 20, "total": 1, "totalPages": 1
}
```

### `GET /transactions/:id`  *(auth)*

Only if one of your accounts is a party to it. Errors: `TRANSACTION_NOT_FOUND` (404),
`TRANSACTION_FORBIDDEN` (403).

---

## QR

### `POST /qr/generate`  *(auth)*

Builds a signed `BANK_TRANSFER` payload for receiving money into one of your
accounts.

```json
{
  "accountId": "1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed",
  "amount": 50000,
  "reference": "QR-ABC123",
  "expiresInSeconds": 900
}
```

`amount`, `reference` and `expiresInSeconds` are all optional. Omitting `amount`
lets the payer choose; omitting `expiresInSeconds` means the QR does not expire.

`201`:

```json
{
  "success": true,
  "data": {
    "payload": "{\"type\":\"BANK_TRANSFER\",\"version\":\"1.0\",\"receiverAccount\":\"LAO-100000001\",\"receiverName\":\"Test User One\",\"amount\":50000,\"currency\":\"LAK\",\"reference\":\"QR-ABC123\",\"expiresAt\":null,\"sig\":\"4b22d671...\"}",
    "decoded": { "type": "BANK_TRANSFER", "receiverAccount": "LAO-100000001", "amount": 50000 }
  }
}
```

Render `payload` as the QR image. `sig` is an HMAC over the canonical (sorted-key)
payload, so editing any field invalidates it.

### `POST /qr/validate`  *(auth)*

Verifies the signature and expiry, then - for a merchant QR - re-reads the live
status from the database. The QR is never trusted for the amount or the paid state.

```json
{ "qrPayload": "{\"type\":\"MERCHANT_PAYMENT\", ... }" }
```

```json
{
  "success": true,
  "data": {
    "type": "MERCHANT_PAYMENT",
    "payable": true,
    "reason": null,
    "amountEditable": false,
    "amount": 45000,
    "currency": "LAK",
    "reference": "PAY-20260827-A1B2C3",
    "merchant": { "merchant_code": "MCH-DEMOCOFFEE", "merchant_name": "Demo Coffee Shop" },
    "payment": { "payment_reference": "PAY-20260827-A1B2C3", "status": "PENDING", "expires_at": "2026-08-27T10:15:00.000Z" }
  }
}
```

A QR that cannot be paid returns `200` with `payable: false` and a `reason`
(`PAYMENT_ALREADY_PAID`, `PAYMENT_EXPIRED`, `PAYMENT_CANCELLED`,
`MERCHANT_SUSPENDED`, `SELF_TRANSFER_NOT_ALLOWED`, `RECEIVER_ACCOUNT_INACTIVE`) so
the UI can explain it. Structurally broken or forged payloads are errors, not
statuses: `QR_MALFORMED`, `QR_SIGNATURE_INVALID`, `QR_UNSIGNED` (400).

### QR payload formats

User to user:

```json
{
  "type": "BANK_TRANSFER",
  "version": "1.0",
  "receiverAccount": "LAO-100000001",
  "receiverName": "Test User One",
  "amount": 50000,
  "currency": "LAK",
  "reference": "QR-ABC123",
  "expiresAt": null,
  "sig": "hmac-sha256-hex"
}
```

Merchant:

```json
{
  "type": "MERCHANT_PAYMENT",
  "version": "1.0",
  "merchantCode": "MCH-DEMOCOFFEE",
  "merchantName": "Demo Coffee Shop",
  "paymentReference": "PAY-20260827-A1B2C3",
  "orderId": "ORDER-001",
  "amount": 45000,
  "currency": "LAK",
  "description": "2x Lao coffee",
  "expiresAt": "2026-08-27T10:15:00.000Z",
  "sig": "hmac-sha256-hex"
}
```

---

## Notifications

### `GET /notifications`  *(auth)*

Query: `page`, `pageSize`, `unreadOnly`. Adds `unreadCount` to the usual page shape.

```json
{
  "items": [
    {
      "id": "c9b1e0a4-...",
      "title": "Money received",
      "message": "You received LAK 250,000 from Test User One (LAO-100000001)",
      "type": "TRANSFER_IN",
      "metadata": { "transaction_reference": "TXN-20260827-8F3A1C2D9E4B", "amount": 250000 },
      "is_read": false,
      "created_at": "2026-08-27T10:00:00.000Z"
    }
  ],
  "page": 1, "pageSize": 20, "total": 1, "totalPages": 1, "unreadCount": 1
}
```

Types: `TRANSFER_IN`, `TRANSFER_OUT`, `PAYMENT_RECEIVED`, `PAYMENT_SENT`, `SYSTEM`.

### `POST /notifications/:id/read`  *(auth)*
### `POST /notifications/read-all`  *(auth)*

The second returns `{ "updated": 3 }`.

---

## Merchant

All merchant endpoints except `/merchant/register` accept a `MERCHANT`/`ADMIN`
session **or** `X-Api-Key`.

### `POST /merchant/register`  *(auth)*

Turns the caller into a merchant: creates the merchant row, issues the API key and
promotes the profile role to `MERCHANT`.

```json
{ "merchantName": "Demo Coffee Shop", "callbackUrl": "http://localhost:4100/api/webhook/payment" }
```

`201`:

```json
{
  "success": true,
  "data": {
    "merchant": {
      "id": "b2c3d4e5-...",
      "merchant_name": "Demo Coffee Shop",
      "merchant_code": "MCH-DEMOCOFFEE",
      "callback_url": "http://localhost:4100/api/webhook/payment",
      "api_key_prefix": "8a1f40c8",
      "webhook_secret": "9f2c...",
      "settlement_account_number": "LAO-100000003",
      "status": "ACTIVE"
    },
    "apiKey": "lbk_8a1f40c8_Y0EHe..."
  }
}
```

**`apiKey` is shown once.** Only its SHA-256 is stored. The settlement account
defaults to the caller's primary account.

Errors: `MERCHANT_ALREADY_EXISTS` (409), `NO_ACTIVE_ACCOUNT` (409).

### `GET /merchant/me`

```json
{
  "success": true,
  "data": {
    "merchant": { "merchant_code": "MCH-DEMOCOFFEE", "callback_url": "http://localhost:4100/api/webhook/payment" },
    "stats": {
      "total_requests": 12, "pending": 2, "paid": 8,
      "expired": 1, "cancelled": 1, "total_collected": 360000
    }
  }
}
```

### `POST /merchant/payment-requests`

```json
{ "amount": 45000, "description": "2x Lao coffee", "orderId": "ORDER-001", "expiresInSeconds": 900 }
```

`201` with the payment request, including the ready-to-render `qr_payload`:

```json
{
  "success": true,
  "data": {
    "payment": {
      "id": "d4e5f6a7-...",
      "payment_reference": "PAY-20260827-A1B2C3",
      "amount": 45000,
      "currency": "LAK",
      "description": "2x Lao coffee",
      "order_id": "ORDER-001",
      "qr_payload": "{\"type\":\"MERCHANT_PAYMENT\", ... }",
      "status": "PENDING",
      "expires_at": "2026-08-27T10:15:00.000Z",
      "paid_at": null,
      "is_expired": false
    }
  }
}
```

`expiresInSeconds` is 30..86400 and defaults to `PAYMENT_EXPIRY_SECONDS` (900).

Errors: `ORDER_ID_ALREADY_USED` (409) - order IDs are unique per merchant, which is
the duplicate-order guard.

### `GET /merchant/payment-requests`

Query: `page`, `pageSize`, `status`, `search` (reference or order ID). Expired
`PENDING` rows are swept to `EXPIRED` before the read, so statuses are never stale.

### `GET /merchant/payment-requests/:id`

Accepts the row UUID **or** the payment reference.

### `POST /merchant/payment-requests/:id/cancel`

`PENDING` -> `CANCELLED`. Errors: `PAYMENT_ALREADY_PAID` (409),
`PAYMENT_NOT_CANCELLABLE` (409).

### `PUT /merchant/callback-url`

```json
{ "callbackUrl": "http://localhost:4100/api/webhook/payment" }
```

`null` disables webhooks. Must be `http://` or `https://`; localhost is allowed
because this is a local simulator.

### `PUT /merchant/settlement-account`

```json
{ "accountId": "1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed" }
```

The account that receives this merchant's payments. Must belong to the merchant
owner.

### `POST /merchant/api-key/rotate`

Returns `{ "apiKey": "lbk_..." }` once. The previous key stops working immediately.

### `GET /merchant/webhook-logs`

Query: `page`, `pageSize`, `status`. **One row per delivery attempt**, so the whole
retry history is visible.

```json
{
  "items": [
    {
      "id": "e5f6a7b8-...",
      "event_type": "payment.success",
      "callback_url": "http://localhost:4100/api/webhook/payment",
      "request_payload": { "event": "payment.success", "payment_reference": "PAY-20260827-A1B2C3" },
      "response_status": 500,
      "response_body": "{\"ok\":false}",
      "status": "FAILED",
      "retry_count": 0,
      "error_message": "Callback responded with HTTP 500",
      "created_at": "2026-08-27T10:00:01.000Z"
    }
  ],
  "page": 1, "pageSize": 20, "total": 3, "totalPages": 1
}
```

`retry_count` is 0 for the first attempt.

### `POST /merchant/webhook-logs/:id/retry`

Replays a logged delivery through the full retry policy.

```json
{ "success": true, "data": { "delivered": true, "attempts": 1, "lastStatus": 200, "lastError": null } }
```

### `POST /merchant/webhooks/test`

Queues a `payment.test` webhook so you can verify an endpoint before taking a real
payment. Errors: `NO_CALLBACK_URL` (400).

---

## Webhooks (what the bank sends you)

`POST` to the merchant's `callback_url`:

```
Content-Type:      application/json
User-Agent:        LaoBankSimulator-Webhook/1.0
X-Bank-Event:      payment.success
X-Bank-Timestamp:  1787900000
X-Bank-Signature:  3f2b1c9e...          (hex HMAC-SHA256)
```

```json
{
  "event": "payment.success",
  "payment_reference": "PAY-20260827-A1B2C3",
  "order_id": "ORDER-001",
  "amount": 45000,
  "currency": "LAK",
  "status": "SUCCESS",
  "transaction_reference": "TXN-20260827-1A2B3C4D5E6F",
  "merchant_code": "MCH-DEMOCOFFEE",
  "paid_at": "2026-08-27T10:00:00.000Z",
  "created_at": "2026-08-27T09:59:10.000Z"
}
```

Events: `payment.success`, `payment.test` (`payment.expired` and
`payment.cancelled` are defined for future use).

### Verifying the signature

```js
const expected = crypto
  .createHmac('sha256', MERCHANT_WEBHOOK_SECRET)
  .update(`${req.header('x-bank-timestamp')}.${rawBody}`)
  .digest('hex');
// compare with crypto.timingSafeEqual against x-bank-signature
```

Sign the **raw request bytes**. Re-serialising the parsed JSON changes key order and
whitespace, and the signature will not match. Also reject a stale
`X-Bank-Timestamp` (the reference server allows 300s) to blunt replays.

### Retries

Answer `2xx` to acknowledge. Anything else - a `5xx`, a connection failure, or no
response within `WEBHOOK_TIMEOUT_MS` - is retried up to `WEBHOOK_MAX_RETRIES` times
with exponential backoff (`WEBHOOK_RETRY_BASE_DELAY_MS * 2^n`). Every attempt is
logged. Endpoints should be **idempotent on `payment_reference`**: a duplicate
delivery is always possible.

---

## Admin

All require the `ADMIN` role. All take `page`, `pageSize` and `search`.

### `GET /admin/dashboard`

```json
{
  "success": true,
  "data": {
    "stats": {
      "users": 4,
      "users_by_role": { "USER": 2, "MERCHANT": 1, "ADMIN": 1 },
      "accounts": 4,
      "total_balance": 9000000,
      "merchants": 1,
      "transactions": 12,
      "transactions_today": 5,
      "volume_today": 340000,
      "volume_total": 1250000,
      "payment_requests": 12,
      "payments_by_status": { "PENDING": 2, "SUCCESS": 8, "EXPIRED": 1, "CANCELLED": 1 },
      "webhooks": 14,
      "webhooks_failed": 3
    },
    "recentTransactions": [],
    "recentAudit": []
  }
}
```

`total_balance` is all the virtual money in circulation.

| Endpoint                  | Extra query                    | Returns                                             |
| ------------------------- | ------------------------------ | --------------------------------------------------- |
| `GET /admin/users`        | `role`                         | profiles + account count + total balance            |
| `GET /admin/accounts`     | `status`                       | accounts + holder                                   |
| `GET /admin/transactions` | `type`, `status`, `from`, `to` | all transactions with both legs                     |
| `GET /admin/merchants`    | `status`                       | merchants + owner (no secrets, only the key prefix) |
| `GET /admin/payments`     | `status`                       | payment requests + merchant + transaction reference |
| `GET /admin/webhook-logs` | `status`                       | every delivery attempt + merchant                   |
| `GET /admin/audit-logs`   | `action`                       | audit trail + actor                                 |

Errors: `ROLE_NOT_ALLOWED` (403) for any non-admin session.

---

## Error codes

### Validation and request

| Code               | HTTP | Meaning                               |
| ------------------ | ---- | ------------------------------------- |
| `VALIDATION_ERROR` | 400  | Zod rejected the input; see `details` |
| `MALFORMED_JSON`   | 400  | Body was not valid JSON               |
| `ROUTE_NOT_FOUND`  | 404  | No such endpoint                      |
| `INTERNAL_ERROR`   | 500  | Unhandled server error                |

### Authentication and authorisation

| Code                  | HTTP | Meaning                                  |
| --------------------- | ---- | ---------------------------------------- |
| `MISSING_TOKEN`       | 401  | No bearer token                          |
| `INVALID_TOKEN`       | 401  | Token rejected or expired                |
| `PROFILE_MISSING`     | 401  | Auth user has no profile row             |
| `INVALID_CREDENTIALS` | 401  | Wrong email or password                  |
| `INVALID_PIN`         | 401  | Wrong PIN (does **not** end the session) |
| `REFRESH_FAILED`      | 401  | Refresh token rejected                   |
| `ROLE_NOT_ALLOWED`    | 403  | Role lacks access to the endpoint        |
| `INVALID_API_KEY`     | 401  | `X-Api-Key` not recognised               |
| `MERCHANT_SUSPENDED`  | 403  | Merchant is suspended                    |
| `EMAIL_TAKEN`         | 409  | Email already registered                 |
| `PHONE_TAKEN`         | 409  | Phone already registered                 |
| `NATIONAL_ID_TAKEN`   | 409  | National ID already registered           |

### Accounts and transfers

| Code                             | HTTP | Meaning                         |
| -------------------------------- | ---- | ------------------------------- |
| `ACCOUNT_NOT_FOUND`              | 404  | No such account                 |
| `ACCOUNT_FORBIDDEN`              | 403  | Not your account                |
| `ACCOUNT_INACTIVE`               | 409  | Account is not `ACTIVE`         |
| `ACCOUNT_LIMIT_REACHED`          | 409  | Hit `MAX_ACCOUNTS_PER_USER`     |
| `SENDER_ACCOUNT_FORBIDDEN`       | 403  | Sender account is not yours     |
| `RECEIVER_ACCOUNT_NOT_FOUND`     | 404  | Receiver number does not exist  |
| `SELF_TRANSFER_NOT_ALLOWED`      | 400  | Same account on both sides      |
| `INSUFFICIENT_BALANCE`           | 422  | Balance < amount; nothing moved |
| `INVALID_AMOUNT`                 | 400  | Amount <= 0                     |
| `TRANSACTION_NOT_FOUND`          | 404  | No such transaction             |
| `TRANSACTION_FORBIDDEN`          | 403  | Not a party to it               |
| `IDEMPOTENT_REQUEST_IN_PROGRESS` | 409  | Same key still being processed  |

### QR and payments

| Code                                  | HTTP | Meaning                                   |
| ------------------------------------- | ---- | ----------------------------------------- |
| `QR_MALFORMED`                        | 400  | Not a LaoBank payload                     |
| `QR_UNSUPPORTED_TYPE`                 | 400  | Unknown `type`                            |
| `QR_VERSION_UNSUPPORTED`              | 400  | Unknown `version`                         |
| `QR_UNSIGNED`                         | 400  | Missing `sig`                             |
| `QR_SIGNATURE_INVALID`                | 400  | Payload was tampered with                 |
| `QR_EXPIRED`                          | 410  | QR passed its `expiresAt`                 |
| `AMOUNT_REQUIRED`                     | 400  | Open-amount QR needs an amount            |
| `AMOUNT_MISMATCH`                     | 400  | Tried to override a fixed amount          |
| `PAYMENT_REQUEST_NOT_FOUND`           | 404  | No such payment reference                 |
| `PAYMENT_ALREADY_PAID`                | 409  | Double payment blocked                    |
| `PAYMENT_NOT_PAYABLE`                 | 409  | Cancelled or failed                       |
| `PAYMENT_NOT_CANCELLABLE`             | 409  | Not `PENDING` any more                    |
| `PAYMENT_EXPIRED`                     | 410  | Past `expires_at`                         |
| `ORDER_ID_ALREADY_USED`               | 409  | Order ID already used by this merchant    |
| `MERCHANT_SETTLEMENT_ACCOUNT_MISSING` | 409  | Merchant has no active account            |

### Merchant management

| Code                       | HTTP | Meaning                          |
| -------------------------- | ---- | -------------------------------- |
| `MERCHANT_ALREADY_EXISTS`  | 409  | This user already has a merchant |
| `MERCHANT_PROFILE_MISSING` | 404  | No merchant for this account     |
| `NO_ACTIVE_ACCOUNT`        | 409  | Need an active account first     |
| `NO_CALLBACK_URL`          | 400  | Set a callback URL first         |
| `WEBHOOK_LOG_NOT_FOUND`    | 404  | No such delivery                 |

### Rate limits

| Code                    | HTTP | Limit                    |
| ----------------------- | ---- | ------------------------ |
| `RATE_LIMITED`          | 429  | 300 req / min per IP     |
| `LOGIN_RATE_LIMITED`    | 429  | 10 / 15 min per IP+email |
| `PIN_RATE_LIMITED`      | 429  | 5 / 5 min per user       |
| `REGISTER_RATE_LIMITED` | 429  | 20 / hour per IP         |

---

## curl walkthrough

Substitute the `SEED_PASSWORD` and `SEED_PIN` you put in `backend/.env`.

```bash
API=http://localhost:3100/api

# 1. log in and keep the token
TOKEN=$(curl -s -X POST $API/auth/login \
  -H 'content-type: application/json' \
  -d '{"email":"user1@test.local","password":"YOUR_SEED_PASSWORD"}' \
  | node -pe 'JSON.parse(require("fs").readFileSync(0)).data.session.accessToken')

AUTH="Authorization: Bearer $TOKEN"

# 2. list accounts, keep the first id
curl -s $API/accounts -H "$AUTH"
FROM=$(curl -s $API/accounts -H "$AUTH" \
  | node -pe 'JSON.parse(require("fs").readFileSync(0)).data.accounts[0].id')

# 3. who owns the receiving number
curl -s $API/accounts/number/LAO-100000002 -H "$AUTH"

# 4. transfer, with an idempotency key
curl -s -X POST $API/transfers/account -H "$AUTH" -H 'content-type: application/json' \
  -d "{\"senderAccountId\":\"$FROM\",\"receiverAccountNumber\":\"LAO-100000002\",
       \"amount\":250000,\"description\":\"Lunch\",\"pin\":\"YOUR_SEED_PIN\",
       \"idempotencyKey\":\"demo-transfer-001\"}"

# 5. repeat it: same transaction reference comes back, no second debit
curl -s -X POST $API/transfers/account -H "$AUTH" -H 'content-type: application/json' \
  -d "{\"senderAccountId\":\"$FROM\",\"receiverAccountNumber\":\"LAO-100000002\",
       \"amount\":250000,\"description\":\"Lunch\",\"pin\":\"YOUR_SEED_PIN\",
       \"idempotencyKey\":\"demo-transfer-001\"}"

# 6. history and notifications
curl -s "$API/transactions?pageSize=5" -H "$AUTH"
curl -s $API/notifications -H "$AUTH"
```

Merchant side, server to server with an API key:

```bash
KEY=lbk_xxxxxxxx_yyyyyyyy

# create a payment request (the response carries the QR payload)
curl -s -X POST $API/merchant/payment-requests \
  -H "X-Api-Key: $KEY" -H 'content-type: application/json' \
  -d '{"amount":45000,"description":"2x Lao coffee","orderId":"ORDER-042","expiresInSeconds":900}'

# poll its status by reference
curl -s $API/merchant/payment-requests/PAY-20260827-A1B2C3 -H "X-Api-Key: $KEY"

# see every delivery attempt
curl -s $API/merchant/webhook-logs -H "X-Api-Key: $KEY"
```
