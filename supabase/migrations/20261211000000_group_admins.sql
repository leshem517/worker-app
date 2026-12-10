-- Task 9: group admin powers.
--   * Admins make members admins; only the owner turns an admin back into a member.
--   * Admins add people they already chat with (list from addable_contacts).
--   * Settings changes (pinned message, "only admins post") reach open chats live.

-- Make someone an admin, or a regular member again. The owner can't be changed,
-- and only the owner can take admin away from someone.
create or replace function public.set_member_role(p_conversation uuid, p_user uuid, p_role text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_current text;
begin
  if p_role not in ('admin', 'member') then raise exception 'bad role'; end if;
  if public.is_banned() or not public.is_conv_admin(p_conversation) then
    raise exception 'not allowed';
  end if;

  select role into v_current from public.members
  where conversation_id = p_conversation and user_id = p_user;
  if v_current is null or v_current = 'owner' then raise exception 'not found'; end if;
  if v_current = 'admin' and p_role = 'member' and public.my_role(p_conversation) <> 'owner' then
    raise exception 'not allowed';
  end if;

  update public.members set role = p_role
  where conversation_id = p_conversation and user_id = p_user;
end;
$$;

-- People an admin may add: those they already share a chat with, who aren't
-- in this group yet and aren't blocked either way.
create or replace function public.addable_contacts(p_conversation uuid)
returns table (id uuid, display_name text, avatar_url text)
language sql stable security definer set search_path = '' as $$
  select distinct p.id, p.display_name, p.avatar_url
  from public.members mine
  join public.members theirs
    on theirs.conversation_id = mine.conversation_id and theirs.user_id <> mine.user_id
  join public.profiles p on p.id = theirs.user_id
  where mine.user_id = (select auth.uid())
    and public.is_conv_admin(p_conversation)
    and not exists (
      select 1 from public.members already
      where already.conversation_id = p_conversation and already.user_id = theirs.user_id
    )
    and not public.blocked_between(theirs.user_id)
  order by p.display_name
  limit 200;
$$;

revoke all on function public.set_member_role(uuid, uuid, text) from public, anon;
grant execute on function public.set_member_role(uuid, uuid, text) to authenticated;
revoke all on function public.addable_contacts(uuid) from public, anon;
grant execute on function public.addable_contacts(uuid) to authenticated;

-- Live updates for chat settings (pinned message, "only admins post").
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'conversations'
  ) then
    alter publication supabase_realtime add table public.conversations;
  end if;
end;
$$;
