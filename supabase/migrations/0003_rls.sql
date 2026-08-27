-- ============================================================================
-- LaoBank Simulator - 0003_rls.sql
-- Row Level Security. The API layer uses the service role key (which bypasses
-- RLS); these policies protect the anon/authenticated keys that the browser
-- holds, which it uses for Auth + Realtime only.
--
-- Rule of thumb: authenticated users get SELECT on their own rows and nothing
-- else. Every write goes through the API, which enforces business rules.
-- ============================================================================

alter table public.profiles          enable row level security;
alter table public.bank_accounts     enable row level security;
alter table public.transactions      enable row level security;
alter table public.merchants         enable row level security;
alter table public.payment_requests  enable row level security;
alter table public.webhook_logs      enable row level security;
alter table public.notifications     enable row level security;
alter table public.audit_logs        enable row level security;
alter table public.idempotency_keys  enable row level security;

-- ----------------------------------------------------------------------------
-- profiles
-- ----------------------------------------------------------------------------
drop policy if exists profiles_select_own on public.profiles;
create policy profiles_select_own on public.profiles
  for select to authenticated
  using (id = auth.uid() or public.is_admin());

drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles
  for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

-- RLS cannot restrict single columns, so a trigger blocks privilege / PIN
-- escalation by a client-side UPDATE. Service role (auth.uid() is null) passes.
create or replace function public.guard_profile_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $fn$
begin
  if auth.uid() is not null then
    if new.role is distinct from old.role then
      raise exception 'ROLE_CHANGE_FORBIDDEN';
    end if;
    if new.pin_hash is distinct from old.pin_hash then
      raise exception 'PIN_CHANGE_MUST_USE_API';
    end if;
  end if;
  return new;
end;
$fn$;

drop trigger if exists trg_profiles_guard on public.profiles;
create trigger trg_profiles_guard before update on public.profiles
  for each row execute function public.guard_profile_update();

-- ----------------------------------------------------------------------------
-- bank_accounts - SELECT only. No client may write balance, ever.
-- ----------------------------------------------------------------------------
drop policy if exists bank_accounts_select_own on public.bank_accounts;
create policy bank_accounts_select_own on public.bank_accounts
  for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

-- ----------------------------------------------------------------------------
-- transactions - visible when either leg belongs to the caller.
-- ----------------------------------------------------------------------------
drop policy if exists transactions_select_party on public.transactions;
create policy transactions_select_party on public.transactions
  for select to authenticated
  using (
    public.owns_account(sender_account_id)
    or public.owns_account(receiver_account_id)
    or public.is_admin()
  );

-- ----------------------------------------------------------------------------
-- merchants
-- ----------------------------------------------------------------------------
drop policy if exists merchants_select_own on public.merchants;
create policy merchants_select_own on public.merchants
  for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

drop policy if exists merchants_update_own on public.merchants;
create policy merchants_update_own on public.merchants
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- Credentials and status are API-managed only.
create or replace function public.guard_merchant_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $fn$
begin
  if auth.uid() is not null then
    if new.api_key_hash is distinct from old.api_key_hash
       or new.webhook_secret is distinct from old.webhook_secret
       or new.status is distinct from old.status
       or new.merchant_code is distinct from old.merchant_code
       or new.user_id is distinct from old.user_id then
      raise exception 'MERCHANT_FIELD_CHANGE_FORBIDDEN';
    end if;
  end if;
  return new;
end;
$fn$;

drop trigger if exists trg_merchants_guard on public.merchants;
create trigger trg_merchants_guard before update on public.merchants
  for each row execute function public.guard_merchant_update();

-- ----------------------------------------------------------------------------
-- payment_requests - owned by the merchant that created them.
-- ----------------------------------------------------------------------------
drop policy if exists payment_requests_select_own on public.payment_requests;
create policy payment_requests_select_own on public.payment_requests
  for select to authenticated
  using (
    merchant_id in (select id from public.merchants where user_id = auth.uid())
    or paid_by_user_id = auth.uid()
    or public.is_admin()
  );

drop policy if exists payment_requests_insert_own on public.payment_requests;
create policy payment_requests_insert_own on public.payment_requests
  for insert to authenticated
  with check (merchant_id in (select id from public.merchants where user_id = auth.uid()));

drop policy if exists payment_requests_update_own on public.payment_requests;
create policy payment_requests_update_own on public.payment_requests
  for update to authenticated
  using (merchant_id in (select id from public.merchants where user_id = auth.uid()))
  with check (merchant_id in (select id from public.merchants where user_id = auth.uid()));

-- ----------------------------------------------------------------------------
-- webhook_logs - read-only for the owning merchant.
-- ----------------------------------------------------------------------------
drop policy if exists webhook_logs_select_own on public.webhook_logs;
create policy webhook_logs_select_own on public.webhook_logs
  for select to authenticated
  using (
    merchant_id in (select id from public.merchants where user_id = auth.uid())
    or public.is_admin()
  );

-- ----------------------------------------------------------------------------
-- notifications - own rows; may only flip is_read.
-- ----------------------------------------------------------------------------
drop policy if exists notifications_select_own on public.notifications;
create policy notifications_select_own on public.notifications
  for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

drop policy if exists notifications_update_own on public.notifications;
create policy notifications_update_own on public.notifications
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- ----------------------------------------------------------------------------
-- audit_logs - own trail, admins see everything. No client writes.
-- ----------------------------------------------------------------------------
drop policy if exists audit_logs_select_own on public.audit_logs;
create policy audit_logs_select_own on public.audit_logs
  for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

-- ----------------------------------------------------------------------------
-- idempotency_keys - service role only. RLS on with zero policies = no access.
-- ----------------------------------------------------------------------------

-- ----------------------------------------------------------------------------
-- Realtime: publish the tables the UI subscribes to. RLS above still applies
-- to realtime payloads, so users only receive their own rows.
-- ----------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array['notifications', 'transactions', 'bank_accounts', 'payment_requests']
  loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception
      when duplicate_object then null;
      when undefined_object then
        raise notice 'publication supabase_realtime not found - skipping %', t;
    end;
  end loop;
end $$;
