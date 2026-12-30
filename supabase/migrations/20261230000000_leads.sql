-- Price comparison: people who asked a company to call them.
-- Only what the company needs for the call is saved, with the exact words the
-- person agreed to. The answers to the comparison questions are never saved.

create table if not exists public.leads (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  provider     text not null check (provider ~ '^[a-z0-9-]{2,30}$'),
  full_name    text not null check (char_length(btrim(full_name)) between 2 and 80),
  phone        text not null check (phone ~ '^\+[0-9]{8,15}$'),
  language     text not null check (language in ('en', 'he', 'hi', 'th', 'si')),
  best_time    text not null check (best_time in ('morning', 'noon', 'evening')),
  consent_text text not null check (char_length(consent_text) between 20 and 600),
  created_at   timestamptz not null default now(),
  sent_at      timestamptz,
  sent_by      uuid references auth.users (id) on delete set null
);
-- One open request per person and company.
create unique index if not exists leads_one_open_idx on public.leads (user_id, provider) where sent_at is null;
create index if not exists leads_created_idx on public.leads (created_at);

alter table public.leads enable row level security;
revoke all on public.leads from anon, authenticated;
grant select, delete on public.leads to authenticated;
grant insert (provider, full_name, phone, language, best_time, consent_text) on public.leads to authenticated;

drop policy if exists "leads: own and staff read" on public.leads;
create policy "leads: own and staff read"
  on public.leads for select to authenticated
  using (user_id = (select auth.uid()) or public.is_staff());

drop policy if exists "leads: ask for yourself" on public.leads;
create policy "leads: ask for yourself"
  on public.leads for insert to authenticated
  with check (user_id = (select auth.uid()) and not public.is_banned());

-- People can change their mind until the list goes to the company.
drop policy if exists "leads: cancel before sending" on public.leads;
create policy "leads: cancel before sending"
  on public.leads for delete to authenticated
  using (user_id = (select auth.uid()) and sent_at is null);

-- Staff mark exactly the requests that were in the file they downloaded.
create or replace function public.mark_leads_sent(p_leads uuid[])
returns integer language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  if not public.is_staff() then raise exception 'not allowed'; end if;
  update public.leads set sent_at = now(), sent_by = (select auth.uid())
  where id = any (p_leads) and sent_at is null;
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke all on function public.mark_leads_sent(uuid[]) from public, anon;
grant execute on function public.mark_leads_sent(uuid[]) to authenticated;

-- Erased 90 days after they were passed on (the daily clean-up calls this).
create or replace function public.purge_leads()
returns void language sql security definer set search_path = '' as $$
  delete from public.leads where sent_at < now() - interval '90 days';
$$;
revoke all on function public.purge_leads() from public, anon, authenticated;
grant execute on function public.purge_leads() to service_role;

-- Exchange rates a company publishes and staff type in (for companies whose
-- rate the server can't read by itself). Shown for two days, then hidden.
create table if not exists public.provider_rates (
  provider   text not null check (provider ~ '^[a-z0-9-]{2,30}$'),
  country    text not null check (country in ('IN', 'TH', 'LK', 'PH')),
  rate       numeric not null check (rate > 0 and rate < 100000),
  fee        numeric not null check (fee >= 0 and fee < 1000),
  updated_at timestamptz not null default now(),
  primary key (provider, country)
);
alter table public.provider_rates enable row level security;
revoke all on public.provider_rates from anon, authenticated;
grant select on public.provider_rates to authenticated;

drop policy if exists "provider_rates: signed in read" on public.provider_rates;
create policy "provider_rates: signed in read"
  on public.provider_rates for select to authenticated using (true);

create or replace function public.set_provider_rate(p_provider text, p_country text, p_rate numeric, p_fee numeric)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_staff() then raise exception 'not allowed'; end if;
  insert into public.provider_rates (provider, country, rate, fee)
  values (p_provider, p_country, p_rate, p_fee)
  on conflict (provider, country) do update
  set rate = excluded.rate, fee = excluded.fee, updated_at = now();
end;
$$;
revoke all on function public.set_provider_rate(text, text, numeric, numeric) from public, anon;
grant execute on function public.set_provider_rate(text, text, numeric, numeric) to authenticated;
