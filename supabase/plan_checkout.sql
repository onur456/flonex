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
        credits = case when already then public.profiles.credits else excluded.credits end,
        credits_balance = case
          when already then public.profiles.credits_balance
          else excluded.credits_balance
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
