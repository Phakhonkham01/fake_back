-- ============================================================================
-- LaoBank Simulator - 0002_functions.sql
-- Reference generators, account provisioning, and ATOMIC money movement.
--
-- All balance mutation happens inside these functions. Nothing else in the
-- system is allowed to write bank_accounts.balance, so "sender debited but
-- receiver never credited" is structurally impossible: a single SQL statement
-- (the function call) is a single PostgreSQL transaction.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- generate_account_number() -> LAO-100000001, LAO-100000002, ...
-- Uniqueness comes from a sequence, so concurrent registrations never collide.
-- ----------------------------------------------------------------------------
create or replace function public.generate_account_number()
returns text
language sql
volatile
set search_path = public
as $fn$
  select 'LAO-' || nextval('public.account_number_seq')::text;
$fn$;

-- ----------------------------------------------------------------------------
-- generate_reference('TXN') -> TXN-20260827-8F3A1C2D9E4B
--
-- Randomness comes from gen_random_uuid(), which is core PostgreSQL 13+. The
-- obvious choice, pgcrypto's gen_random_bytes(), is NOT usable here: Supabase
-- installs pgcrypto into the `extensions` schema, so a SECURITY DEFINER
-- function pinned to `search_path = public` cannot see it. Dropping the
-- extension dependency makes these functions portable instead.
--
-- 12 hex chars per day-prefix keeps collisions negligible; transaction_reference
-- is UNIQUE regardless, so a clash would roll the transfer back rather than
-- duplicate a reference.
-- ----------------------------------------------------------------------------
create or replace function public.generate_reference(p_prefix text)
returns text
language sql
volatile
set search_path = public
as $fn$
  select upper(p_prefix)
      || '-' || to_char(now(), 'YYYYMMDD')
      || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12));
$fn$;

-- ----------------------------------------------------------------------------
-- create_bank_account - provisions an account with a generated number.
-- Retries on the (practically impossible) unique collision.
-- ----------------------------------------------------------------------------
create or replace function public.create_bank_account(
  p_user_id         uuid,
  p_account_name    text,
  p_initial_balance numeric default 0,
  p_is_primary      boolean default false
)
returns setof public.bank_accounts
language plpgsql
security definer
set search_path = public
as $fn$
declare
  v_account public.bank_accounts;
  v_attempt integer := 0;
begin
  if p_initial_balance < 0 then
    raise exception 'INVALID_INITIAL_BALANCE';
  end if;

  loop
    v_attempt := v_attempt + 1;
    begin
      insert into public.bank_accounts (user_id, account_number, account_name, balance, is_primary)
      values (p_user_id, public.generate_account_number(), p_account_name, p_initial_balance, p_is_primary)
      returning * into v_account;
      -- SETOF (not a bare composite) so PostgREST answers with an array,
      -- which is what supabase-js .single() expects.
      return next v_account;
      return;
    exception when unique_violation then
      if v_attempt >= 5 then
        raise exception 'ACCOUNT_NUMBER_GENERATION_FAILED';
      end if;
    end;
  end loop;
end;
$fn$;

-- ----------------------------------------------------------------------------
-- transfer_funds - THE atomic money movement primitive.
--
-- Guarantees:
--   * both accounts are row-locked in a deterministic order (by id) so two
--     opposite transfers cannot deadlock;
--   * balance >= amount is checked while holding the lock;
--   * debit, credit, transaction row and both notifications commit together;
--   * an idempotency key makes a retry return the ORIGINAL transaction
--     instead of moving money twice.
--
-- Raised messages are contract: the API layer maps them to HTTP codes.
-- ----------------------------------------------------------------------------
create or replace function public.transfer_funds(
  p_user_id                 uuid,
  p_sender_account_id       uuid,
  p_receiver_account_number text,
  p_amount                  numeric,
  p_description             text default null,
  p_transaction_type        transaction_type default 'ACCOUNT_TRANSFER',
  p_idempotency_key         text default null,
  p_payment_request_id      uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $fn$
declare
  v_sender          public.bank_accounts;
  v_receiver        public.bank_accounts;
  v_receiver_id     uuid;
  v_receiver_number text := upper(trim(p_receiver_account_number));
  v_amount          numeric(18,2) := round(p_amount::numeric, 2);
  v_txn             public.transactions;
  v_sender_name     text;
  v_receiver_name   text;
  v_existing        jsonb;
  v_result          jsonb;
begin
  -- ---- idempotency gate ----------------------------------------------------
  if p_idempotency_key is not null and length(p_idempotency_key) > 0 then
    begin
      insert into public.idempotency_keys (key, user_id, scope)
      values (p_idempotency_key, p_user_id, 'TRANSFER');
    exception when unique_violation then
      select response into v_existing
        from public.idempotency_keys
       where key = p_idempotency_key;
      if v_existing is null then
        raise exception 'IDEMPOTENT_REQUEST_IN_PROGRESS';
      end if;
      return v_existing || jsonb_build_object('idempotent_replay', true);
    end;
  end if;

  -- ---- validation ----------------------------------------------------------
  if v_amount is null or v_amount <= 0 then
    raise exception 'INVALID_AMOUNT';
  end if;

  select id into v_receiver_id
    from public.bank_accounts
   where account_number = v_receiver_number;

  if v_receiver_id is null then
    raise exception 'RECEIVER_ACCOUNT_NOT_FOUND';
  end if;

  if v_receiver_id = p_sender_account_id then
    raise exception 'SELF_TRANSFER_NOT_ALLOWED';
  end if;

  -- Deterministic lock order (ascending id) prevents deadlocks between
  -- simultaneous A->B and B->A transfers.
  perform 1
     from public.bank_accounts
    where id in (p_sender_account_id, v_receiver_id)
    order by id
      for update;

  select * into v_sender   from public.bank_accounts where id = p_sender_account_id;
  select * into v_receiver from public.bank_accounts where id = v_receiver_id;

  if v_sender.id is null then
    raise exception 'SENDER_ACCOUNT_NOT_FOUND';
  end if;
  if v_sender.user_id <> p_user_id then
    raise exception 'SENDER_ACCOUNT_FORBIDDEN';
  end if;
  if v_sender.status <> 'ACTIVE' then
    raise exception 'SENDER_ACCOUNT_INACTIVE';
  end if;
  if v_receiver.status <> 'ACTIVE' then
    raise exception 'RECEIVER_ACCOUNT_INACTIVE';
  end if;
  if v_sender.balance < v_amount then
    raise exception 'INSUFFICIENT_BALANCE';
  end if;

  -- ---- money movement (single transaction) ---------------------------------
  update public.bank_accounts
     set balance = balance - v_amount
   where id = v_sender.id;

  update public.bank_accounts
     set balance = balance + v_amount
   where id = v_receiver.id;

  insert into public.transactions (
    transaction_reference, sender_account_id, receiver_account_id,
    amount, currency, transaction_type, status, description,
    payment_request_id, completed_at
  ) values (
    public.generate_reference('TXN'), v_sender.id, v_receiver.id,
    v_amount, 'LAK', p_transaction_type, 'SUCCESS', p_description,
    p_payment_request_id, now()
  ) returning * into v_txn;

  select full_name into v_sender_name   from public.profiles where id = v_sender.user_id;
  select full_name into v_receiver_name from public.profiles where id = v_receiver.user_id;

  -- ---- notifications for both sides ---------------------------------------
  insert into public.notifications (user_id, title, message, type, metadata)
  values (
    v_sender.user_id,
    'Transfer sent',
    'You sent LAK ' || trim(to_char(v_amount, 'FM999,999,999,990.00')) ||
      ' to ' || coalesce(v_receiver_name, v_receiver.account_name) ||
      ' (' || v_receiver.account_number || ')',
    case when p_transaction_type = 'MERCHANT_PAYMENT' then 'PAYMENT_SENT'::notification_type
         else 'TRANSFER_OUT'::notification_type end,
    jsonb_build_object(
      'transaction_id', v_txn.id,
      'transaction_reference', v_txn.transaction_reference,
      'amount', v_amount,
      'account_id', v_sender.id
    )
  );

  insert into public.notifications (user_id, title, message, type, metadata)
  values (
    v_receiver.user_id,
    'Money received',
    'You received LAK ' || trim(to_char(v_amount, 'FM999,999,999,990.00')) ||
      ' from ' || coalesce(v_sender_name, v_sender.account_name) ||
      ' (' || v_sender.account_number || ')',
    case when p_transaction_type = 'MERCHANT_PAYMENT' then 'PAYMENT_RECEIVED'::notification_type
         else 'TRANSFER_IN'::notification_type end,
    jsonb_build_object(
      'transaction_id', v_txn.id,
      'transaction_reference', v_txn.transaction_reference,
      'amount', v_amount,
      'account_id', v_receiver.id
    )
  );

  -- ---- result --------------------------------------------------------------
  v_result := jsonb_build_object(
    'id', v_txn.id,
    'transaction_reference', v_txn.transaction_reference,
    'amount', v_txn.amount,
    'currency', v_txn.currency,
    'transaction_type', v_txn.transaction_type,
    'status', v_txn.status,
    'description', v_txn.description,
    'created_at', v_txn.created_at,
    'completed_at', v_txn.completed_at,
    'payment_request_id', v_txn.payment_request_id,
    'sender', jsonb_build_object(
      'account_id', v_sender.id,
      'account_number', v_sender.account_number,
      'account_name', v_sender.account_name,
      'holder_name', v_sender_name,
      'balance_after', v_sender.balance - v_amount
    ),
    'receiver', jsonb_build_object(
      'account_id', v_receiver.id,
      'account_number', v_receiver.account_number,
      'account_name', v_receiver.account_name,
      'holder_name', v_receiver_name
    )
  );

  if p_idempotency_key is not null and length(p_idempotency_key) > 0 then
    update public.idempotency_keys
       set response = v_result
     where key = p_idempotency_key;
  end if;

  return v_result;
end;
$fn$;

-- ----------------------------------------------------------------------------
-- pay_payment_request - customer pays a merchant QR.
--
-- The payment_requests row is locked FOR UPDATE before its status is read, so
-- two concurrent scans of the same QR cannot both succeed. Combined with the
-- status check this is the double-payment guard.
-- ----------------------------------------------------------------------------
create or replace function public.pay_payment_request(
  p_user_id           uuid,
  p_sender_account_id uuid,
  p_payment_reference text,
  p_idempotency_key   text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $fn$
declare
  v_payment  public.payment_requests;
  v_merchant public.merchants;
  v_receiver public.bank_accounts;
  v_transfer jsonb;
  v_existing jsonb;
  v_result   jsonb;
begin
  -- ---- idempotency gate ----------------------------------------------------
  if p_idempotency_key is not null and length(p_idempotency_key) > 0 then
    begin
      insert into public.idempotency_keys (key, user_id, scope)
      values (p_idempotency_key, p_user_id, 'PAYMENT');
    exception when unique_violation then
      select response into v_existing
        from public.idempotency_keys
       where key = p_idempotency_key;
      if v_existing is null then
        raise exception 'IDEMPOTENT_REQUEST_IN_PROGRESS';
      end if;
      return v_existing || jsonb_build_object('idempotent_replay', true);
    end;
  end if;

  select * into v_payment
    from public.payment_requests
   where payment_reference = upper(trim(p_payment_reference))
     for update;

  if v_payment.id is null then
    raise exception 'PAYMENT_REQUEST_NOT_FOUND';
  end if;

  if v_payment.status = 'SUCCESS' then
    raise exception 'PAYMENT_ALREADY_PAID';
  end if;

  if v_payment.status in ('CANCELLED', 'FAILED') then
    raise exception 'PAYMENT_NOT_PAYABLE';
  end if;

  if v_payment.expires_at <= now() then
    update public.payment_requests set status = 'EXPIRED' where id = v_payment.id;
    raise exception 'PAYMENT_EXPIRED';
  end if;

  if v_payment.status = 'EXPIRED' then
    raise exception 'PAYMENT_EXPIRED';
  end if;

  select * into v_merchant from public.merchants where id = v_payment.merchant_id;
  if v_merchant.id is null then
    raise exception 'MERCHANT_NOT_FOUND';
  end if;
  if v_merchant.status <> 'ACTIVE' then
    raise exception 'MERCHANT_SUSPENDED';
  end if;

  -- Settlement account, or the merchant owner's primary/oldest account.
  if v_merchant.settlement_account_id is not null then
    select * into v_receiver from public.bank_accounts where id = v_merchant.settlement_account_id;
  end if;

  if v_receiver.id is null then
    select * into v_receiver
      from public.bank_accounts
     where user_id = v_merchant.user_id and status = 'ACTIVE'
     order by is_primary desc, created_at asc
     limit 1;
  end if;

  if v_receiver.id is null then
    raise exception 'MERCHANT_SETTLEMENT_ACCOUNT_MISSING';
  end if;

  -- Inner call gets no idempotency key: the outer gate above already owns it.
  v_transfer := public.transfer_funds(
    p_user_id                 => p_user_id,
    p_sender_account_id       => p_sender_account_id,
    p_receiver_account_number => v_receiver.account_number,
    p_amount                  => v_payment.amount,
    p_description             => coalesce(v_payment.description, v_merchant.merchant_name)
                                 || ' [' || v_payment.payment_reference || ']',
    p_transaction_type        => 'MERCHANT_PAYMENT',
    p_idempotency_key         => null,
    p_payment_request_id      => v_payment.id
  );

  update public.payment_requests
     set status          = 'SUCCESS',
         paid_at         = now(),
         transaction_id  = (v_transfer ->> 'id')::uuid,
         paid_by_user_id = p_user_id
   where id = v_payment.id
  returning * into v_payment;

  v_result := jsonb_build_object(
    'payment', jsonb_build_object(
      'id', v_payment.id,
      'payment_reference', v_payment.payment_reference,
      'order_id', v_payment.order_id,
      'amount', v_payment.amount,
      'currency', v_payment.currency,
      'description', v_payment.description,
      'status', v_payment.status,
      'paid_at', v_payment.paid_at,
      'merchant_id', v_merchant.id,
      'merchant_name', v_merchant.merchant_name,
      'merchant_code', v_merchant.merchant_code
    ),
    'transaction', v_transfer
  );

  if p_idempotency_key is not null and length(p_idempotency_key) > 0 then
    update public.idempotency_keys set response = v_result where key = p_idempotency_key;
  end if;

  return v_result;
end;
$fn$;

-- ----------------------------------------------------------------------------
-- expire_payment_requests - flips PENDING requests past expires_at to EXPIRED.
-- The API calls this on a timer and before serving payment lists.
-- ----------------------------------------------------------------------------
create or replace function public.expire_payment_requests()
returns integer
language plpgsql
security definer
set search_path = public
as $fn$
declare
  v_count integer;
begin
  with expired as (
    update public.payment_requests
       set status = 'EXPIRED'
     where status = 'PENDING'
       and expires_at <= now()
    returning 1
  )
  select count(*) into v_count from expired;
  return v_count;
end;
$fn$;

-- ----------------------------------------------------------------------------
-- is_admin() - RLS helper. SECURITY DEFINER so it can read profiles without
-- re-entering the profiles policy (which would recurse).
-- ----------------------------------------------------------------------------
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $fn$
  select exists (
    select 1 from public.profiles
     where id = auth.uid() and role = 'ADMIN'
  );
$fn$;

-- ----------------------------------------------------------------------------
-- owns_account(uuid) - RLS helper for transactions.
-- ----------------------------------------------------------------------------
create or replace function public.owns_account(p_account_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $fn$
  select exists (
    select 1 from public.bank_accounts
     where id = p_account_id and user_id = auth.uid()
  );
$fn$;

-- ----------------------------------------------------------------------------
-- admin_stats() - system statistics for the admin dashboard.
-- ----------------------------------------------------------------------------
create or replace function public.admin_stats()
returns jsonb
language sql
stable
security definer
set search_path = public
as $fn$
  select jsonb_build_object(
    'users',            (select count(*) from public.profiles),
    'users_by_role',    (select coalesce(jsonb_object_agg(role, c), '{}'::jsonb)
                           from (select role::text as role, count(*) c from public.profiles group by role) r),
    'accounts',         (select count(*) from public.bank_accounts),
    'total_balance',    (select coalesce(sum(balance), 0) from public.bank_accounts),
    'merchants',        (select count(*) from public.merchants),
    'transactions',     (select count(*) from public.transactions),
    'transactions_today',(select count(*) from public.transactions
                           where created_at >= date_trunc('day', now())),
    'volume_today',     (select coalesce(sum(amount), 0) from public.transactions
                           where status = 'SUCCESS' and created_at >= date_trunc('day', now())),
    'volume_total',     (select coalesce(sum(amount), 0) from public.transactions
                           where status = 'SUCCESS'),
    'payment_requests', (select count(*) from public.payment_requests),
    'payments_by_status',(select coalesce(jsonb_object_agg(status, c), '{}'::jsonb)
                           from (select status::text as status, count(*) c from public.payment_requests group by status) p),
    'webhooks',         (select count(*) from public.webhook_logs),
    'webhooks_failed',  (select count(*) from public.webhook_logs where status = 'FAILED')
  );
$fn$;

-- ----------------------------------------------------------------------------
-- Grants. Only the service role (API layer) may invoke money movement.
-- ----------------------------------------------------------------------------
revoke all on function public.transfer_funds(uuid, uuid, text, numeric, text, transaction_type, text, uuid) from public;
revoke all on function public.pay_payment_request(uuid, uuid, text, text) from public;
revoke all on function public.create_bank_account(uuid, text, numeric, boolean) from public;

grant execute on function public.transfer_funds(uuid, uuid, text, numeric, text, transaction_type, text, uuid) to service_role;
grant execute on function public.pay_payment_request(uuid, uuid, text, text) to service_role;
grant execute on function public.create_bank_account(uuid, text, numeric, boolean) to service_role;
revoke all on function public.expire_payment_requests() from public;
revoke all on function public.admin_stats() from public;

grant execute on function public.expire_payment_requests() to service_role;
grant execute on function public.admin_stats() to service_role;
grant execute on function public.is_admin() to authenticated, service_role;
grant execute on function public.owns_account(uuid) to authenticated, service_role;
