-- Media library columns for the Generations gallery.
-- Run once in Supabase → SQL Editor.

alter table public.generations add column if not exists user_id uuid references auth.users(id) on delete set null;
alter table public.generations add column if not exists type text;
alter table public.generations add column if not exists title text;
alter table public.generations add column if not exists url text;

update public.generations
set url = coalesce(url, result_image_url)
where url is null;

update public.generations
set title = coalesce(title, product_name)
where title is null;

update public.generations
set type = case
  when coalesce(url, result_image_url) ~* '\.(glb|gltf|usdz)(\?|$)' then '3d'
  when coalesce(url, result_image_url) ~* '\.(mp4|webm|mov)(\?|$)' then 'video'
  else 'photo'
end
where type is null;

do $$ begin
  alter table public.generations
    add constraint generations_type_check check (type in ('photo', 'video', 'banner', '3d'));
exception
  when duplicate_object then null;
end $$;

create index if not exists generations_user_id_created_at_idx
  on public.generations (user_id, created_at desc);

create index if not exists generations_type_created_at_idx
  on public.generations (type, created_at desc);

drop policy if exists "Users can delete own generations" on public.generations;
create policy "Users can delete own generations"
  on public.generations for delete
  using (user_id is null or auth.uid() = user_id);
