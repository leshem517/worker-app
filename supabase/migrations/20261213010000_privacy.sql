-- Privacy before the pilot:
--   1. Staff see only what was reported (until the report is closed).
--   2. Deleted messages are kept for staff for 90 days, then erased.
--   3. People can delete their account.
--   4. A record of who accepted the terms, and when.

-- ============================================================ 1. staff access
create index if not exists reports_open_target_idx
  on public.reports (target_id) where status = 'open';

-- Staff, and this message has an open report.
create or replace function public.staff_can_see_message(p_message uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.is_staff() and exists (
    select 1 from public.reports r
    where r.target_type = 'message' and r.target_id = p_message and r.status = 'open'
  );
$$;

-- Staff, and this chat (or a message in it) has an open report.
create or replace function public.staff_can_see_conversation(p_conversation uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.is_staff() and (
    exists (
      select 1 from public.reports r
      where r.target_type = 'conversation' and r.target_id = p_conversation and r.status = 'open'
    )
    or exists (
      select 1 from public.reports r
      join public.messages m on m.id = r.target_id
      where r.target_type = 'message' and r.status = 'open' and m.conversation_id = p_conversation
    )
  );
$$;

-- Staff, and this person is part of an open report or is banned.
create or replace function public.staff_can_see_person(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.is_staff() and (
    exists (select 1 from public.bans b where b.user_id = p_user)
    or exists (
      select 1 from public.reports r
      where r.status = 'open'
        and (r.reporter_id = p_user or (r.target_type = 'user' and r.target_id = p_user))
    )
    or exists (
      select 1 from public.reports r
      join public.messages m on m.id = r.target_id
      where r.target_type = 'message' and r.status = 'open'
        and p_user in (m.sender_id, m.deleted_by)
    )
  );
$$;

-- A file of a message that was deleted for everyone.
create index if not exists message_archive_media_idx on public.message_archive (media_url);
create or replace function public.media_removed(p_name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.message_archive a where a.media_url = p_name);
$$;

do $$
declare f text;
begin
  foreach f in array array[
    'staff_can_see_message(uuid)', 'staff_can_see_conversation(uuid)',
    'staff_can_see_person(uuid)', 'media_removed(text)'
  ] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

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
    or public.staff_can_see_message(id)
  );

drop policy if exists "message_archive: staff" on public.message_archive;
create policy "message_archive: staff"
  on public.message_archive for select to authenticated
  using (public.staff_can_see_message(message_id));

drop policy if exists "conversations: members and public" on public.conversations;
create policy "conversations: members and public"
  on public.conversations for select to authenticated
  using (visibility = 'public' or public.is_member(id) or public.staff_can_see_conversation(id));

drop policy if exists "members: see fellow members" on public.members;
create policy "members: see fellow members"
  on public.members for select to authenticated
  using (public.is_member(conversation_id));

drop policy if exists "profiles: self, chat partners, staff" on public.profiles;
create policy "profiles: self, chat partners, staff"
  on public.profiles for select to authenticated
  using (id = (select auth.uid()) or public.shares_conversation(id) or public.staff_can_see_person(id));

drop policy if exists "chat-media: members read" on storage.objects;
create policy "chat-media: members read"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'chat-media'
    and public.is_member(public.media_conversation(name))
    and not public.media_removed(name)
  );

-- Staff can remove only reported messages (and, like anyone, their own).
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
  if v_msg.sender_id = (select auth.uid()) and public.is_member(v_msg.conversation_id) then
    v_role := 'sender';
  elsif public.staff_can_see_message(p_message) then
    v_role := 'staff';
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

-- ================================================= 2. erase the archive (90 days)
-- The server runs these once a day. Content of a still-open report is kept.
create or replace function public.expired_archive()
returns table (message_id uuid, media_url text)
language sql stable security definer set search_path = '' as $$
  select a.message_id, a.media_url
  from public.message_archive a
  where a.archived_at < now() - interval '90 days'
    and not exists (
      select 1 from public.reports r
      where r.target_type = 'message' and r.target_id = a.message_id and r.status = 'open'
    )
  order by a.archived_at
  limit 500;
$$;

create or replace function public.erase_archive(p_messages uuid[])
returns void language sql security definer set search_path = '' as $$
  -- Translations the staff screen may have saved for a deleted message.
  delete from public.translations t using public.messages m
  where t.message_id = any (p_messages) and m.id = t.message_id and m.deleted_at is not null;
  delete from public.message_archive
  where message_id = any (p_messages) and archived_at < now() - interval '90 days';
$$;

-- ======================================================== 3. delete my account
-- Called by the server right before it deletes the sign-in itself. Hands each
-- group over to its longest-standing admin (or member), removes chats nobody
-- else is in, and returns those chats so the server can erase their files.
-- Everything else the person saved is deleted together with the sign-in.
create or replace function public.prepare_account_deletion(p_user uuid)
returns setof uuid language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.bans where user_id = p_user) then
    raise exception 'banned';
  end if;

  update public.members m set role = 'owner'
  from (
    select distinct on (o.conversation_id) o.conversation_id, o.user_id
    from public.members mine
    join public.members o
      on o.conversation_id = mine.conversation_id and o.user_id <> p_user
    where mine.user_id = p_user and mine.role = 'owner'
    order by o.conversation_id, (o.role = 'admin') desc, o.joined_at
  ) heir
  where m.conversation_id = heir.conversation_id and m.user_id = heir.user_id;
  update public.members set role = 'member' where user_id = p_user and role = 'owner';

  -- Group photos this person uploaded are kept in their own folder, which is erased.
  update public.conversations set avatar_url = null
  where avatar_url like '%/avatars/' || p_user::text || '/%';

  -- Files sent in chats stay with the chat, without an owner.
  begin
    update storage.objects set owner_id = null, owner = null
    where bucket_id = 'chat-media' and owner_id = p_user::text;
  exception when undefined_column then
    update storage.objects set owner_id = null
    where bucket_id = 'chat-media' and owner_id = p_user::text;
  end;

  return query
    delete from public.conversations c
    where exists (select 1 from public.members x where x.conversation_id = c.id and x.user_id = p_user)
      and not exists (select 1 from public.members x where x.conversation_id = c.id and x.user_id <> p_user)
    returning c.id;
end;
$$;

do $$
declare f text;
begin
  foreach f in array array[
    'expired_archive()', 'erase_archive(uuid[])', 'prepare_account_deletion(uuid)'
  ] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;

-- ========================================================= 4. accepting the terms
create table if not exists public.consents (
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  version     text not null check (char_length(version) between 1 and 20),
  language    text not null check (language in ('en', 'he', 'hi', 'th', 'si')),
  is_adult    boolean not null check (is_adult),
  accepted_at timestamptz not null default now(),
  primary key (user_id, version)
);
alter table public.consents enable row level security;
revoke all on public.consents from anon, authenticated;
grant select on public.consents to authenticated;
grant insert (version, language, is_adult) on public.consents to authenticated;
grant select on public.consents to service_role;

drop policy if exists "consents: own" on public.consents;
create policy "consents: own"
  on public.consents for select to authenticated
  using (user_id = (select auth.uid()));
drop policy if exists "consents: accept" on public.consents;
create policy "consents: accept"
  on public.consents for insert to authenticated
  with check (user_id = (select auth.uid()));
