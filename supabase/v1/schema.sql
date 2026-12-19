-- FairLink schema. Run once in Supabase: SQL Editor -> New query -> paste -> Run.
-- Safe to re-run: every object is created only if missing, policies are replaced.
--
-- Tables
--   profiles          one row per signed-in user: which sides they use (business / producer / both)
--   businesses        public stall profile (photos, size, power, fitting room, days)
--   business_private  contact details of a business, visible only after an approved participation
--   fairs             public fair: address, date, wanted categories, stall count
--   fair_private      organizer contact + payment link, visible only after an approved participation
--   participations    business x fair: who initiated, approval, payment, the stall spec for THIS fair
--
-- Sample rows (is_sample = true, owner/organizer null) are read-only for everyone.

-- ---------------------------------------------------------------- enums
do $$ begin
  create type participation_status as enum ('pending', 'approved', 'declined', 'cancelled');
exception when duplicate_object then null; end $$;

do $$ begin
  create type payment_status as enum ('unpaid', 'paid');
exception when duplicate_object then null; end $$;

do $$ begin
  create type initiator as enum ('business', 'producer');
exception when duplicate_object then null; end $$;

-- ---------------------------------------------------------------- tables
create table if not exists public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  is_business boolean not null default true,
  is_producer boolean not null default false,
  created_at  timestamptz not null default now()
);

create table if not exists public.businesses (
  id               bigint generated always as identity primary key,
  owner_id         uuid references auth.users (id) on delete cascade default auth.uid(),
  name             text not null check (length(trim(name)) > 0),
  category         text not null check (category in (
                     'תכשיטים', 'אוכל וקינוחים', 'אמנות וקרמיקה', 'אופנה וינטג''',
                     'נרות וטיפוח', 'עור ואקססוריז', 'צמחים ובית', 'ספרים ותקליטים', 'מוצרי מזווה')),
  region           text not null,
  city             text not null default '',
  description      text not null default '',
  price_range      text not null default 'mid' check (price_range in ('low', 'mid', 'high')),
  needs_power      boolean not null default false,
  has_fitting_room boolean not null default false,
  stall_width_m    numeric(4, 1) not null default 2 check (stall_width_m > 0),
  stall_depth_m    numeric(4, 1) not null default 1 check (stall_depth_m > 0),
  table_notes      text not null default '',
  instagram        text not null default '',
  available_days   text[] not null default '{}' check (available_days <@ array['fri', 'sat', 'weekday']),
  photos           text[] not null default '{}' check (cardinality(photos) <= 5),
  is_sample        boolean not null default false,
  created_at       timestamptz not null default now()
);
create index if not exists businesses_owner_idx on public.businesses (owner_id);

create table if not exists public.business_private (
  business_id bigint primary key references public.businesses (id) on delete cascade,
  whatsapp    text not null default '',
  email       text not null default ''
);

create table if not exists public.fairs (
  id           bigint generated always as identity primary key,
  organizer_id uuid references auth.users (id) on delete cascade default auth.uid(),
  title        text not null check (length(trim(title)) > 0),
  region       text not null,
  city         text not null default '',
  address      text not null default '',          -- street and district, no house number needed
  starts_at    timestamptz not null,
  ends_at      timestamptz,
  categories   text[] not null default '{}',
  stall_count  int check (stall_count is null or stall_count > 0),
  stall_price  int check (stall_price is null or stall_price >= 0),  -- shekels per stall
  description  text not null default '',
  cover_photo  text not null default '',
  is_sample    boolean not null default false,
  created_at   timestamptz not null default now()
);
create index if not exists fairs_organizer_idx on public.fairs (organizer_id);
create index if not exists fairs_starts_idx on public.fairs (starts_at);

create table if not exists public.fair_private (
  fair_id       bigint primary key references public.fairs (id) on delete cascade,
  contact_phone text not null default '',
  payment_link  text not null default ''
);

create table if not exists public.participations (
  id             bigint generated always as identity primary key,
  fair_id        bigint not null references public.fairs (id) on delete cascade,
  business_id    bigint not null references public.businesses (id) on delete cascade,
  initiated_by   initiator not null,
  status         participation_status not null default 'pending',
  payment        payment_status not null default 'unpaid',
  stall_width_m  numeric(4, 1),   -- the stall for THIS fair; null = the business default
  stall_depth_m  numeric(4, 1),
  needs_power    boolean,
  note           text not null default '',
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (fair_id, business_id)
);
create index if not exists participations_business_idx on public.participations (business_id);

-- ---------------------------------------------------------------- helpers (security definer: no RLS recursion)
create or replace function public.owns_business(b bigint) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from businesses where id = b and owner_id = auth.uid());
$$;

create or replace function public.organizes_fair(f bigint) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from fairs where id = f and organizer_id = auth.uid());
$$;

-- true when the caller is on the other side of an APPROVED participation with this business / fair
create or replace function public.approved_with_business(b bigint) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from participations p join fairs f on f.id = p.fair_id
    where p.business_id = b and p.status = 'approved' and f.organizer_id = auth.uid());
$$;

create or replace function public.approved_in_fair(f bigint) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from participations p join businesses b on b.id = p.business_id
    where p.fair_id = f and p.status = 'approved' and b.owner_id = auth.uid());
$$;

-- Public counts per fair (participations themselves are private to the two sides)
create or replace function public.fair_counts()
returns table (fair_id bigint, approved int, pending int)
language sql stable security definer set search_path = public as $$
  select fair_id,
         count(*) filter (where status = 'approved')::int,
         count(*) filter (where status = 'pending')::int
  from participations group by fair_id;
$$;

create or replace function public.touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

drop trigger if exists participations_touch on public.participations;
create trigger participations_touch before update on public.participations
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------- row level security
alter table public.profiles         enable row level security;
alter table public.businesses       enable row level security;
alter table public.business_private enable row level security;
alter table public.fairs            enable row level security;
alter table public.fair_private     enable row level security;
alter table public.participations   enable row level security;

-- profiles: each user reads and writes their own row
drop policy if exists "own profile" on public.profiles;
create policy "own profile" on public.profiles for all
  using (id = auth.uid()) with check (id = auth.uid());

-- businesses: everyone reads, owner writes
drop policy if exists "read businesses" on public.businesses;
create policy "read businesses" on public.businesses for select using (true);
drop policy if exists "owner inserts business" on public.businesses;
create policy "owner inserts business" on public.businesses for insert
  with check (owner_id = auth.uid() and not is_sample);
drop policy if exists "owner updates business" on public.businesses;
create policy "owner updates business" on public.businesses for update
  using (owner_id = auth.uid()) with check (owner_id = auth.uid() and not is_sample);
drop policy if exists "owner deletes business" on public.businesses;
create policy "owner deletes business" on public.businesses for delete using (owner_id = auth.uid());

-- business contact: owner, or an organizer who approved this business
drop policy if exists "read business contact" on public.business_private;
create policy "read business contact" on public.business_private for select
  using (owns_business(business_id) or approved_with_business(business_id));
drop policy if exists "owner writes business contact" on public.business_private;
create policy "owner writes business contact" on public.business_private for all
  using (owns_business(business_id)) with check (owns_business(business_id));

-- fairs: everyone reads, organizer writes
drop policy if exists "read fairs" on public.fairs;
create policy "read fairs" on public.fairs for select using (true);
drop policy if exists "organizer inserts fair" on public.fairs;
create policy "organizer inserts fair" on public.fairs for insert
  with check (organizer_id = auth.uid() and not is_sample);
drop policy if exists "organizer updates fair" on public.fairs;
create policy "organizer updates fair" on public.fairs for update
  using (organizer_id = auth.uid()) with check (organizer_id = auth.uid() and not is_sample);
drop policy if exists "organizer deletes fair" on public.fairs;
create policy "organizer deletes fair" on public.fairs for delete using (organizer_id = auth.uid());

-- fair contact + payment link: organizer, or a business approved in this fair
drop policy if exists "read fair contact" on public.fair_private;
create policy "read fair contact" on public.fair_private for select
  using (organizes_fair(fair_id) or approved_in_fair(fair_id));
drop policy if exists "organizer writes fair contact" on public.fair_private;
create policy "organizer writes fair contact" on public.fair_private for all
  using (organizes_fair(fair_id)) with check (organizes_fair(fair_id));

-- participations: only the two sides see and change them.
-- A business applies (initiated_by = business) to any fair; an organizer invites (initiated_by = producer) any business.
drop policy if exists "read own participations" on public.participations;
create policy "read own participations" on public.participations for select
  using (owns_business(business_id) or organizes_fair(fair_id));
drop policy if exists "create participation" on public.participations;
create policy "create participation" on public.participations for insert
  with check (
    status = 'pending' and payment = 'unpaid' and (
      (initiated_by = 'business' and owns_business(business_id)) or
      (initiated_by = 'producer' and organizes_fair(fair_id))));
drop policy if exists "update participation" on public.participations;
create policy "update participation" on public.participations for update
  using (owns_business(business_id) or organizes_fair(fair_id))
  with check (owns_business(business_id) or organizes_fair(fair_id));
drop policy if exists "delete participation" on public.participations;
create policy "delete participation" on public.participations for delete
  using (owns_business(business_id) or organizes_fair(fair_id));

-- ---------------------------------------------------------------- storage: stall photos
-- Public bucket (anyone can view photos); a user uploads and deletes only inside their own folder: <user id>/<file>.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('stall-photos', 'stall-photos', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = true, file_size_limit = 5242880,
  allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

drop policy if exists "upload own photos" on storage.objects;
create policy "upload own photos" on storage.objects for insert to authenticated
  with check (bucket_id = 'stall-photos' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "delete own photos" on storage.objects;
create policy "delete own photos" on storage.objects for delete to authenticated
  using (bucket_id = 'stall-photos' and (storage.foldername(name))[1] = auth.uid()::text);
