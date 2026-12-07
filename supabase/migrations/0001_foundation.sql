-- Friends Countryside Hotel: booking schema, phase 1
-- Overlap protection is enforced by an exclusion constraint on reservation_units.
-- Holds: pending reservations occupy units until hold_expires_at (released by public.release_expired_holds()).

create extension if not exists btree_gist with schema extensions;

-- ---------- enums ----------
create type public.reservation_status as enum ('pending','confirmed','checked_in','checked_out','cancelled','rejected');
create type public.accommodation_category as enum ('hotel_room','furnished_apartment');
create type public.staff_role as enum ('admin','manager','front_desk');
create type public.block_reason as enum ('maintenance','owner_use','other');

-- ---------- helpers ----------
create or replace function public.set_updated_at() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;

create or replace function public.staff_rank(r public.staff_role) returns int
language sql immutable as $$
  select case r when 'admin' then 3 when 'manager' then 2 else 1 end
$$;

create or replace function public.is_staff(min_role public.staff_role default 'front_desk') returns boolean
language plpgsql stable security definer set search_path = public as $$
begin
  return exists (
    select 1 from public.staff_profiles s
    where s.id = auth.uid() and s.is_active
      and public.staff_rank(s.role) >= public.staff_rank(min_role)
  );
end $$;

-- ---------- core tables ----------
create table public.properties (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  address text,
  phone text,
  whatsapp_number text,
  email text,
  google_maps_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.booking_sources (
  code text primary key,
  label text not null,
  is_active boolean not null default true
);

create table public.amenities (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  label text not null
);

create table public.accommodation_types (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties(id) on delete cascade,
  slug text not null unique,
  name text not null,
  category public.accommodation_category not null,
  description text,
  bed_configuration text,
  max_adults int not null check (max_adults between 1 and 20),
  max_children int not null default 0 check (max_children between 0 and 20),
  base_rate_kes numeric(10,2) check (base_rate_kes is null or base_rate_kes >= 0),
  is_active boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.units (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties(id) on delete cascade,
  accommodation_type_id uuid not null references public.accommodation_types(id) on delete restrict,
  unit_code text not null,
  display_name text not null,
  status text not null default 'active' check (status in ('active','inactive')),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (property_id, unit_code)
);

create table public.unit_amenities (
  unit_id uuid not null references public.units(id) on delete cascade,
  amenity_id uuid not null references public.amenities(id) on delete cascade,
  primary key (unit_id, amenity_id)
);

create table public.guests (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  email text,
  phone text not null,
  phone_normalized text not null,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index guests_phone_normalized_key on public.guests (phone_normalized);
create index guests_email_idx on public.guests (lower(email));

create table public.rate_plans (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties(id) on delete cascade,
  name text not null,
  kind text not null check (kind in ('base','weekend','seasonal','promotional','long_stay')),
  priority int not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.rate_periods (
  id uuid primary key default gen_random_uuid(),
  rate_plan_id uuid not null references public.rate_plans(id) on delete cascade,
  accommodation_type_id uuid not null references public.accommodation_types(id) on delete cascade,
  starts_on date not null,
  ends_on date not null,
  days_of_week int[] check (days_of_week is null or days_of_week <@ array[0,1,2,3,4,5,6]),
  min_nights int check (min_nights is null or min_nights >= 1),
  nightly_rate_kes numeric(10,2) not null check (nightly_rate_kes >= 0),
  created_at timestamptz not null default now(),
  constraint rate_periods_dates_valid check (ends_on >= starts_on)
);
create index rate_periods_type_dates_idx on public.rate_periods (accommodation_type_id, starts_on, ends_on);

create table public.availability_blocks (
  id uuid primary key default gen_random_uuid(),
  unit_id uuid not null references public.units(id) on delete cascade,
  starts_on date not null,
  ends_on date not null,
  reason public.block_reason not null,
  note text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint availability_blocks_dates_valid check (ends_on > starts_on)
);
create index availability_blocks_unit_idx on public.availability_blocks (unit_id, starts_on, ends_on);

create table public.staff_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  role public.staff_role not null default 'front_desk',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.reservations (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique,
  property_id uuid not null references public.properties(id) on delete restrict,
  guest_id uuid not null references public.guests(id) on delete restrict,
  booking_source text not null references public.booking_sources(code),
  status public.reservation_status not null default 'pending',
  accommodation_type_id uuid not null references public.accommodation_types(id) on delete restrict,
  check_in date not null,
  check_out date not null,
  adults int not null check (adults between 1 and 20),
  children int not null default 0 check (children between 0 and 20),
  special_requests text,
  internal_notes text,
  estimated_total_kes numeric(12,2) not null check (estimated_total_kes >= 0),
  hold_expires_at timestamptz,
  confirmed_at timestamptz,
  cancelled_at timestamptz,
  checked_in_at timestamptz,
  checked_out_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint reservations_dates_valid check (check_out > check_in),
  constraint reservations_pending_has_hold check (status <> 'pending' or hold_expires_at is not null)
);
create index reservations_status_checkin_idx on public.reservations (status, check_in);
create index reservations_guest_idx on public.reservations (guest_id);
create index reservations_source_idx on public.reservations (booking_source);
create index reservations_pending_hold_idx on public.reservations (hold_expires_at) where status = 'pending';

create table public.reservation_units (
  id uuid primary key default gen_random_uuid(),
  reservation_id uuid not null references public.reservations(id) on delete cascade,
  unit_id uuid not null references public.units(id) on delete restrict,
  check_in date not null,
  check_out date not null,
  nights int not null check (nights >= 1),
  nightly_rate_kes numeric(10,2) not null check (nightly_rate_kes >= 0),
  total_kes numeric(12,2) not null check (total_kes >= 0),
  occupies boolean not null default true,
  created_at timestamptz not null default now(),
  constraint reservation_units_dates_valid check (check_out > check_in),
  constraint reservation_units_no_overlap exclude using gist (
    unit_id with =,
    daterange(check_in, check_out, '[)') with &&
  ) where (occupies)
);
create index reservation_units_reservation_idx on public.reservation_units (reservation_id);
create index reservation_units_unit_idx on public.reservation_units (unit_id);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  reservation_id uuid references public.reservations(id) on delete set null,
  channel text not null check (channel in ('email','whatsapp','system')),
  template text not null,
  recipient text not null,
  status text not null default 'queued' check (status in ('queued','sent','failed')),
  error text,
  created_at timestamptz not null default now(),
  sent_at timestamptz
);
create index notifications_reservation_idx on public.notifications (reservation_id);

create table public.audit_logs (
  id bigserial primary key,
  actor_id uuid,
  action text not null,
  table_name text not null,
  record_id text,
  before_data jsonb,
  after_data jsonb,
  created_at timestamptz not null default now()
);
create index audit_logs_table_record_idx on public.audit_logs (table_name, record_id);

-- ---------- triggers ----------
create trigger properties_updated before update on public.properties for each row execute function public.set_updated_at();
create trigger accommodation_types_updated before update on public.accommodation_types for each row execute function public.set_updated_at();
create trigger units_updated before update on public.units for each row execute function public.set_updated_at();
create trigger guests_updated before update on public.guests for each row execute function public.set_updated_at();
create trigger availability_blocks_updated before update on public.availability_blocks for each row execute function public.set_updated_at();
create trigger staff_profiles_updated before update on public.staff_profiles for each row execute function public.set_updated_at();
create trigger reservations_updated before update on public.reservations for each row execute function public.set_updated_at();

-- Keep reservation_units.occupies in step with the reservation status.
create or replace function public.sync_reservation_occupancy() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status is distinct from old.status then
    update public.reservation_units
       set occupies = new.status in ('pending','confirmed','checked_in')
     where reservation_id = new.id;
  end if;
  return new;
end $$;
create trigger reservations_sync_occupancy after update of status on public.reservations
  for each row execute function public.sync_reservation_occupancy();

-- Refuse any occupied stay that overlaps a maintenance or owner block.
create or replace function public.check_unit_block() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.occupies and exists (
    select 1 from public.availability_blocks b
    where b.unit_id = new.unit_id
      and daterange(b.starts_on, b.ends_on, '[)') && daterange(new.check_in, new.check_out, '[)')
  ) then
    raise exception 'Unit % is blocked for these dates', new.unit_id using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger reservation_units_block_check before insert or update on public.reservation_units
  for each row execute function public.check_unit_block();

create or replace function public.check_block_overlap() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if exists (
    select 1 from public.reservation_units r
    where r.unit_id = new.unit_id and r.occupies
      and daterange(r.check_in, r.check_out, '[)') && daterange(new.starts_on, new.ends_on, '[)')
  ) then
    raise exception 'A reservation already occupies this unit for part of these dates' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger availability_blocks_overlap_check before insert or update on public.availability_blocks
  for each row execute function public.check_block_overlap();

-- Generic audit trail for administrative changes.
create or replace function public.audit_row() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.audit_logs (actor_id, action, table_name, record_id, before_data, after_data)
  values (
    auth.uid(), tg_op, tg_table_name,
    coalesce(new.id::text, old.id::text),
    case when tg_op in ('UPDATE','DELETE') then to_jsonb(old) end,
    case when tg_op in ('INSERT','UPDATE') then to_jsonb(new) end
  );
  return coalesce(new, old);
end $$;
create trigger properties_audit after insert or update or delete on public.properties for each row execute function public.audit_row();
create trigger accommodation_types_audit after insert or update or delete on public.accommodation_types for each row execute function public.audit_row();
create trigger units_audit after insert or update or delete on public.units for each row execute function public.audit_row();
create trigger rate_periods_audit after insert or update or delete on public.rate_periods for each row execute function public.audit_row();
create trigger availability_blocks_audit after insert or update or delete on public.availability_blocks for each row execute function public.audit_row();
create trigger reservations_audit after insert or update or delete on public.reservations for each row execute function public.audit_row();
create trigger guests_audit after insert or update or delete on public.guests for each row execute function public.audit_row();
create trigger staff_profiles_audit after insert or update or delete on public.staff_profiles for each row execute function public.audit_row();

-- Release holds that passed their expiry. Called before every availability check and booking.
create or replace function public.release_expired_holds() returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  update public.reservations
     set status = 'cancelled', cancelled_at = now(),
         internal_notes = coalesce(internal_notes || E'\n', '') || 'Hold expired automatically.'
   where status = 'pending' and hold_expires_at < now();
  get diagnostics n = row_count;
  return n;
end $$;

-- ---------- row level security ----------
alter table public.properties enable row level security;
alter table public.booking_sources enable row level security;
alter table public.amenities enable row level security;
alter table public.accommodation_types enable row level security;
alter table public.units enable row level security;
alter table public.unit_amenities enable row level security;
alter table public.guests enable row level security;
alter table public.rate_plans enable row level security;
alter table public.rate_periods enable row level security;
alter table public.availability_blocks enable row level security;
alter table public.staff_profiles enable row level security;
alter table public.reservations enable row level security;
alter table public.reservation_units enable row level security;
alter table public.notifications enable row level security;
alter table public.audit_logs enable row level security;

-- Public (anon) can read the catalogue only. No public writes: bookings go through a server function.
create policy "public read properties" on public.properties for select to anon, authenticated using (true);
create policy "public read booking sources" on public.booking_sources for select to anon, authenticated using (is_active);
create policy "public read amenities" on public.amenities for select to anon, authenticated using (true);
create policy "public read active accommodation types" on public.accommodation_types for select to anon, authenticated using (is_active);

create policy "manager manages properties" on public.properties for all to authenticated
  using (public.is_staff('manager')) with check (public.is_staff('manager'));
create policy "manager manages booking sources" on public.booking_sources for all to authenticated
  using (public.is_staff('manager')) with check (public.is_staff('manager'));
create policy "manager manages amenities" on public.amenities for all to authenticated
  using (public.is_staff('manager')) with check (public.is_staff('manager'));
create policy "manager manages accommodation types" on public.accommodation_types for all to authenticated
  using (public.is_staff('manager')) with check (public.is_staff('manager'));

create policy "staff read units" on public.units for select to authenticated using (public.is_staff('front_desk'));
create policy "manager manages units" on public.units for all to authenticated
  using (public.is_staff('manager')) with check (public.is_staff('manager'));
create policy "staff read unit amenities" on public.unit_amenities for select to authenticated using (public.is_staff('front_desk'));
create policy "manager manages unit amenities" on public.unit_amenities for all to authenticated
  using (public.is_staff('manager')) with check (public.is_staff('manager'));

create policy "staff manage guests" on public.guests for all to authenticated
  using (public.is_staff('front_desk')) with check (public.is_staff('front_desk'));

create policy "staff read rate plans" on public.rate_plans for select to authenticated using (public.is_staff('front_desk'));
create policy "manager manages rate plans" on public.rate_plans for all to authenticated
  using (public.is_staff('manager')) with check (public.is_staff('manager'));
create policy "staff read rate periods" on public.rate_periods for select to authenticated using (public.is_staff('front_desk'));
create policy "manager manages rate periods" on public.rate_periods for all to authenticated
  using (public.is_staff('manager')) with check (public.is_staff('manager'));

create policy "staff manage availability blocks" on public.availability_blocks for all to authenticated
  using (public.is_staff('front_desk')) with check (public.is_staff('front_desk'));

create policy "staff read own profile or admin reads all" on public.staff_profiles for select to authenticated
  using (id = auth.uid() or public.is_staff('admin'));
create policy "admin manages staff profiles" on public.staff_profiles for all to authenticated
  using (public.is_staff('admin')) with check (public.is_staff('admin'));

create policy "staff manage reservations" on public.reservations for all to authenticated
  using (public.is_staff('front_desk')) with check (public.is_staff('front_desk'));
create policy "staff manage reservation units" on public.reservation_units for all to authenticated
  using (public.is_staff('front_desk')) with check (public.is_staff('front_desk'));

create policy "staff read notifications" on public.notifications for select to authenticated using (public.is_staff('front_desk'));
create policy "admin reads audit log" on public.audit_logs for select to authenticated using (public.is_staff('admin'));

-- ---------- seed: booking sources (every reservation must have one) ----------
insert into public.booking_sources (code, label) values
  ('website','Website'), ('whatsapp','WhatsApp'), ('phone','Phone'),
  ('walk_in','Walk-in'), ('airbnb','Airbnb'), ('booking_com','Booking.com');

-- ---------- seed: the property itself (public contact details already on the website) ----------
insert into public.properties (name, address, phone, whatsapp_number, email, google_maps_url)
values (
  'Friends Countryside Hotel',
  'Ng''iya, Siaya County, Kenya',
  '+254 708 036 877',
  '254708036877',
  'friendscountryside2025@gmail.com',
  null
);
