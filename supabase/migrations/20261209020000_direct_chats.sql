-- Round 1, task 5: personal contact links and the chat list.
-- Run once in Supabase > SQL Editor, after 20261209010000_chat_schema.sql.
--
-- Phone numbers are private, so people can't find each other by number.
-- Instead every user has a personal link ("Share my link"). Opening someone's
-- link starts a one-to-one chat with them. Sharing the link is the consent.

create table if not exists public.contact_links (
  code       text primary key default substr(replace(gen_random_uuid()::text, '-', ''), 1, 12),
  user_id    uuid not null unique references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.contact_links enable row level security;
revoke all on public.contact_links from anon, authenticated;
-- No direct table access: only through the two functions below.

-- Internal: find or create the one-to-one chat between two users.
create or replace function public.ensure_direct(p_a uuid, p_b uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  select c.id into v_id
  from public.conversations c
  join public.members a on a.conversation_id = c.id and a.user_id = p_a
  join public.members b on b.conversation_id = c.id and b.user_id = p_b
  where c.type = 'direct'
  limit 1;
  if v_id is not null then return v_id; end if;

  insert into public.conversations (type, visibility, created_by)
  values ('direct', 'private', p_a)
  returning id into v_id;
  insert into public.members (conversation_id, user_id) values (v_id, p_a), (v_id, p_b);
  return v_id;
end;
$$;
revoke all on function public.ensure_direct(uuid, uuid) from public, anon, authenticated;

-- Same rules as before, now sharing the code above.
create or replace function public.get_or_create_direct(p_other uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if p_other is null or p_other = auth.uid() then raise exception 'bad user'; end if;
  if public.is_banned() then raise exception 'banned'; end if;
  if not public.shares_conversation(p_other) then raise exception 'not allowed'; end if;
  if public.blocked_between(p_other) then raise exception 'blocked'; end if;
  return public.ensure_direct(auth.uid(), p_other);
end;
$$;

-- My personal link code (created the first time it's asked for).
create or replace function public.my_contact_code()
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_code text;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select code into v_code from public.contact_links where user_id = auth.uid();
  if v_code is null then
    insert into public.contact_links (user_id) values (auth.uid()) returning code into v_code;
  end if;
  return v_code;
end;
$$;

-- Open someone's personal link: start (or reopen) a chat with them.
create or replace function public.start_direct_with_link(p_code text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_other uuid;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if public.is_banned() then raise exception 'banned'; end if;
  select user_id into v_other from public.contact_links where code = p_code;
  if v_other is null then raise exception 'link not found'; end if;
  if v_other = auth.uid() then raise exception 'own link'; end if;
  if public.blocked_between(v_other) then raise exception 'blocked'; end if;
  return public.ensure_direct(auth.uid(), v_other);
end;
$$;

-- The chat list: every conversation I'm in, newest first, with the last
-- message I'm allowed to see and, for one-to-one chats, the other person.
-- Runs with the caller's permissions, so all the RLS rules still apply.
create or replace function public.my_conversations()
returns table (
  id uuid,
  type text,
  name text,
  avatar_url text,
  last_message_at timestamptz,
  last_body text,
  last_kind text,
  last_sender uuid,
  unread boolean,
  other_user uuid,
  other_name text,
  other_avatar text
)
language sql stable security invoker set search_path = '' as $$
  select
    c.id, c.type, c.name, c.avatar_url, c.last_message_at,
    lm.body, lm.kind, lm.sender_id,
    coalesce(
      lm.created_at > coalesce(me.last_read_at, '-infinity'::timestamptz)
      and lm.sender_id is distinct from me.user_id,
      false
    ),
    o.user_id, p.display_name, p.avatar_url
  from public.members me
  join public.conversations c on c.id = me.conversation_id
  left join lateral (
    select m.body, m.kind, m.sender_id, m.created_at
    from public.messages m
    where m.conversation_id = c.id
    order by m.created_at desc
    limit 1
  ) lm on true
  left join lateral (
    select x.user_id
    from public.members x
    where x.conversation_id = c.id and x.user_id <> me.user_id
    limit 1
  ) o on c.type = 'direct'
  left join public.profiles p on p.id = o.user_id
  where me.user_id = (select auth.uid())
  order by c.last_message_at desc;
$$;

do $$
declare f text;
begin
  foreach f in array array[
    'get_or_create_direct(uuid)', 'my_contact_code()',
    'start_direct_with_link(text)', 'my_conversations()'
  ] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
