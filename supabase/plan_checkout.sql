-- Один раз в Supabase → SQL Editor. Оплата тарифов Pro / Scale через Stripe.
alter table public.profiles add column if not exists stripe_customer_id text;
alter table public.profiles add column if not exists stripe_subscription_id text;
alter table public.profiles add column if not exists stripe_subscription_status text;

create or replace function public.apply_paid_plan(
  p_user_id uuid,
  p_plan text,
  p_credits integer,
  p_ledger_id text,
  p_customer_id text,
  p_subscription_id text
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  new_balance integer;
  already boolean := false;
begin
  if p_plan not in ('pro', 'scale') then
    raise exception 'UNKNOWN_PLAN';
  end if;
  if p_credits <= 0 then
    raise exception 'credits must be positive';
  end if;

  begin
    insert into public.credit_purchases (user_id, stripe_session_id, credits)
    values (p_user_id, p_ledger_id, p_credits);
  exception
    when unique_violation then
      already := true;
  end;

  insert into public.profiles (
    id,
    plan_tier,
    credits,
    credits_balance,
    stripe_customer_id,
    stripe_subscription_id,
    stripe_subscription_status
  )
  values (
    p_user_id,
    p_plan,
    p_credits,
    p_credits,
    p_customer_id,
    p_subscription_id,
    'active'
  )
  on conflict (id) do update
    set plan_tier = excluded.plan_tier,
        credits = case
          when already then public.profiles.credits
          else public.profiles.credits + excluded.credits
        end,
        credits_balance = case
          when already then public.profiles.credits_balance
          else public.profiles.credits_balance + excluded.credits_balance
        end,
        stripe_customer_id = coalesce(excluded.stripe_customer_id, public.profiles.stripe_customer_id),
        stripe_subscription_id = coalesce(excluded.stripe_subscription_id, public.profiles.stripe_subscription_id),
        stripe_subscription_status = 'active',
        updated_at = now()
  returning credits_balance into new_balance;

  return coalesce(new_balance, 0);
end;
$$;

revoke all on function public.apply_paid_plan(uuid, text, integer, text, text, text) from public, anon, authenticated;
grant execute on function public.apply_paid_plan(uuid, text, integer, text, text, text) to service_role;

-- Fallback: пользователь подтверждает свою оплату после проверки Stripe на сервере.
create or replace function public.confirm_own_paid_plan(
  p_plan text,
  p_credits integer,
  p_ledger_id text,
  p_customer_id text,
  p_subscription_id text
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  new_balance integer;
  uid uuid := auth.uid();
  already boolean := false;
begin
  if uid is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;
  if p_plan not in ('pro', 'scale') then
    raise exception 'UNKNOWN_PLAN';
  end if;
  if p_credits <= 0 then
    raise exception 'credits must be positive';
  end if;
  if p_ledger_id is null or length(p_ledger_id) < 8 then
    raise exception 'INVALID_LEDGER';
  end if;

  begin
    insert into public.credit_purchases (user_id, stripe_session_id, credits)
    values (uid, p_ledger_id, p_credits);
  exception
    when unique_violation then
      already := true;
  end;

  begin
    update public.profiles
    set
      plan_tier = p_plan,
      credits = case when already then credits else credits + p_credits end,
      credits_balance = case when already then credits_balance else credits_balance + p_credits end,
      stripe_customer_id = coalesce(nullif(p_customer_id, ''), stripe_customer_id),
      stripe_subscription_id = coalesce(nullif(p_subscription_id, ''), stripe_subscription_id),
      stripe_subscription_status = 'active',
      updated_at = now()
    where id = uid
    returning credits_balance into new_balance;
  exception
    when undefined_column then
      update public.profiles
      set
        plan_tier = p_plan,
        credits = case when already then credits else credits + p_credits end,
        credits_balance = case when already then credits_balance else credits_balance + p_credits end,
        updated_at = now()
      where id = uid
      returning credits_balance into new_balance;
  end;

  if new_balance is null then
    insert into public.profiles (id, plan_tier, credits, credits_balance)
    values (uid, p_plan, p_credits, p_credits)
    returning credits_balance into new_balance;
  end if;

  return coalesce(new_balance, 0);
end;
$$;

revoke all on function public.confirm_own_paid_plan(text, integer, text, text, text) from public, anon;
grant execute on function public.confirm_own_paid_plan(text, integer, text, text, text) to authenticated;

create or replace function public.add_own_credits(
  p_credits integer,
  p_ledger_id text
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  new_balance integer;
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;
  if p_credits <= 0 then
    raise exception 'credits must be positive';
  end if;
  if p_ledger_id is null or length(p_ledger_id) < 8 then
    raise exception 'INVALID_LEDGER';
  end if;

  begin
    insert into public.credit_purchases (user_id, stripe_session_id, credits)
    values (uid, p_ledger_id, p_credits);
  exception
    when unique_violation then
      select coalesce(credits_balance, credits) into new_balance
      from public.profiles
      where id = uid;
      return coalesce(new_balance, 0);
  end;

  update public.profiles
  set
    credits_balance = credits_balance + p_credits,
    credits = credits + p_credits,
    updated_at = now()
  where id = uid
  returning credits_balance into new_balance;

  if new_balance is null then
    insert into public.profiles (id, credits, credits_balance)
    values (uid, p_credits, p_credits)
    returning credits_balance into new_balance;
  end if;

  return coalesce(new_balance, 0);
end;
$$;

revoke all on function public.add_own_credits(integer, text) from public, anon;
grant execute on function public.add_own_credits(integer, text) to authenticated;

drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);
