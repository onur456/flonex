-- Один раз в Supabase → SQL Editor. Тарифы, баланс и атомарное списание кредитов.
alter table public.profiles add column if not exists plan_tier text;
alter table public.profiles add column if not exists credits_balance integer;
alter table public.profiles add column if not exists connected_store_id text;
alter table public.profiles add column if not exists connected_social_accounts text[];
alter table public.profiles add column if not exists monthly_ab_tests_count integer;
alter table public.profiles add column if not exists monthly_ab_tests_period date;
alter table public.profiles add column if not exists updated_at timestamptz default now();

update public.profiles
set
  plan_tier = coalesce(plan_tier, 'free'),
  credits_balance = coalesce(credits_balance, credits, 12),
  credits = coalesce(credits_balance, credits, 12),
  connected_social_accounts = coalesce(connected_social_accounts, '{}'),
  monthly_ab_tests_count = coalesce(monthly_ab_tests_count, 0),
  monthly_ab_tests_period = coalesce(
    monthly_ab_tests_period,
    (date_trunc('month', timezone('utc', now())))::date
  );

alter table public.profiles alter column plan_tier set default 'free';
alter table public.profiles alter column plan_tier set not null;
alter table public.profiles alter column credits set default 12;
alter table public.profiles alter column credits_balance set default 12;
alter table public.profiles alter column credits_balance set not null;
alter table public.profiles alter column connected_social_accounts set default '{}';
alter table public.profiles alter column connected_social_accounts set not null;
alter table public.profiles alter column monthly_ab_tests_count set default 0;
alter table public.profiles alter column monthly_ab_tests_count set not null;
alter table public.profiles alter column monthly_ab_tests_period set default (date_trunc('month', timezone('utc', now())))::date;
alter table public.profiles alter column monthly_ab_tests_period set not null;

do $$ begin
  alter table public.profiles
    add constraint profiles_plan_tier_check check (plan_tier in ('free', 'pro', 'scale'));
exception
  when duplicate_object then null;
end $$;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, plan_tier, credits, credits_balance)
  values (new.id, 'free', 12, 12)
  on conflict (id) do nothing;
  return new;
end;
$$;

create or replace function public.consume_action(p_action text)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  amount integer;
  new_balance integer;
  profile record;
  period date := (date_trunc('month', timezone('utc', now())))::date;
  ab_limit integer;
begin
  if uid is null then
    raise exception 'UNAUTHENTICATED';
  end if;

  amount := case p_action
    when 'GENERATION_PHOTO' then 10
    when 'GENERATION_3D' then 30
    when 'GENERATION_VIDEO' then 50
    when 'SHOPIFY_SYNC' then 2
    when 'SOCIAL_PUBLISH' then 3
    when 'AB_TEST_START' then 15
    else null
  end;

  if amount is null then
    raise exception 'UNKNOWN_ACTION';
  end if;

  insert into public.profiles (id, plan_tier, credits, credits_balance)
  values (uid, 'free', 12, 12)
  on conflict (id) do nothing;

  select * into profile
  from public.profiles
  where id = uid
  for update;

  if profile.monthly_ab_tests_period is distinct from period then
    profile.monthly_ab_tests_count := 0;
    profile.monthly_ab_tests_period := period;
  end if;

  if p_action = 'GENERATION_VIDEO' and profile.plan_tier = 'free' then
    raise exception 'PLAN_FEATURE';
  end if;
  if p_action = 'GENERATION_3D' and profile.plan_tier = 'free' then
    raise exception 'PLAN_FEATURE';
  end if;
  if p_action in ('SHOPIFY_SYNC', 'SOCIAL_PUBLISH', 'AB_TEST_START') and profile.plan_tier = 'free' then
    raise exception 'PLAN_FEATURE';
  end if;

  if p_action = 'AB_TEST_START' then
    ab_limit := case profile.plan_tier
      when 'pro' then 5
      when 'scale' then 15
      else 0
    end;
    if profile.monthly_ab_tests_count >= ab_limit then
      raise exception 'PLAN_LIMIT';
    end if;
    profile.monthly_ab_tests_count := profile.monthly_ab_tests_count + 1;
  end if;

  if profile.credits_balance < amount then
    raise exception 'INSUFFICIENT_CREDITS';
  end if;

  update public.profiles
  set credits_balance = profile.credits_balance - amount,
      credits = profile.credits_balance - amount,
      monthly_ab_tests_count = profile.monthly_ab_tests_count,
      monthly_ab_tests_period = profile.monthly_ab_tests_period,
      updated_at = now()
  where id = uid
  returning credits_balance into new_balance;

  return new_balance;
end;
$$;

revoke all on function public.consume_action(text) from public, anon;
grant execute on function public.consume_action(text) to authenticated;

create or replace function public.refund_action(p_user_id uuid, p_action text)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  amount integer;
  new_balance integer;
begin
  amount := case p_action
    when 'GENERATION_PHOTO' then 10
    when 'GENERATION_3D' then 30
    when 'GENERATION_VIDEO' then 50
    when 'SHOPIFY_SYNC' then 2
    when 'SOCIAL_PUBLISH' then 3
    when 'AB_TEST_START' then 15
    else null
  end;

  if amount is null then
    raise exception 'UNKNOWN_ACTION';
  end if;

  update public.profiles
  set credits_balance = credits_balance + amount,
      credits = credits_balance + amount,
      monthly_ab_tests_count = case
        when p_action = 'AB_TEST_START' then greatest(monthly_ab_tests_count - 1, 0)
        else monthly_ab_tests_count
      end,
      updated_at = now()
  where id = p_user_id
  returning credits_balance into new_balance;

  return coalesce(new_balance, 0);
end;
$$;

revoke all on function public.refund_action(uuid, text) from public, anon, authenticated;
grant execute on function public.refund_action(uuid, text) to service_role;
