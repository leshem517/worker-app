-- Fix: counting my reports inside the reports rule made the rule check itself
-- forever. Count them in a helper function instead.
create or replace function public.my_reports_today()
returns bigint language sql stable security definer set search_path = '' as $$
  select count(*) from public.reports
  where reporter_id = (select auth.uid()) and created_at > now() - interval '1 day';
$$;
revoke all on function public.my_reports_today() from public, anon;
grant execute on function public.my_reports_today() to authenticated;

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
    and public.my_reports_today() < 20
  );
