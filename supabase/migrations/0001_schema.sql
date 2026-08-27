-- ============================================================================
-- LaoBank Simulator - 0001_schema.sql
-- Core schema: enums, tables, indexes, triggers.
-- MOCK SYSTEM ONLY. All balances are virtual test money.
-- ============================================================================

-- gen_random_uuid() is core PostgreSQL 13+, so no extension is strictly
-- required. This stays for plain PostgreSQL installs older than 13; on Supabase
-- pgcrypto already exists (in the `extensions` schema) and this is a no-op.
create extension if not exists "pgcrypto";

-- ----------------------------------------------------------------------------
-- Enums
-- ----------------------------------------------------------------------------
do $$ begin
  create type user_role as enum ('USER', 'MERCHANT', 'ADMIN');
exception when duplicate_object then null; end $$;

do $$ begin
  create type account_status as enum ('ACTIVE', 'FROZEN', 'CLOSED');
exception when duplicate_object then null; end $$;

do $$ begin
  create type transaction_type as enum ('ACCOUNT_TRANSFER', 'QR_TRANSFER', 'MERCHANT_PAYMENT');
exception when duplicate_object then null; end $$;

do $$ begin
  create type transaction_status as enum ('PENDING', 'PROCESSING', 'SUCCESS', 'FAILED', 'CANCELLED');
exception when duplicate_object then null; end $$;

do $$ begin
  create type payment_status as enum ('PENDING', 'PROCESSING', 'SUCCESS', 'FAILED', 'CANCELLED', 'EXPIRED');
exception when duplicate_object then null; end $$;

do $$ begin
  create type merchant_status as enum ('ACTIVE', 'SUSPENDED');
exception when duplicate_object then null; end $$;

do $$ begin
  create type webhook_status as enum ('PENDING', 'SUCCESS', 'FAILED');
exception when duplicate_object then null; end $$;

do $$ begin
  create type notification_type as enum ('TRANSFER_IN', 'TRANSFER_OUT', 'PAYMENT_RECEIVED', 'PAYMENT_SENT', 'SYSTEM');
exception when duplicate_object then null; end $$;

-- ----------------------------------------------------------------------------
-- Shared trigger: keep updated_at fresh
-- ----------------------------------------------------------------------------
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $fn$
begin
  new.updated_at := now();
  return new;
end;
$fn$;

-- ----------------------------------------------------------------------------
-- profiles  (1:1 with auth.users)
-- ----------------------------------------------------------------------------
create table if not exists public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  full_name   text        not null,
  phone       text        not null unique,
  email       text        not null unique,
  national_id text        not null unique,
  role        user_role   not null default 'USER',
  pin_hash    text        not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

drop trigger if exists trg_profiles_touch on public.profiles;
create trigger trg_profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();

-- ----------------------------------------------------------------------------
-- bank_accounts
-- ----------------------------------------------------------------------------
create sequence if not exists public.account_number_seq
  as bigint start with 100000001 increment by 1 no cycle;

create table if not exists public.bank_accounts (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid           not null references public.profiles(id) on delete cascade,
  account_number text           not null unique,
  account_name   text           not null,
  currency       char(3)        not null default 'LAK' check (currency = 'LAK'),
  balance        numeric(18,2)  not null default 0 check (balance >= 0),
  status         account_status not null default 'ACTIVE',
  is_primary     boolean        not null default false,
  created_at     timestamptz    not null default now(),
  updated_at     timestamptz    not null default now()
);

create index if not exists idx_bank_accounts_user on public.bank_accounts(user_id);
create index if not exists idx_bank_accounts_number on public.bank_accounts(account_number);

drop trigger if exists trg_bank_accounts_touch on public.bank_accounts;
create trigger trg_bank_accounts_touch before update on public.bank_accounts
  for each row execute function public.touch_updated_at();

-- ----------------------------------------------------------------------------
-- merchants
-- ----------------------------------------------------------------------------
create table if not exists public.merchants (
  id                    uuid primary key default gen_random_uuid(),
  user_id               uuid            not null references public.profiles(id) on delete cascade,
  merchant_name         text            not null,
  merchant_code         text            not null unique,
  callback_url          text,
  api_key_hash          text            not null unique,
  api_key_prefix        text            not null,
  webhook_secret        text            not null,
  settlement_account_id uuid            references public.bank_accounts(id) on delete set null,
  status                merchant_status not null default 'ACTIVE',
  created_at            timestamptz     not null default now(),
  updated_at            timestamptz     not null default now()
);

create index if not exists idx_merchants_user on public.merchants(user_id);

drop trigger if exists trg_merchants_touch on public.merchants;
create trigger trg_merchants_touch before update on public.merchants
  for each row execute function public.touch_updated_at();

-- ----------------------------------------------------------------------------
-- payment_requests
-- ----------------------------------------------------------------------------
create table if not exists public.payment_requests (
  id                uuid primary key default gen_random_uuid(),
  payment_reference text           not null unique,
  merchant_id       uuid           not null references public.merchants(id) on delete cascade,
  amount            numeric(18,2)  not null check (amount > 0),
  currency          char(3)        not null default 'LAK' check (currency = 'LAK'),
  description       text,
  order_id          text,
  qr_payload        text           not null,
  status            payment_status not null default 'PENDING',
  transaction_id    uuid,
  paid_by_user_id   uuid           references public.profiles(id) on delete set null,
  expires_at        timestamptz    not null,
  paid_at           timestamptz,
  created_at        timestamptz    not null default now()
);

-- A merchant cannot reuse an order_id: blocks duplicate orders at the DB level.
create unique index if not exists uq_payment_requests_merchant_order
  on public.payment_requests(merchant_id, order_id) where order_id is not null;
create index if not exists idx_payment_requests_merchant on public.payment_requests(merchant_id);
create index if not exists idx_payment_requests_status on public.payment_requests(status);

-- ----------------------------------------------------------------------------
-- transactions
-- ----------------------------------------------------------------------------
create table if not exists public.transactions (
  id                    uuid primary key default gen_random_uuid(),
  transaction_reference text               not null unique,
  sender_account_id     uuid               references public.bank_accounts(id) on delete set null,
  receiver_account_id   uuid               references public.bank_accounts(id) on delete set null,
  amount                numeric(18,2)      not null check (amount > 0),
  currency              char(3)            not null default 'LAK' check (currency = 'LAK'),
  transaction_type      transaction_type   not null,
  status                transaction_status not null default 'PENDING',
  description           text,
  payment_request_id    uuid               references public.payment_requests(id) on delete set null,
  created_at            timestamptz        not null default now(),
  completed_at          timestamptz
);

create index if not exists idx_transactions_sender on public.transactions(sender_account_id);
create index if not exists idx_transactions_receiver on public.transactions(receiver_account_id);
create index if not exists idx_transactions_created on public.transactions(created_at desc);

alter table public.payment_requests
  drop constraint if exists payment_requests_transaction_id_fkey;
alter table public.payment_requests
  add constraint payment_requests_transaction_id_fkey
  foreign key (transaction_id) references public.transactions(id) on delete set null;

-- ----------------------------------------------------------------------------
-- webhook_logs
-- ----------------------------------------------------------------------------
create table if not exists public.webhook_logs (
  id                 uuid primary key default gen_random_uuid(),
  merchant_id        uuid           not null references public.merchants(id) on delete cascade,
  payment_request_id uuid           references public.payment_requests(id) on delete set null,
  event_type         text           not null,
  callback_url       text           not null,
  request_payload    jsonb          not null,
  response_status    integer,
  response_body      text,
  status             webhook_status not null default 'PENDING',
  retry_count        integer        not null default 0,
  error_message      text,
  created_at         timestamptz    not null default now(),
  updated_at         timestamptz    not null default now()
);

create index if not exists idx_webhook_logs_merchant on public.webhook_logs(merchant_id, created_at desc);
create index if not exists idx_webhook_logs_payment on public.webhook_logs(payment_request_id);

drop trigger if exists trg_webhook_logs_touch on public.webhook_logs;
create trigger trg_webhook_logs_touch before update on public.webhook_logs
  for each row execute function public.touch_updated_at();

-- ----------------------------------------------------------------------------
-- notifications
-- ----------------------------------------------------------------------------
create table if not exists public.notifications (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid              not null references public.profiles(id) on delete cascade,
  title      text              not null,
  message    text              not null,
  type       notification_type not null default 'SYSTEM',
  metadata   jsonb             not null default '{}'::jsonb,
  is_read    boolean           not null default false,
  created_at timestamptz       not null default now()
);

create index if not exists idx_notifications_user on public.notifications(user_id, created_at desc);

-- ----------------------------------------------------------------------------
-- audit_logs
-- ----------------------------------------------------------------------------
create table if not exists public.audit_logs (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid        references public.profiles(id) on delete set null,
  action      text        not null,
  entity_type text,
  entity_id   text,
  metadata    jsonb       not null default '{}'::jsonb,
  ip_address  text,
  created_at  timestamptz not null default now()
);

create index if not exists idx_audit_logs_user on public.audit_logs(user_id, created_at desc);
create index if not exists idx_audit_logs_action on public.audit_logs(action, created_at desc);

-- ----------------------------------------------------------------------------
-- idempotency_keys - blocks double transfers / double payments on retry
-- ----------------------------------------------------------------------------
create table if not exists public.idempotency_keys (
  key        text        primary key,
  user_id    uuid        references public.profiles(id) on delete cascade,
  scope      text        not null,
  response   jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_idempotency_created on public.idempotency_keys(created_at);
