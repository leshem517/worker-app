-- Round 2: "My info" - personal documents (passport, visa, work permit ...).
-- Strictly private: only the owner can see, add, change or delete their
-- documents and their photos. Not even staff.

create table if not exists public.documents (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind       text not null check (kind in ('passport', 'visa', 'work_permit', 'insurance', 'id_card', 'other')),
  title      text check (title is null or char_length(title) <= 80),
  number     text check (number is null or char_length(number) <= 40),
  expires_on date,
  notes      text check (notes is null or char_length(notes) <= 500),
  -- Photos in the private "documents" storage area: "<user id>/<file>.jpg".
  files      text[] not null default '{}' check (cardinality(files) <= 4),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists documents_user_idx on public.documents (user_id, expires_on);

alter table public.documents enable row level security;
revoke all on public.documents from anon, authenticated;
grant select, delete on public.documents to authenticated;
grant insert (kind, title, number, expires_on, notes, files) on public.documents to authenticated;
grant update (kind, title, number, expires_on, notes, files, updated_at) on public.documents to authenticated;

drop policy if exists "documents: own" on public.documents;
create policy "documents: own"
  on public.documents for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    -- Photos must be in the person's own folder.
    and not exists (
      select 1 from unnest(files) f
      where split_part(f, '/', 1) <> (select auth.uid())::text
    )
  );

-- Private storage for the photos.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('documents', 'documents', false, 10485760, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = false, file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "documents: owner reads" on storage.objects;
create policy "documents: owner reads"
  on storage.objects for select to authenticated
  using (bucket_id = 'documents' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "documents: owner uploads" on storage.objects;
create policy "documents: owner uploads"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'documents' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "documents: owner deletes" on storage.objects;
create policy "documents: owner deletes"
  on storage.objects for delete to authenticated
  using (bucket_id = 'documents' and (storage.foldername(name))[1] = (select auth.uid())::text);
