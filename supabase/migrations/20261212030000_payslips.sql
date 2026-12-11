-- Round 2: "My info" - pay slips, explained in the worker's language.
-- Private: only the owner can see them. The photos are kept in the private
-- "documents" storage area, in the person's own folder.

create table if not exists public.payslips (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  files         text[] not null check (cardinality(files) between 1 and 4),
  -- Filled in by the app after reading the slip.
  period        text check (period is null or period ~ '^\d{4}-\d{2}$'),
  net_pay       numeric(12, 2),
  analysis      jsonb,
  analysis_lang text,
  created_at    timestamptz not null default now()
);
create index if not exists payslips_user_idx on public.payslips (user_id, created_at desc);

alter table public.payslips enable row level security;
revoke all on public.payslips from anon, authenticated;
grant select, delete on public.payslips to authenticated;
grant insert (files) on public.payslips to authenticated;
-- Only the server (after reading the slip) writes the explanation.
grant select, update (period, net_pay, analysis, analysis_lang) on public.payslips to service_role;

drop policy if exists "payslips: own" on public.payslips;
create policy "payslips: own"
  on public.payslips for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and not exists (
      select 1 from unnest(files) f
      where split_part(f, '/', 1) <> (select auth.uid())::text
    )
  );

-- At most 200 pay slips per person.
create or replace function public.payslips_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select count(*) from public.payslips where user_id = new.user_id) >= 200 then
    raise exception 'too many pay slips';
  end if;
  return new;
end;
$$;
drop trigger if exists payslips_limit on public.payslips;
create trigger payslips_limit before insert on public.payslips
  for each row execute function public.payslips_limit();
