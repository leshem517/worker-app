-- Round 1, task 4: chat database and permissions (RLS).
-- Run once in Supabase > SQL Editor, after 20261209000000_profiles.sql.
--
-- Rules from the brief (section 5):
--   * A user sees only conversations they belong to, plus public communities (for search).
--   * No user can see another user's phone number (it is never copied out of auth.users).
--   * Only conversation admins change settings and members.
--   * Messages from someone you blocked are hidden from you.
--
-- Design notes:
--   * Creating chats, joining, inviting and changing roles go through functions
--     (create_conversation, get_or_create_direct, join_public, join_by_invite,
--     add_member, set_member_role) so every check happens in one place on the server.
--   * Clients get only the columns they need (column-level grants), so nobody can,
--     for example, make themselves an admin by editing their own membership row.
--   * Staff (the moderation team, task 10) are listed in public.staff, which is
--     managed only from this SQL editor.

-- ================================================================ tables

create table if not exists public.conversations (
  id                uuid primary key default gen_random_uuid(),
  type              text not null check (type in ('direct', 'group', 'community')),
  name              text check (name is null or char_length(trim(name)) between 1 and 80),
  description       text check (description is null or char_length(description) <= 500),
  avatar_url        text check (avatar_url is null or char_length(avatar_url) <= 500),
  city              text check (city is null or char_length(city) <= 60),
  origin_tag        text check (origin_tag is null or origin_tag ~ '^[A-Z]{2}$'),
  visibility        text not null default 'private' check (visibility in ('private', 'public')),
  admins_only_post  boolean not null default false,
  pinned_message_id uuid,
  created_by        uuid references auth.users (id) on delete set null,
  created_at        timestamptz not null default now(),
  last_message_at   timestamptz not null default now(),
  -- Communities are open, groups and direct chats are closed.
  constraint conversations_visibility_matches_type
    check ((type = 'community') = (visibility = 'public')),
  constraint conversations_named_unless_direct
    check (type = 'direct' or name is not null)
);

create table if not exists public.members (
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  user_id         uuid not null references auth.users (id) on delete cascade,
  role            text not null default 'member' check (role in ('owner', 'admin', 'member')),
  muted           boolean not null default false,
  joined_at       timestamptz not null default now(),
  last_read_at    timestamptz,
  primary key (conversation_id, user_id)
);
create index if not exists members_user_idx on public.members (user_id);

create table if not exists public.invites (
  code            text primary key default substr(replace(gen_random_uuid()::text, '-', ''), 1, 12),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  created_by      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  expires_at      timestamptz not null default now() + interval '30 days',
  created_at      timestamptz not null default now()
);
create index if not exists invites_conversation_idx on public.invites (conversation_id);

create table if not exists public.messages (
  id              uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  sender_id       uuid references auth.users (id) on delete set null default auth.uid(),
  kind            text not null default 'text' check (kind in ('text', 'voice', 'image')),
  body            text check (body is null or char_length(body) <= 4000),
  source_lang     text check (source_lang is null or char_length(source_lang) <= 10),
  media_url       text check (media_url is null or char_length(media_url) <= 500),
  created_at      timestamptz not null default now(),
  deleted_at      timestamptz,  -- set by staff when content is removed
  constraint messages_text_has_body check (kind <> 'text' or (body is not null and char_length(trim(body)) > 0)),
  constraint messages_media_has_url check (kind = 'text' or media_url is not null)
);
create index if not exists messages_conversation_idx on public.messages (conversation_id, created_at desc);

do $$ begin
  alter table public.conversations
    add constraint conversations_pinned_message_fk
    foreign key (pinned_message_id) references public.messages (id) on delete set null;
exception when duplicate_object then null; end $$;

-- Translation cache: each message is translated into each language only once.
create table if not exists public.translations (
  message_id uuid not null references public.messages (id) on delete cascade,
  lang       text not null check (lang in ('en', 'he', 'hi', 'th', 'si')),
  text       text not null,
  created_at timestamptz not null default now(),
  primary key (message_id, lang)
);

create table if not exists public.reports (
  id          uuid primary key default gen_random_uuid(),
  reporter_id uuid references auth.users (id) on delete set null default auth.uid(),
  target_type text not null check (target_type in ('message', 'user', 'conversation')),
  target_id   uuid not null,
  reason      text check (reason is null or char_length(reason) <= 1000),
  reason_he   text,  -- the reason translated to Hebrew for the staff member
  status      text not null default 'open' check (status in ('open', 'resolved', 'dismissed')),
  resolved_by uuid references auth.users (id) on delete set null,
  resolved_at timestamptz,
  created_at  timestamptz not null default now()
);
create index if not exists reports_open_idx on public.reports (created_at) where status = 'open';

create table if not exists public.blocks (
  user_id         uuid not null default auth.uid() references auth.users (id) on delete cascade,
  blocked_user_id uuid not null references auth.users (id) on delete cascade,
  created_at      timestamptz not null default now(),
  primary key (user_id, blocked_user_id),
  constraint blocks_not_self check (user_id <> blocked_user_id)
);

-- Moderation team (task 10). Add someone with:
--   insert into public.staff (user_id) values ('<their user id from Authentication > Users>');
create table if not exists public.staff (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

-- Users blocked by staff. A banned user can still sign in but cannot post or create chats.
create table if not exists public.bans (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  reason     text,
  banned_by  uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.conversations enable row level security;
alter table public.members       enable row level security;
alter table public.invites       enable row level security;
alter table public.messages      enable row level security;
alter table public.translations  enable row level security;
alter table public.reports       enable row level security;
alter table public.blocks        enable row level security;
alter table public.staff         enable row level security;
alter table public.bans          enable row level security;

-- ================================================================ helper functions
-- "security definer" lets these look at membership without tripping over the
-- table's own rules (which would otherwise loop). They only ever answer
-- questions about the signed-in user.

create or replace function public.is_member(p_conversation uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.members
    where conversation_id = p_conversation and user_id = (select auth.uid())
  );
$$;

create or replace function public.my_role(p_conversation uuid)
returns text language sql stable security definer set search_path = '' as $$
  select role from public.members
  where conversation_id = p_conversation and user_id = (select auth.uid());
$$;

create or replace function public.is_conv_admin(p_conversation uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(public.my_role(p_conversation) in ('owner', 'admin'), false);
$$;

create or replace function public.is_staff()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.staff where user_id = (select auth.uid()));
$$;

create or replace function public.is_banned()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.bans where user_id = (select auth.uid()));
$$;

-- Do I share at least one conversation with this person?
create or replace function public.shares_conversation(p_other uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.members mine
    join public.members theirs on theirs.conversation_id = mine.conversation_id
    where mine.user_id = (select auth.uid()) and theirs.user_id = p_other
  );
$$;

-- Either of us blocked the other?
create or replace function public.blocked_between(p_other uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.blocks
    where (user_id = (select auth.uid()) and blocked_user_id = p_other)
       or (user_id = p_other and blocked_user_id = (select auth.uid()))
  );
$$;

create or replace function public.can_post(p_conversation uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.is_member(p_conversation)
     and not public.is_banned()
     and (
       not (select admins_only_post from public.conversations where id = p_conversation)
       or public.is_conv_admin(p_conversation)
     );
$$;

-- ================================================================ actions (RPC)

-- New group (closed) or community (open). The creator becomes the owner.
create or replace function public.create_conversation(
  p_type text,
  p_name text,
  p_description text default null,
  p_city text default null,
  p_origin_tag text default null
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := auth.uid();
  v_id uuid;
begin
  if v_me is null then raise exception 'not signed in'; end if;
  if public.is_banned() then raise exception 'banned'; end if;
  if p_type not in ('group', 'community') then raise exception 'bad type'; end if;

  insert into public.conversations (type, name, description, city, origin_tag, visibility, created_by)
  values (
    p_type, trim(p_name), nullif(trim(p_description), ''), p_city, p_origin_tag,
    case when p_type = 'community' then 'public' else 'private' end,
    v_me
  )
  returning id into v_id;

  insert into public.members (conversation_id, user_id, role) values (v_id, v_me, 'owner');
  return v_id;
end;
$$;

-- Open (or reuse) a one-to-one chat with someone you share a group or community with.
create or replace function public.get_or_create_direct(p_other uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := auth.uid();
  v_id uuid;
begin
  if v_me is null then raise exception 'not signed in'; end if;
  if p_other is null or p_other = v_me then raise exception 'bad user'; end if;
  if public.is_banned() then raise exception 'banned'; end if;
  if not public.shares_conversation(p_other) then raise exception 'not allowed'; end if;
  if public.blocked_between(p_other) then raise exception 'blocked'; end if;

  select c.id into v_id
  from public.conversations c
  join public.members a on a.conversation_id = c.id and a.user_id = v_me
  join public.members b on b.conversation_id = c.id and b.user_id = p_other
  where c.type = 'direct'
  limit 1;
  if v_id is not null then return v_id; end if;

  insert into public.conversations (type, visibility, created_by)
  values ('direct', 'private', v_me)
  returning id into v_id;
  insert into public.members (conversation_id, user_id) values (v_id, v_me), (v_id, p_other);
  return v_id;
end;
$$;

-- Join an open community found in search.
create or replace function public.join_public(p_conversation uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if public.is_banned() then raise exception 'banned'; end if;
  if not exists (
    select 1 from public.conversations where id = p_conversation and visibility = 'public'
  ) then raise exception 'not found'; end if;

  insert into public.members (conversation_id, user_id)
  values (p_conversation, auth.uid())
  on conflict do nothing;
end;
$$;

-- Join a group or community from an invite link / QR code. Returns the conversation id.
create or replace function public.join_by_invite(p_code text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if public.is_banned() then raise exception 'banned'; end if;

  select conversation_id into v_id
  from public.invites
  where code = p_code and expires_at > now();
  if v_id is null then raise exception 'invite not found or expired'; end if;

  insert into public.members (conversation_id, user_id)
  values (v_id, auth.uid())
  on conflict do nothing;
  return v_id;
end;
$$;

-- An admin adds someone they already share a chat with.
create or replace function public.add_member(p_conversation uuid, p_user uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_conv_admin(p_conversation) then raise exception 'not allowed'; end if;
  if (select type from public.conversations where id = p_conversation) = 'direct' then
    raise exception 'not allowed';
  end if;
  if not public.shares_conversation(p_user) then raise exception 'not allowed'; end if;
  if public.blocked_between(p_user) then raise exception 'blocked'; end if;

  insert into public.members (conversation_id, user_id)
  values (p_conversation, p_user)
  on conflict do nothing;
end;
$$;

-- Make someone an admin, or a regular member again. The owner can't be changed.
create or replace function public.set_member_role(p_conversation uuid, p_user uuid, p_role text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_role not in ('admin', 'member') then raise exception 'bad role'; end if;
  if not public.is_conv_admin(p_conversation) then raise exception 'not allowed'; end if;

  update public.members
  set role = p_role
  where conversation_id = p_conversation and user_id = p_user and role <> 'owner';
  if not found then raise exception 'not found'; end if;
end;
$$;

-- Keep the chat list sorted by the newest message.
create or replace function public.bump_last_message_at()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.conversations set last_message_at = new.created_at where id = new.conversation_id;
  return new;
end;
$$;

drop trigger if exists messages_bump_conversation on public.messages;
create trigger messages_bump_conversation
  after insert on public.messages
  for each row execute function public.bump_last_message_at();

-- Only signed-in users may call these. Anonymous visitors get nothing.
do $$
declare f text;
begin
  foreach f in array array[
    'is_member(uuid)', 'my_role(uuid)', 'is_conv_admin(uuid)', 'is_staff()', 'is_banned()',
    'shares_conversation(uuid)', 'blocked_between(uuid)', 'can_post(uuid)',
    'create_conversation(text, text, text, text, text)', 'get_or_create_direct(uuid)',
    'join_public(uuid)', 'join_by_invite(text)', 'add_member(uuid, uuid)',
    'set_member_role(uuid, uuid, text)'
  ] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
  execute 'revoke all on function public.bump_last_message_at() from public, anon, authenticated';
end $$;

-- ================================================================ table access
-- Nothing for anonymous visitors. Signed-in users get only what the app needs;
-- the policies below then decide which rows.

revoke all on public.conversations, public.members, public.invites, public.messages,
  public.translations, public.reports, public.blocks, public.staff, public.bans
  from anon, authenticated;

grant select on public.conversations to authenticated;
grant update (name, description, avatar_url, city, origin_tag, admins_only_post, pinned_message_id)
  on public.conversations to authenticated;

grant select, delete on public.members to authenticated;
grant update (muted, last_read_at) on public.members to authenticated;

grant select, delete on public.invites to authenticated;
grant insert (conversation_id, expires_at) on public.invites to authenticated;

grant select on public.messages to authenticated;
grant insert (conversation_id, kind, body, source_lang, media_url) on public.messages to authenticated;
grant update (deleted_at) on public.messages to authenticated;

grant select on public.translations to authenticated;

grant select on public.reports to authenticated;
grant insert (target_type, target_id, reason) on public.reports to authenticated;
grant update (status, reason_he, resolved_by, resolved_at) on public.reports to authenticated;

grant select, delete on public.blocks to authenticated;
grant insert (blocked_user_id) on public.blocks to authenticated;

grant select, delete on public.bans to authenticated;
grant insert (user_id, reason) on public.bans to authenticated;
-- public.staff: no access from the app at all.

-- ================================================================ policies

-- conversations
drop policy if exists "conversations: members and public" on public.conversations;
create policy "conversations: members and public"
  on public.conversations for select to authenticated
  using (visibility = 'public' or public.is_member(id) or public.is_staff());

drop policy if exists "conversations: admins edit" on public.conversations;
create policy "conversations: admins edit"
  on public.conversations for update to authenticated
  using (type <> 'direct' and public.is_conv_admin(id))
  with check (
    type <> 'direct' and public.is_conv_admin(id)
    and (pinned_message_id is null or exists (
      select 1 from public.messages m
      where m.id = pinned_message_id and m.conversation_id = conversations.id
    ))
  );

-- members
drop policy if exists "members: see fellow members" on public.members;
create policy "members: see fellow members"
  on public.members for select to authenticated
  using (public.is_member(conversation_id) or public.is_staff());

drop policy if exists "members: update own settings" on public.members;
create policy "members: update own settings"
  on public.members for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- Leave yourself; admins remove regular members; the owner removes anyone but themselves.
drop policy if exists "members: leave or remove" on public.members;
create policy "members: leave or remove"
  on public.members for delete to authenticated
  using (
    user_id = (select auth.uid())
    or (role = 'member' and public.is_conv_admin(conversation_id))
    or (role = 'admin' and public.my_role(conversation_id) = 'owner')
  );

-- invites
drop policy if exists "invites: admins see" on public.invites;
create policy "invites: admins see"
  on public.invites for select to authenticated
  using (public.is_conv_admin(conversation_id));

drop policy if exists "invites: admins create" on public.invites;
create policy "invites: admins create"
  on public.invites for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and public.is_conv_admin(conversation_id)
    and (select type from public.conversations where id = conversation_id) <> 'direct'
  );

drop policy if exists "invites: admins delete" on public.invites;
create policy "invites: admins delete"
  on public.invites for delete to authenticated
  using (public.is_conv_admin(conversation_id));

-- messages
drop policy if exists "messages: members read, minus blocked" on public.messages;
create policy "messages: members read, minus blocked"
  on public.messages for select to authenticated
  using (
    (
      public.is_member(conversation_id)
      and deleted_at is null
      and not exists (
        select 1 from public.blocks b
        where b.user_id = (select auth.uid()) and b.blocked_user_id = messages.sender_id
      )
    )
    or public.is_staff()
  );

drop policy if exists "messages: members post" on public.messages;
create policy "messages: members post"
  on public.messages for insert to authenticated
  with check (sender_id = (select auth.uid()) and public.can_post(conversation_id));

drop policy if exists "messages: staff remove" on public.messages;
create policy "messages: staff remove"
  on public.messages for update to authenticated
  using (public.is_staff())
  with check (public.is_staff());

-- translations: readable whenever the message itself is readable.
-- Written only by the server's translation service (task 6).
drop policy if exists "translations: follow message" on public.translations;
create policy "translations: follow message"
  on public.translations for select to authenticated
  using (exists (select 1 from public.messages m where m.id = message_id));

-- reports
drop policy if exists "reports: create" on public.reports;
create policy "reports: create"
  on public.reports for insert to authenticated
  with check (reporter_id = (select auth.uid()));

drop policy if exists "reports: own or staff" on public.reports;
create policy "reports: own or staff"
  on public.reports for select to authenticated
  using (reporter_id = (select auth.uid()) or public.is_staff());

drop policy if exists "reports: staff handle" on public.reports;
create policy "reports: staff handle"
  on public.reports for update to authenticated
  using (public.is_staff())
  with check (public.is_staff());

-- blocks: each user manages their own list.
drop policy if exists "blocks: own list" on public.blocks;
create policy "blocks: own list"
  on public.blocks for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "blocks: add" on public.blocks;
create policy "blocks: add"
  on public.blocks for insert to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists "blocks: remove" on public.blocks;
create policy "blocks: remove"
  on public.blocks for delete to authenticated
  using (user_id = (select auth.uid()));

-- bans: staff only.
drop policy if exists "bans: staff" on public.bans;
create policy "bans: staff"
  on public.bans for all to authenticated
  using (public.is_staff())
  with check (public.is_staff());

-- profiles: tighten task 3's rule. You see yourself, people you share a chat with, and staff see everyone.
drop policy if exists "profiles: signed-in users can read" on public.profiles;
drop policy if exists "profiles: self, chat partners, staff" on public.profiles;
create policy "profiles: self, chat partners, staff"
  on public.profiles for select to authenticated
  using (id = (select auth.uid()) or public.shares_conversation(id) or public.is_staff());

-- ================================================================ realtime
-- New messages are pushed live to chat screens (task 5). Realtime respects the rules above.
do $$ begin
  alter publication supabase_realtime add table public.messages;
exception when duplicate_object then null; end $$;
