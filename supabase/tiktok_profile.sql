-- Optional profile fields for TikTok OAuth status.
-- Tokens for publishing stay in social_account_secrets; these columns mirror login state.

alter table public.profiles add column if not exists tiktok_open_id text;
alter table public.profiles add column if not exists tiktok_access_token text;
