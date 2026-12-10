-- Task 7: photos and voice messages.
-- Files live in a PRIVATE bucket, in a folder named after the chat:
--   chat-media/<conversation id>/<random name>
-- Only members of that chat can see them; only people allowed to post there can upload.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'chat-media', 'chat-media', false, 10485760,  -- 10 MB
  array['image/jpeg', 'image/png', 'image/webp',
        'audio/webm', 'audio/ogg', 'audio/mp4', 'audio/mpeg', 'audio/aac', 'audio/wav']
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- The chat a file belongs to (its first folder), or null if the name is not valid.
create or replace function public.media_conversation(p_name text)
returns uuid language sql immutable set search_path = '' as $$
  select case
    when split_part(p_name, '/', 1) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    then split_part(p_name, '/', 1)::uuid
  end;
$$;

drop policy if exists "chat-media: members read" on storage.objects;
create policy "chat-media: members read"
  on storage.objects for select to authenticated
  using (bucket_id = 'chat-media' and public.is_member(public.media_conversation(name)));

drop policy if exists "chat-media: posters upload" on storage.objects;
create policy "chat-media: posters upload"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'chat-media' and public.can_post(public.media_conversation(name)));

-- Messages: a photo or voice message must point to a file in its own chat's
-- folder, and its text (the transcript of a recording) is written only by the
-- server, so nobody can fake what a recording says.
drop policy if exists "messages: members post" on public.messages;
create policy "messages: members post"
  on public.messages for insert to authenticated
  with check (
    sender_id = (select auth.uid())
    and public.can_post(conversation_id)
    and (
      kind = 'text'
      or (body is null and public.media_conversation(media_url) = conversation_id)
    )
  );
