# Database

PostgreSQL schema, atomic money-movement functions and Row Level Security for the
LaoBank Simulator.

> Every balance in these tables is virtual test money.

## Files

| File                        | Contents                                                                     |
| --------------------------- | ---------------------------------------------------------------------------- |
| `migrations/0001_schema.sql`| Enums, 9 tables, indexes, `updated_at` triggers, the account-number sequence  |
| `migrations/0002_functions.sql` | Reference generators and the money path: `transfer_funds`, `pay_payment_request`, `create_bank_account`, `expire_payment_requests`, `admin_stats` |
| `migrations/0003_rls.sql`   | RLS policies, privilege-escalation guards, realtime publication              |
| `seed.sql`                  | Optional SQL helpers (top up a balance, set a role, set a callback URL)      |

Apply them **in order**.

## Applying

### Migration runner (recommended)

```bash
cd backend
npm run migrate          # every migration, in order
npm run migrate 0003     # one file, matched by name
```

Needs `DATABASE_URL` in `backend/.env` (dashboard -> Project Settings ->
Database -> Connection string -> URI, with the password filled in). The
Supabase REST API cannot execute DDL, which is why this uses a direct
PostgreSQL connection rather than the service role key.

Every migration is idempotent, so re-running the whole set is safe. The script
verifies `generate_reference()` afterwards and warns if an old version is still
installed.

### Supabase CLI

```bash
supabase link --project-ref <your-project-ref>
supabase db push
```

### SQL editor

Open each migration, paste, run. All three are idempotent, so re-running is safe.

### Local Supabase

```bash
supabase start          # applies supabase/migrations automatically
```

Then point `backend/.env` at the printed local URL and keys.

## Seeding

The real seeder is in the backend, because creating Supabase Auth users needs the
service role key and the passwords must come from the environment rather than from
source:

```bash
cd backend && npm run seed
```

`seed.sql` is a companion for users that already exist - it only resets balances,
roles and the demo callback URL, and never touches passwords.

## The money path

`bank_accounts.balance` is written by exactly two functions. Everything else -
the API, the browser, psql sessions using the anon key - can only read it.

```
transfer_funds(user, sender_account, receiver_number, amount, ...)
  ├─ idempotency gate      insert the key, or return the stored result
  ├─ validate              amount > 0, receiver exists, not self
  ├─ LOCK both accounts    FOR UPDATE, ordered by id (no deadlocks)
  ├─ check                 sender owned + ACTIVE, receiver ACTIVE, balance >= amount
  ├─ debit sender / credit receiver
  ├─ insert transactions   status SUCCESS, completed_at now()
  ├─ insert 2 notifications
  └─ store the result against the idempotency key

pay_payment_request(user, sender_account, payment_reference, ...)
  ├─ idempotency gate
  ├─ LOCK the payment row  FOR UPDATE before reading status  <- double-payment guard
  ├─ reject                SUCCESS / CANCELLED / FAILED / expired
  ├─ resolve the merchant settlement account
  ├─ call transfer_funds() with type MERCHANT_PAYMENT
  └─ mark the request SUCCESS + paid_at + transaction_id
```

All of it runs in one PostgreSQL transaction per call. A failure anywhere rolls the
whole thing back, so a partial transfer is not representable.

Ordering both `FOR UPDATE` locks by `id` is what stops a simultaneous A→B and B→A
transfer from deadlocking.

### Error contract

The functions `RAISE EXCEPTION` with stable messages that the API maps to HTTP
status codes (see `backend/src/utils/ApiError.ts`):

| Raised message                       | HTTP |
| ------------------------------------ | ---- |
| `INVALID_AMOUNT`                     | 400  |
| `SELF_TRANSFER_NOT_ALLOWED`          | 400  |
| `SENDER_ACCOUNT_FORBIDDEN`           | 403  |
| `MERCHANT_SUSPENDED`                 | 403  |
| `RECEIVER_ACCOUNT_NOT_FOUND`         | 404  |
| `PAYMENT_REQUEST_NOT_FOUND`          | 404  |
| `SENDER_ACCOUNT_INACTIVE`            | 409  |
| `PAYMENT_ALREADY_PAID`               | 409  |
| `IDEMPOTENT_REQUEST_IN_PROGRESS`     | 409  |
| `PAYMENT_EXPIRED`                    | 410  |
| `INSUFFICIENT_BALANCE`               | 422  |

Add a case to `DB_ERROR_MAP` whenever you add a raise.

## Row Level Security

RLS is enabled on all nine tables. The API uses the service role key, which bypasses
RLS; these policies exist to constrain the **anon key that the browser holds**.

| Table              | authenticated may                                       |
| ------------------ | ------------------------------------------------------- |
| `profiles`         | SELECT own, UPDATE own (role and PIN blocked by trigger)|
| `bank_accounts`    | SELECT own. Nothing else - no client can write balance.  |
| `transactions`     | SELECT where either leg is one of their accounts        |
| `merchants`        | SELECT own, UPDATE own (credentials blocked by trigger) |
| `payment_requests` | SELECT own (as merchant or payer), INSERT/UPDATE own    |
| `webhook_logs`     | SELECT own merchant's                                   |
| `notifications`    | SELECT own, UPDATE own (to flip `is_read`)              |
| `audit_logs`       | SELECT own                                              |
| `idempotency_keys` | nothing (RLS on, zero policies)                         |

Admins see everything through `public.is_admin()`, a `SECURITY DEFINER` helper -
defined that way so reading `profiles` inside the `profiles` policy does not recurse.

RLS cannot restrict individual columns, so two triggers cover what policies cannot:

- `guard_profile_update` - rejects client changes to `role` or `pin_hash`
- `guard_merchant_update` - rejects client changes to `api_key_hash`,
  `webhook_secret`, `status`, `merchant_code`, `user_id`

Both allow the service role through, identified by `auth.uid() IS NULL`.

## Realtime

`0003_rls.sql` adds `notifications`, `transactions`, `bank_accounts` and
`payment_requests` to the `supabase_realtime` publication. RLS applies to the
replication stream too, so a subscriber only receives rows it is allowed to read.
The frontend uses this for live balances, notification badges and payment status;
if the Supabase env vars are absent it falls back to polling.

## Verifying an install

```sql
-- 9 tables
select table_name from information_schema.tables
 where table_schema = 'public' order by 1;

-- 5 functions (+ 3 RLS helpers)
select routine_name from information_schema.routines
 where routine_schema = 'public' order by 1;

-- RLS on everywhere
select relname, relrowsecurity from pg_class
 where oid = any (array['profiles','bank_accounts','transactions','merchants',
                        'payment_requests','webhook_logs','notifications',
                        'audit_logs','idempotency_keys']::regclass[]);

-- policy count per table
select tablename, count(*) from pg_policies
 where schemaname = 'public' group by 1 order by 1;

-- account numbers start at LAO-100000001
select nextval('public.account_number_seq');
```

## Resetting

```sql
-- Drops the schema and every row in it. Auth users survive; delete them from
-- Authentication -> Users if you want a truly clean slate.
drop schema public cascade;
create schema public;
grant usage on schema public to anon, authenticated, service_role;
grant all on schema public to postgres;
```

Then re-run the three migrations and `npm run seed`.
