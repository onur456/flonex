-- Run this in Supabase SQL Editor (Dashboard → SQL → New query)

-- Table for saved generations
create table if not exists public.generations (
  id uuid default gen_random_uuid() primary key,
  original_image_url text not null,
  result_image_url text not null,
  prompt text,
  style text,
  product_name text,
  category text,
  created_at timestamptz default now()
);

-- Existing projects created this table before product_name/category existed.
-- CREATE TABLE IF NOT EXISTS will not add those columns, so alter explicitly.
alter table public.generations
  add column if not exists product_name text,
  add column if not exists category text;

alter table public.generations enable row level security;

drop policy if exists "Allow public read generations" on public.generations;
create policy "Allow public read generations"
  on public.generations for select
  using (true);

drop policy if exists "Allow public insert generations" on public.generations;
create policy "Allow public insert generations"
  on public.generations for insert
  with check (true);

-- Storage bucket for generated images (create in Dashboard → Storage if missing)
-- Bucket name: generations (public)

drop policy if exists "Public read generations bucket" on storage.objects;
create policy "Public read generations bucket"
  on storage.objects for select
  using (bucket_id = 'generations');

drop policy if exists "Anon upload generations bucket" on storage.objects;
create policy "Anon upload generations bucket"
  on storage.objects for insert
  with check (bucket_id = 'generations');

-- User credit balances for Stripe Checkout
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  credits integer not null default 20,
  updated_at timestamptz default now()
);

alter table public.profiles
  add column if not exists updated_at timestamptz default now();

alter table public.profiles enable row level security;

drop policy if exists "Users can read own profile" on public.profiles;
create policy "Users can read own profile"
  on public.profiles for select
  using (auth.uid() = id);

drop policy if exists "Users can insert own profile" on public.profiles;
create policy "Users can insert own profile"
  on public.profiles for insert
  with check (auth.uid() = id);

create table if not exists public.credit_purchases (
  id uuid default gen_random_uuid() primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  stripe_session_id text not null unique,
  credits integer not null,
  created_at timestamptz default now()
);

alter table public.credit_purchases enable row level security;

drop policy if exists "Users can read own credit purchases" on public.credit_purchases;
create policy "Users can read own credit purchases"
  on public.credit_purchases for select
  using (auth.uid() = user_id);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, credits)
  values (new.id, 20)
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.add_profile_credits(
  p_user_id uuid,
  p_credits integer,
  p_stripe_session_id text
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  new_balance integer;
begin
  if p_credits <= 0 then
    raise exception 'credits must be positive';
  end if;

  begin
    insert into public.credit_purchases (user_id, stripe_session_id, credits)
    values (p_user_id, p_stripe_session_id, p_credits);
  exception
    when unique_violation then
      select credits into new_balance
      from public.profiles
      where id = p_user_id;
      return coalesce(new_balance, 0);
  end;

  insert into public.profiles (id, credits)
  values (p_user_id, p_credits)
  on conflict (id) do update
    set credits = public.profiles.credits + excluded.credits
  returning credits into new_balance;

  return new_balance;
end;
$$;

revoke all on function public.add_profile_credits(uuid, integer, text) from public, anon, authenticated;
grant execute on function public.add_profile_credits(uuid, integer, text) to service_role;

create or replace function public.spend_credits(p_amount integer)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  new_balance integer;
begin
  if p_amount <= 0 then
    raise exception 'amount must be positive';
  end if;

  update public.profiles
  set credits = credits - p_amount,
      updated_at = now()
  where id = auth.uid()
    and credits >= p_amount
  returning credits into new_balance;

  if new_balance is null then
    raise exception 'INSUFFICIENT_CREDITS';
  end if;

  return new_balance;
end;
$$;

revoke all on function public.spend_credits(integer) from public, anon;
grant execute on function public.spend_credits(integer) to authenticated;

-- Connected social accounts for auto-publishing.
-- Строка существует только у подключённого аккаунта: отключение — это delete.
-- Токены платформ здесь держать нельзя — пользователь читает эту таблицу.
-- Они лежат в public.social_account_secrets ниже.
create table if not exists public.social_accounts (
  user_id uuid not null references auth.users(id) on delete cascade,
  platform text not null,
  username text,
  avatar_url text,
  auto_publish boolean not null default false,
  connected_at timestamptz not null default now(),
  primary key (user_id, platform),
  constraint social_accounts_platform_check
    check (platform in ('instagram', 'facebook', 'tiktok'))
);

alter table public.social_accounts enable row level security;

drop policy if exists "Users can read own social accounts" on public.social_accounts;
create policy "Users can read own social accounts"
  on public.social_accounts for select
  using (auth.uid() = user_id);

drop policy if exists "Users can connect own social accounts" on public.social_accounts;
create policy "Users can connect own social accounts"
  on public.social_accounts for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own social accounts" on public.social_accounts;
create policy "Users can update own social accounts"
  on public.social_accounts for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can disconnect own social accounts" on public.social_accounts;
create policy "Users can disconnect own social accounts"
  on public.social_accounts for delete
  using (auth.uid() = user_id);

-- Объект, в который публикуем: id страницы для facebook, id профессионального
-- аккаунта Instagram для instagram. У tiktok (пока заглушка) остаётся null.
alter table public.social_accounts
  add column if not exists platform_account_id text;

-- Instagram публикуется токеном связанной страницы Facebook, поэтому её id
-- нужен отдельно — по нему видно, через какую страницу идёт постинг.
alter table public.social_accounts
  add column if not exists page_id text;

-- Access-токены платформ. RLS включён, и политик намеренно нет ни одной:
-- anon и authenticated не получат ни одной строки, читает только service_role,
-- который RLS обходит. Отключение аккаунта удаляет токен каскадом.
create table if not exists public.social_account_secrets (
  user_id uuid not null,
  platform text not null,
  access_token text not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, platform),
  foreign key (user_id, platform)
    references public.social_accounts(user_id, platform) on delete cascade
);

alter table public.social_account_secrets enable row level security;
revoke all on public.social_account_secrets from anon, authenticated;

-- TikTok access-токен истекает примерно через сутки, публикация без refresh
-- невозможна. У Meta поле остаётся null.
alter table public.social_account_secrets
  add column if not exists refresh_token text;

-- 3D meshes from Image to 3D (TripoSR). Bucket must be public so the viewer
-- and Fal.ai can fetch the GLB without a signed URL.
insert into storage.buckets (id, name, public)
values ('3d-models', '3d-models', true)
on conflict (id) do update set public = true;

drop policy if exists "Public read 3d-models bucket" on storage.objects;
create policy "Public read 3d-models bucket"
  on storage.objects for select
  using (bucket_id = '3d-models');

drop policy if exists "Anon upload 3d-models bucket" on storage.objects;
create policy "Anon upload 3d-models bucket"
  on storage.objects for insert
  with check (bucket_id = '3d-models');

create table if not exists public.generated_models (
  id uuid default gen_random_uuid() primary key,
  source_image_url text not null,
  model_url text not null,
  product_name text,
  created_at timestamptz default now()
);

alter table public.generated_models enable row level security;

drop policy if exists "Allow public read generated models" on public.generated_models;
create policy "Allow public read generated models"
  on public.generated_models for select
  using (true);

drop policy if exists "Allow public insert generated models" on public.generated_models;
create policy "Allow public insert generated models"
  on public.generated_models for insert
  with check (true);

-- Content planner: scheduled social posts shown on the Calendar view.
create table if not exists public.scheduled_posts (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references auth.users(id) on delete cascade,
  media_url text not null,
  media_type text not null,
  platform text not null,
  account_label text,
  caption text,
  scheduled_at timestamptz not null,
  status text not null default 'scheduled',
  created_at timestamptz default now(),
  constraint scheduled_posts_media_type_check
    check (media_type in ('image', 'video')),
  constraint scheduled_posts_platform_check
    check (platform in ('instagram', 'facebook', 'tiktok')),
  constraint scheduled_posts_status_check
    check (status in ('scheduled', 'queued', 'published', 'failed'))
);

alter table public.scheduled_posts enable row level security;

drop policy if exists "Users can read own scheduled posts" on public.scheduled_posts;
create policy "Users can read own scheduled posts"
  on public.scheduled_posts for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own scheduled posts" on public.scheduled_posts;
create policy "Users can insert own scheduled posts"
  on public.scheduled_posts for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own scheduled posts" on public.scheduled_posts;
create policy "Users can update own scheduled posts"
  on public.scheduled_posts for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete own scheduled posts" on public.scheduled_posts;
create policy "Users can delete own scheduled posts"
  on public.scheduled_posts for delete
  using (auth.uid() = user_id);

alter table public.scheduled_posts
  drop constraint if exists scheduled_posts_platform_check;

alter table public.scheduled_posts
  add constraint scheduled_posts_platform_check
  check (platform in ('instagram', 'facebook', 'tiktok', 'shopify'));

alter table public.scheduled_posts
  add column if not exists product_title text,
  add column if not exists product_description text,
  add column if not exists product_price text,
  add column if not exists model_3d_url text;

-- Shopify stores. The access_token column holds ciphertext (AES-GCM), never
-- the raw Admin API token. Client queries should select id/shop_domain only.
create table if not exists public.shopify_stores (
  id uuid default gen_random_uuid() primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  shop_domain text not null,
  access_token text not null,
  created_at timestamptz not null default now(),
  unique (user_id, shop_domain)
);

alter table public.shopify_stores enable row level security;

drop policy if exists "Users can read own shopify stores" on public.shopify_stores;
create policy "Users can read own shopify stores"
  on public.shopify_stores for select
  using (auth.uid() = user_id);

-- Tokens must not be written by the browser. Inserts/updates go through
-- service_role in the OAuth callback.
revoke insert, update, delete on public.shopify_stores from anon, authenticated;
grant select on public.shopify_stores to authenticated;


-- Image A/B tests. Variant A is usually the product's current Shopify image,
-- variant B a FLONEX generation. Tests are written only by the server
-- (service_role), which also owns the Shopify token used to apply the winner.
create table if not exists public.product_ab_tests (
  id uuid default gen_random_uuid() primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  shop_domain text not null,
  product_id text not null,
  product_title text not null,
  variant_a_image_url text not null,
  variant_a_media_id text,
  variant_b_image_url text not null,
  variant_b_media_id text,
  duration_days integer not null,
  status text not null default 'active',
  winner text,
  started_at timestamptz not null default now(),
  ends_at timestamptz not null,
  applied_at timestamptz,
  created_at timestamptz not null default now(),
  constraint product_ab_tests_status_check check (status in ('active', 'completed')),
  constraint product_ab_tests_winner_check check (winner is null or winner in ('A', 'B')),
  constraint product_ab_tests_duration_check check (duration_days between 1 and 90),
  constraint product_ab_tests_variants_differ check (variant_a_image_url <> variant_b_image_url)
);

-- Two simultaneous tests on one product would split the same traffic.
create unique index if not exists product_ab_tests_one_active_per_product
  on public.product_ab_tests (user_id, shop_domain, product_id)
  where status = 'active';

create index if not exists product_ab_tests_user_created_idx
  on public.product_ab_tests (user_id, created_at desc);

alter table public.product_ab_tests enable row level security;

drop policy if exists "Users can read own ab tests" on public.product_ab_tests;
create policy "Users can read own ab tests"
  on public.product_ab_tests for select
  using (auth.uid() = user_id);

revoke insert, update, delete on public.product_ab_tests from anon, authenticated;
grant select on public.product_ab_tests to authenticated;

-- One row per window in which a variant was the live product image.
-- The rotation job swaps the image and fills the counters for its window.
create table if not exists public.test_rotations (
  id uuid default gen_random_uuid() primary key,
  test_id uuid not null references public.product_ab_tests(id) on delete cascade,
  variant text not null,
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  impressions integer not null default 0,
  clicks integer not null default 0,
  orders integer not null default 0,
  constraint test_rotations_variant_check check (variant in ('A', 'B')),
  constraint test_rotations_counters_check check (impressions >= 0 and clicks >= 0 and orders >= 0)
);

create index if not exists test_rotations_test_idx
  on public.test_rotations (test_id, started_at);

alter table public.test_rotations enable row level security;

drop policy if exists "Users can read own test rotations" on public.test_rotations;
create policy "Users can read own test rotations"
  on public.test_rotations for select
  using (
    exists (
      select 1 from public.product_ab_tests t
      where t.id = test_rotations.test_id and t.user_id = auth.uid()
    )
  );

revoke insert, update, delete on public.test_rotations from anon, authenticated;
grant select on public.test_rotations to authenticated;


-- Canva Connect. access_token / refresh_token hold AES-GCM ciphertext.
-- Пользователь читает и пишет только свою строку — service_role на Vercel не нужен.
create table if not exists public.canva_connections (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  access_token text not null,
  refresh_token text not null,
  expires_at timestamptz not null,
  scopes text not null default '',
  connected_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.canva_connections enable row level security;
revoke all on public.canva_connections from anon;
grant select, insert, update, delete on public.canva_connections to authenticated;

drop policy if exists "canva_connections_own" on public.canva_connections;
create policy "canva_connections_own"
  on public.canva_connections
  for all
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());