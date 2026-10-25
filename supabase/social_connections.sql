-- Optional ledger of Meta pages selected during Login for Business.
-- Tokens stay service_role-only: no policies for anon/authenticated.
create table if not exists public.social_connections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  provider text not null,
  external_account_id text not null,
  page_id text,
  page_name text,
  access_token text not null,
  instagram_account_id text,
  instagram_username text,
  instagram_avatar_url text,
  token_expires_at timestamptz,
  scopes text,
  updated_at timestamptz not null default now(),
  constraint social_connections_provider_check
    check (provider in ('facebook', 'instagram', 'tiktok')),
  constraint social_connections_unique_account
    unique (user_id, provider, external_account_id)
);

alter table public.social_connections enable row level security;
revoke all on public.social_connections from anon, authenticated;

create index if not exists social_connections_user_id_idx
  on public.social_connections (user_id);

-- Existing installs created the table with facebook/instagram only.
alter table public.social_connections
  drop constraint if exists social_connections_provider_check;

alter table public.social_connections
  add constraint social_connections_provider_check
  check (provider in ('facebook', 'instagram', 'tiktok'));
