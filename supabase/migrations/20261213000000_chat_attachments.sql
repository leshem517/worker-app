-- Chat attachments: a document (PDF, Word…), a location, or a contact card.
--   file      media_url = the file in the chat's folder, body = its name
--   location  body = {"lat":…, "lng":…, "address":"…"}
--   contact   body = {"name":"…", "tel":"…"}

alter table public.messages drop constraint if exists messages_kind_check;
alter table public.messages add constraint messages_kind_check
  check (kind in ('text', 'voice', 'image', 'file', 'location', 'contact'));

alter table public.messages drop constraint if exists messages_media_has_url;
alter table public.messages add constraint messages_media_has_url
  check (deleted_at is not null or kind in ('text', 'location', 'contact') or media_url is not null);

alter table public.messages drop constraint if exists messages_card_has_body;
alter table public.messages add constraint messages_card_has_body
  check (deleted_at is not null or kind not in ('location', 'contact', 'file')
         or (body is not null and char_length(body) <= 1000));

drop policy if exists "messages: members post" on public.messages;
create policy "messages: members post"
  on public.messages for insert to authenticated
  with check (
    sender_id = (select auth.uid())
    and public.can_post(conversation_id)
    and (
      kind = 'text'
      or (kind in ('location', 'contact') and media_url is null)
      or (kind = 'file' and public.media_conversation(media_url) = conversation_id)
      or (kind in ('image', 'voice') and body is null
          and public.media_conversation(media_url) = conversation_id)
    )
  );

-- Documents can now be sent in chats (up to 10 MB).
update storage.buckets
set allowed_mime_types = array[
  'image/jpeg', 'image/png', 'image/webp',
  'audio/webm', 'audio/ogg', 'audio/mp4', 'audio/mpeg', 'audio/aac', 'audio/wav',
  'application/pdf', 'text/plain',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
]
where id = 'chat-media';
