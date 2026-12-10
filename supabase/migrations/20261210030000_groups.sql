-- Task 8: groups and communities — invites, joining, search.

-- Who may invite people:
--   closed group  -> only its admins (and owner)
--   open community -> any member (it's open to everyone anyway)
create or replace function public.can_invite(p_conversation uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select not public.is_banned() and exists (
    select 1
    from public.conversations c
    join public.members m on m.conversation_id = c.id and m.user_id = (select auth.uid())
    where c.id = p_conversation
      and (
        (c.type = 'group' and m.role in ('owner', 'admin'))
        or c.type = 'community'
      )
  );
$$;

drop policy if exists "invites: admins create" on public.invites;
create policy "invites: admins create"
  on public.invites for insert to authenticated
  with check (created_by = (select auth.uid()) and public.can_invite(conversation_id));

-- The invite code to share for a group or community: reuses a code that is
-- still valid for at least a week, otherwise makes a new one (valid 30 days).
create or replace function public.invite_code(p_conversation uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_code text;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if not public.can_invite(p_conversation) then raise exception 'not allowed'; end if;

  select code into v_code
  from public.invites
  where conversation_id = p_conversation and expires_at > now() + interval '7 days'
  order by expires_at desc
  limit 1;
  if v_code is not null then return v_code; end if;

  insert into public.invites (conversation_id, created_by)
  values (p_conversation, auth.uid())
  returning code into v_code;
  return v_code;
end;
$$;

-- What someone sees before joining from an invite link: only the name and size.
create or replace function public.invite_preview(p_code text)
returns table (
  conversation_id uuid,
  type text,
  name text,
  description text,
  avatar_url text,
  member_count bigint,
  already_member boolean
)
language sql stable security definer set search_path = '' as $$
  select c.id, c.type, c.name, c.description, c.avatar_url,
         (select count(*) from public.members x where x.conversation_id = c.id),
         public.is_member(c.id)
  from public.invites i
  join public.conversations c on c.id = i.conversation_id
  where i.code = p_code and i.expires_at > now() and c.type <> 'direct'
    and (select auth.uid()) is not null;
$$;

-- Search open communities by words in the name/description, city and origin.
create or replace function public.search_communities(
  p_query text default null,
  p_city text default null,
  p_origin text default null
)
returns table (
  id uuid,
  name text,
  description text,
  avatar_url text,
  city text,
  origin_tag text,
  member_count bigint,
  is_member boolean
)
language sql stable security definer set search_path = '' as $$
  select c.id, c.name, c.description, c.avatar_url, c.city, c.origin_tag,
         (select count(*) from public.members x where x.conversation_id = c.id) as member_count,
         public.is_member(c.id)
  from public.conversations c
  where c.visibility = 'public'
    and (select auth.uid()) is not null
    and (nullif(trim(p_city), '') is null or c.city = p_city)
    and (nullif(trim(p_origin), '') is null or c.origin_tag = p_origin)
    and (
      nullif(trim(p_query), '') is null
      or c.name ilike '%' || replace(replace(replace(trim(p_query), '\', '\\'), '%', '\%'), '_', '\_') || '%'
      or c.description ilike '%' || replace(replace(replace(trim(p_query), '\', '\\'), '%', '\%'), '_', '\_') || '%'
    )
  order by member_count desc, c.created_at desc
  limit 50;
$$;

revoke all on function public.can_invite(uuid) from public, anon;
revoke all on function public.invite_code(uuid) from public, anon;
revoke all on function public.invite_preview(text) from public, anon;
revoke all on function public.search_communities(text, text, text) from public, anon;
grant execute on function public.can_invite(uuid) to authenticated;
grant execute on function public.invite_code(uuid) to authenticated;
grant execute on function public.invite_preview(text) to authenticated;
grant execute on function public.search_communities(text, text, text) to authenticated;
