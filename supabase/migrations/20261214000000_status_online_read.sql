-- Status, "online now", and read / listened marks.
-- Safe to run more than once.

-- ================================================================ 1. status
-- A short line under the name. Ready-made ones are saved as "preset:work" and
-- shown to each reader in their own language.
alter table public.profiles add column if not exists status_text text;
alter table public.profiles drop constraint if exists profiles_status_text_check;
alter table public.profiles add constraint profiles_status_text_check
  check (status_text is null or char_length(trim(status_text)) between 1 and 60);

-- ============================================================ 2. online now
-- Nobody can read this table about others: they can only ask the function
-- below, which answers "online now" and never when someone was last here.
create table if not exists public.presence (
  user_id      uuid primary key references auth.users (id) on delete cascade,
  show_online  boolean not null default true,
  last_seen_at timestamptz
);
alter table public.presence enable row level security;
revoke all on public.presence from anon, authenticated;
grant select on public.presence to authenticated;
drop policy if exists "presence: own" on public.presence;
create policy "presence: own"
  on public.presence for select to authenticated
  using (user_id = (select auth.uid()));

-- "I'm here", and which of these people are online. Only people I share a
-- private chat or a group with: an open community is full of strangers.
create or replace function public.presence_ping(p_users uuid[] default '{}')
returns uuid[] language plpgsql volatile security definer set search_path = '' as $$
declare
  v_me uuid := auth.uid();
begin
  if v_me is null then raise exception 'not signed in'; end if;
  insert into public.presence as p (user_id, last_seen_at) values (v_me, now())
  on conflict (user_id) do update set last_seen_at = now() where p.show_online;

  return coalesce((
    select array_agg(p.user_id)
    from public.presence p
    where p.user_id = any (p_users[1:300])
      and p.user_id <> v_me
      and p.show_online
      and p.last_seen_at > now() - interval '100 seconds'
      and not public.blocked_between(p.user_id)
      and exists (
        select 1
        from public.members mine
        join public.members theirs on theirs.conversation_id = mine.conversation_id
        join public.conversations c on c.id = mine.conversation_id
        where mine.user_id = v_me and theirs.user_id = p.user_id and c.type <> 'community'
      )
  ), '{}');
end;
$$;

-- Turning it off also forgets when I was last here.
create or replace function public.set_show_online(p_show boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  insert into public.presence (user_id, show_online, last_seen_at)
  values (auth.uid(), p_show, case when p_show then now() end)
  on conflict (user_id) do update
    set show_online = excluded.show_online, last_seen_at = excluded.last_seen_at;
end;
$$;

-- ================================================================== 3. read
-- Uses the server's clock: a phone's clock can be wrong.
create or replace function public.mark_read(p_conversation uuid)
returns void language sql security definer set search_path = '' as $$
  update public.members set last_read_at = now()
  where conversation_id = p_conversation and user_id = (select auth.uid());
$$;

-- How far the others in my chat have read. Someone who blocked me doesn't see
-- my messages, so they are left out instead of counting as "read".
create or replace function public.read_state(p_conversation uuid)
returns table (user_id uuid, joined_at timestamptz, last_read_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select m.user_id, m.joined_at, m.last_read_at
  from public.members m
  where m.conversation_id = p_conversation
    and m.user_id <> (select auth.uid())
    and public.is_member(p_conversation)
    and not exists (
      select 1 from public.blocks b
      where b.user_id = m.user_id and b.blocked_user_id = (select auth.uid())
    );
$$;

-- ============================================================== 4. listened
create table if not exists public.voice_plays (
  message_id uuid not null references public.messages (id) on delete cascade,
  user_id    uuid not null references auth.users (id) on delete cascade,
  played_at  timestamptz not null default now(),
  primary key (message_id, user_id)
);
create index if not exists voice_plays_user_idx on public.voice_plays (user_id);
alter table public.voice_plays enable row level security;
revoke all on public.voice_plays from anon, authenticated;
grant select on public.voice_plays to authenticated;
-- Only the person who recorded it (and the listener) can see it.
drop policy if exists "voice_plays: recorder and listener" on public.voice_plays;
create policy "voice_plays: recorder and listener"
  on public.voice_plays for select to authenticated
  using (
    user_id = (select auth.uid())
    or exists (
      select 1 from public.messages m
      where m.id = message_id and m.sender_id = (select auth.uid())
    )
  );

create or replace function public.mark_played(p_message uuid)
returns void language sql security definer set search_path = '' as $$
  insert into public.voice_plays (message_id, user_id)
  select m.id, (select auth.uid())
  from public.messages m
  where m.id = p_message and m.kind = 'voice' and m.deleted_at is null
    and m.sender_id is distinct from (select auth.uid())
    and public.is_member(m.conversation_id)
  on conflict do nothing;
$$;

do $$
declare f text;
begin
  foreach f in array array[
    'presence_ping(uuid[])', 'set_show_online(boolean)', 'mark_read(uuid)',
    'read_state(uuid)', 'mark_played(uuid)'
  ] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
