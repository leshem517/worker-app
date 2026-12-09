-- Round 1, task 3: user profiles and profile photos.
-- Run once in Supabase > SQL Editor.
--
-- Note: the phone number is NOT copied into profiles. It stays in Supabase's
-- private auth.users table, so no other user can ever read it (brief, section 5).

-- ---------------------------------------------------------------- profiles
create table if not exists public.profiles (
  id             uuid primary key references auth.users (id) on delete cascade,
  display_name   text not null check (char_length(trim(display_name)) between 1 and 50),
  avatar_url     text check (avatar_url is null or char_length(avatar_url) <= 500),
  language       text not null default 'en' check (language in ('en', 'he', 'hi', 'th', 'si')),
  origin_country text check (origin_country is null or origin_country ~ '^[A-Z]{2}$'),
  home_city      text check (home_city is null or char_length(home_city) <= 60),
  work_city      text check (work_city is null or char_length(work_city) <= 60),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

alter table public.profiles enable row level security;

-- New tables are not exposed to the API automatically in this project,
-- so grant exactly what the app needs. Anonymous visitors get nothing.
revoke all on public.profiles from anon;
grant select, insert, update on public.profiles to authenticated;

-- Signed-in users can see others' names and photos (needed for chats).
-- Tightened in task 4 to "people you share a chat or community with".
drop policy if exists "profiles: signed-in users can read" on public.profiles;
create policy "profiles: signed-in users can read"
  on public.profiles for select to authenticated
  using (true);

drop policy if exists "profiles: create own" on public.profiles;
create policy "profiles: create own"
  on public.profiles for insert to authenticated
  with check (id = (select auth.uid()));

drop policy if exists "profiles: update own" on public.profiles;
create policy "profiles: update own"
  on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

create or replace function public.touch_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists profiles_touch_updated_at on public.profiles;
create trigger profiles_touch_updated_at
  before update on public.profiles
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------- photos
-- Public bucket: anyone with the link can view a photo (like WhatsApp avatars).
-- Only images, max 2 MB. Each user may only write inside their own folder.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Viewing works through the public link; this only lets people list their own files.
drop policy if exists "avatars: list own" on storage.objects;
create policy "avatars: list own"
  on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "avatars: upload own" on storage.objects;
create policy "avatars: upload own"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "avatars: replace own" on storage.objects;
create policy "avatars: replace own"
  on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "avatars: delete own" on storage.objects;
create policy "avatars: delete own"
  on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
