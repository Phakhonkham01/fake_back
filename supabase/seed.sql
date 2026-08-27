-- ============================================================================
-- LaoBank Simulator - seed.sql
--
-- The primary seeder is `npm run seed` in ./backend: it creates the Supabase
-- Auth users (passwords + PINs read from backend/.env, never from source) and
-- then all profile / account / merchant rows.
--
-- This file is a SQL-only companion for operators who already have auth users
-- (registered through the UI or the seed script) and want to top balances up,
-- promote a role, or re-point a merchant callback URL. It is idempotent and
-- skips anything that is missing instead of failing.
--
-- Run it in the Supabase SQL editor, or:
--   psql "$DATABASE_URL" -f supabase/seed.sql
-- ============================================================================

-- ----------------------------------------------------------------------------
-- Helpers
-- ----------------------------------------------------------------------------
create or replace function public.seed_set_role(p_email text, p_role user_role)
returns void
language plpgsql
as $fn$
declare
  v_id uuid;
begin
  select id into v_id from public.profiles where lower(email) = lower(p_email);
  if v_id is null then
    raise notice 'seed: no profile for % - register the user first, then re-run', p_email;
    return;
  end if;
  update public.profiles set role = p_role where id = v_id;
  raise notice 'seed: % -> role %', p_email, p_role;
end;
$fn$;

create or replace function public.seed_topup(p_email text, p_balance numeric)
returns void
language plpgsql
as $fn$
declare
  v_account_id uuid;
begin
  select ba.id into v_account_id
    from public.bank_accounts ba
    join public.profiles p on p.id = ba.user_id
   where lower(p.email) = lower(p_email)
   order by ba.is_primary desc, ba.created_at asc
   limit 1;

  if v_account_id is null then
    raise notice 'seed: no bank account for % - skipping top-up', p_email;
    return;
  end if;

  update public.bank_accounts set balance = p_balance where id = v_account_id;
  raise notice 'seed: % primary account set to LAK %', p_email, p_balance;
end;
$fn$;

create or replace function public.seed_set_callback(p_merchant_code text, p_url text)
returns void
language plpgsql
as $fn$
begin
  update public.merchants set callback_url = p_url where merchant_code = p_merchant_code;
  if not found then
    raise notice 'seed: no merchant % - skipping callback url', p_merchant_code;
  else
    raise notice 'seed: merchant % callback -> %', p_merchant_code, p_url;
  end if;
end;
$fn$;

-- ----------------------------------------------------------------------------
-- Demo fixtures (section 19 of the spec)
-- ----------------------------------------------------------------------------
do $$
begin
  perform public.seed_set_role('user1@test.local',  'USER');
  perform public.seed_set_role('user2@test.local',  'USER');
  perform public.seed_set_role('merchant@test.local', 'MERCHANT');
  perform public.seed_set_role('admin@test.local',  'ADMIN');

  perform public.seed_topup('user1@test.local', 5000000);
  perform public.seed_topup('user2@test.local', 3000000);

  perform public.seed_set_callback('MCH-DEMOCOFFEE', 'http://localhost:4100/api/webhook/payment');
end $$;

-- Any PENDING request left over from a previous session gets expired properly.
select public.expire_payment_requests() as expired_payment_requests;
