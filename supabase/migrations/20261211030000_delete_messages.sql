-- Deleting messages.
--   * "Delete for me": anyone hides any message from their own view, quietly.
--   * "Delete for everyone": the sender (their own messages), a group admin, or
--     staff. Everyone then sees "This message was deleted by ...".
--   * The removed content is kept in a staff-only archive (for reports).

alter table public.messages add column if not exists deleted_by uuid references auth.users (id) on delete set null;
alter table public.messages add column if not exists deleted_role text
  check (deleted_role is null or deleted_role in ('sender', 'admin', 'staff'));

-- A deleted message keeps its row (to show who deleted it) but has no content.
alter table public.messages drop constraint if exists messages_text_has_body;
alter table public.messages add constraint messages_text_has_body
  check (deleted_at is not null or kind <> 'text' or (body is not null and char_length(trim(body)) > 0));
alter table public.messages drop constraint if exists messages_media_has_url;
alter table public.messages add constraint messages_media_has_url
  check (deleted_at is not null or kind = 'text' or media_url is not null);

-- What was in a deleted message. Staff only.
create table if not exists public.message_archive (
  message_id uuid primary key references public.messages (id) on delete cascade,
  body       text,
  media_url  text,
  archived_at timestamptz not null default now()
);
alter table public.message_archive enable row level security;
revoke all on public.message_archive from anon, authenticated;
grant select on public.message_archive to authenticated;
drop policy if exists "message_archive: staff" on public.message_archive;
create policy "message_archive: staff"
  on public.message_archive for select to authenticated
  using (public.is_staff());

-- Messages each person hid for themselves.
create table if not exists public.hidden_messages (
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  message_id uuid not null references public.messages (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, message_id)
);
alter table public.hidden_messages enable row level security;
revoke all on public.hidden_messages from anon, authenticated;
grant select on public.hidden_messages to authenticated;
drop policy if exists "hidden_messages: own" on public.hidden_messages;
create policy "hidden_messages: own"
  on public.hidden_messages for select to authenticated
  using (user_id = (select auth.uid()));

-- Messages already removed by staff before this change: archive and empty them.
insert into public.message_archive (message_id, body, media_url)
select id, body, media_url from public.messages
where deleted_at is not null and (body is not null or media_url is not null)
on conflict do nothing;
update public.messages
set body = null, media_url = null, source_lang = null, deleted_role = coalesce(deleted_role, 'staff')
where deleted_at is not null;

-- Members now see deleted messages (as "deleted by ..."), minus ones they hid.
drop policy if exists "messages: members read, minus blocked" on public.messages;
create policy "messages: members read, minus blocked"
  on public.messages for select to authenticated
  using (
    (
      public.is_member(conversation_id)
      and not exists (
        select 1 from public.blocks b
        where b.user_id = (select auth.uid()) and b.blocked_user_id = messages.sender_id
      )
      and not exists (
        select 1 from public.hidden_messages h
        where h.user_id = (select auth.uid()) and h.message_id = messages.id
      )
    )
    or public.is_staff()
  );

-- Deleting goes only through delete_message() below.
drop policy if exists "messages: staff remove" on public.messages;
revoke update (deleted_at) on public.messages from authenticated;

create or replace function public.delete_message(p_message uuid, p_for_everyone boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_msg public.messages;
  v_role text;
begin
  select * into v_msg from public.messages where id = p_message;
  if v_msg.id is null then raise exception 'not found'; end if;

  if not p_for_everyone then
    if not public.is_member(v_msg.conversation_id) then raise exception 'not found'; end if;
    insert into public.hidden_messages (user_id, message_id)
    values ((select auth.uid()), p_message)
    on conflict do nothing;
    return;
  end if;

  if v_msg.deleted_at is not null then return; end if;
  if public.is_staff() then
    v_role := 'staff';
  elsif v_msg.sender_id = (select auth.uid()) and public.is_member(v_msg.conversation_id) then
    v_role := 'sender';
  elsif public.is_conv_admin(v_msg.conversation_id)
        and (select type from public.conversations where id = v_msg.conversation_id) <> 'direct' then
    v_role := 'admin';
  else
    raise exception 'not allowed';
  end if;

  insert into public.message_archive (message_id, body, media_url)
  values (p_message, v_msg.body, v_msg.media_url)
  on conflict do nothing;
  delete from public.translations where message_id = p_message;
  update public.messages
  set body = null, media_url = null, source_lang = null,
      deleted_at = now(), deleted_by = (select auth.uid()), deleted_role = v_role
  where id = p_message;
  update public.conversations set pinned_message_id = null
  where id = v_msg.conversation_id and pinned_message_id = p_message;
end;
$$;
revoke all on function public.delete_message(uuid, boolean) from public, anon;
grant execute on function public.delete_message(uuid, boolean) to authenticated;
