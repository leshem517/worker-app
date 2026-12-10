-- Round 2: "My info" - saved addresses (home, work, doctor, embassy ...).
-- Private: only the owner can see or change them.

create table if not exists public.addresses (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind       text not null check (kind in ('home', 'work', 'doctor', 'embassy', 'other')),
  title      text check (title is null or char_length(title) <= 80),
  address    text check (address is null or char_length(address) <= 300),
  lat        double precision check (lat is null or lat between -90 and 90),
  lng        double precision check (lng is null or lng between -180 and 180),
  phone      text check (phone is null or char_length(phone) <= 30),
  notes      text check (notes is null or char_length(notes) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Needs an address or a location on the map.
  check (address is not null or (lat is not null and lng is not null))
);
create index if not exists addresses_user_idx on public.addresses (user_id, created_at);

alter table public.addresses enable row level security;
revoke all on public.addresses from anon, authenticated;
grant select, delete on public.addresses to authenticated;
grant insert (kind, title, address, lat, lng, phone, notes) on public.addresses to authenticated;
grant update (kind, title, address, lat, lng, phone, notes, updated_at) on public.addresses to authenticated;

drop policy if exists "addresses: own" on public.addresses;
create policy "addresses: own"
  on public.addresses for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- At most 50 addresses per person.
create or replace function public.addresses_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select count(*) from public.addresses where user_id = new.user_id) >= 50 then
    raise exception 'too many addresses';
  end if;
  return new;
end;
$$;
drop trigger if exists addresses_limit on public.addresses;
create trigger addresses_limit before insert on public.addresses
  for each row execute function public.addresses_limit();
