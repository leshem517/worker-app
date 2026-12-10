-- Task 10: reporting, blocking, and the staff screen.

-- Reports: you can only report things you can actually see, and not too many
-- (at most 20 a day, so the staff list can't be flooded).
drop policy if exists "reports: create" on public.reports;
create policy "reports: create"
  on public.reports for insert to authenticated
  with check (
    reporter_id = (select auth.uid())
    and (
      (target_type = 'message' and exists (select 1 from public.messages m where m.id = target_id))
      or (target_type = 'user' and target_id <> (select auth.uid()) and public.shares_conversation(target_id))
      or (target_type = 'conversation' and public.is_member(target_id))
    )
    and (
      select count(*) from public.reports r
      where r.reporter_id = (select auth.uid()) and r.created_at > now() - interval '1 day'
    ) < 20
  );

-- Blocking: in a personal chat, neither side can send once either has blocked
-- the other. (In groups, the blocker just stops seeing the other's messages.)
create or replace function public.can_post(p_conversation uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.is_member(p_conversation)
     and not public.is_banned()
     and (
       not (select admins_only_post from public.conversations where id = p_conversation)
       or public.is_conv_admin(p_conversation)
     )
     and not exists (
       select 1
       from public.conversations c
       join public.members other
         on other.conversation_id = c.id and other.user_id <> (select auth.uid())
       where c.id = p_conversation and c.type = 'direct'
         and public.blocked_between(other.user_id)
     );
$$;

-- The server writes the Hebrew translation of a report's reason for staff.
grant update (reason_he) on public.reports to service_role;
