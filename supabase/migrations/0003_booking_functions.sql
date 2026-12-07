-- 0003 booking functions: phone normalisation, nightly pricing, availability search,
-- and guest booking requests (24-hour hold). Service role only; Edge Functions call these.

create or replace function public.normalize_phone(p text) returns text
language sql immutable as $$
  select case
    when d like '0%' then '254' || substr(d, 2)
    when d ~ '^[17][0-9]{8}$' then '254' || d
    else d
  end
  from (select regexp_replace(coalesce(p, ''), '[^0-9]', '', 'g') as d) s
$$;

-- Rate for one night: highest-priority active rate period covering the date, else the type's base rate.
create or replace function public.nightly_rate(p_type_id uuid, p_date date) returns numeric
language sql stable set search_path = public as $$
  select coalesce(
    (select rp.nightly_rate_kes
       from public.rate_periods rp
       join public.rate_plans pl on pl.id = rp.rate_plan_id
      where rp.accommodation_type_id = p_type_id
        and pl.is_active
        and p_date between rp.starts_on and rp.ends_on
        and (rp.days_of_week is null or extract(dow from p_date)::int = any (rp.days_of_week))
      order by pl.priority desc, rp.created_at desc
      limit 1),
    (select at.base_rate_kes from public.accommodation_types at where at.id = p_type_id),
    0)
$$;

-- True when the unit has no occupying reservation and no maintenance/owner block for the stay.
create or replace function public.unit_is_free(p_unit uuid, p_in date, p_out date) returns boolean
language sql stable set search_path = public as $$
  select not exists (
      select 1 from public.reservation_units ru
       where ru.unit_id = p_unit and ru.occupies
         and daterange(ru.check_in, ru.check_out, '[)') && daterange(p_in, p_out, '[)'))
    and not exists (
      select 1 from public.availability_blocks b
       where b.unit_id = p_unit
         and daterange(b.starts_on, b.ends_on, '[)') && daterange(p_in, p_out, '[)'))
$$;

-- Lists active types in a category with live free-unit counts and the stay price.
-- Volatile on purpose: it first releases expired holds.
create or replace function public.search_availability(
  p_check_in date, p_check_out date, p_adults int, p_children int, p_category public.accommodation_category)
returns table (
  accommodation_type_id uuid, slug text, type_name text, description text, bed_configuration text,
  max_adults int, max_children int, fits_guests boolean, nights int,
  total_kes numeric, avg_nightly_kes numeric, available_units int)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
begin
  if p_check_out <= p_check_in then
    raise exception 'check_out must be after check_in' using errcode = '22023';
  end if;
  perform public.release_expired_holds();
  return query
  select at.id, at.slug, at.name, at.description, at.bed_configuration,
         at.max_adults, at.max_children,
         (at.max_adults >= p_adults and at.max_children >= p_children),
         (p_check_out - p_check_in)::int,
         t.total,
         round(t.total / (p_check_out - p_check_in), 2),
         (select count(*)::int from public.units u
           where u.accommodation_type_id = at.id and u.status = 'active'
             and public.unit_is_free(u.id, p_check_in, p_check_out))
    from public.accommodation_types at
    cross join lateral (
      select coalesce(sum(public.nightly_rate(at.id, d::date)), 0) as total
        from generate_series(p_check_in, p_check_out - 1, interval '1 day') d
    ) t
   where at.is_active and at.category = p_category
   order by at.sort_order;
end $$;

-- Creates a pending reservation with a 24-hour hold on the first free unit of the type.
-- Serialised per type with an advisory lock; the exclusion constraint is the final backstop.
create or replace function public.create_booking_request(
  p_type_slug text, p_check_in date, p_check_out date, p_adults int, p_children int,
  p_full_name text, p_phone text, p_email text, p_special_requests text)
returns table (reservation_reference text, unit_code text, total_kes numeric, hold_expires_at timestamptz, nights int)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare
  at_rec public.accommodation_types;
  u_rec public.units;
  g_id uuid;
  p_id uuid;
  res_id uuid;
  ref text;
  n int;
  tot numeric;
  hold timestamptz := now() + interval '24 hours';
begin
  if p_check_in < (now() at time zone 'Africa/Nairobi')::date then
    raise exception 'check-in cannot be in the past' using errcode = '22023';
  end if;
  if p_check_out <= p_check_in then
    raise exception 'check_out must be after check_in' using errcode = '22023';
  end if;
  if p_full_name is null or length(trim(p_full_name)) < 2 then
    raise exception 'name is required' using errcode = '22023';
  end if;
  if length(public.normalize_phone(p_phone)) < 9 then
    raise exception 'phone number is required' using errcode = '22023';
  end if;

  select * into at_rec from public.accommodation_types where slug = p_type_slug and is_active;
  if not found then
    raise exception 'unknown accommodation type' using errcode = '22023';
  end if;
  if at_rec.max_adults < p_adults or at_rec.max_children < p_children then
    raise exception 'guest count exceeds capacity' using errcode = '22023';
  end if;

  perform public.release_expired_holds();
  perform pg_advisory_xact_lock(hashtext(at_rec.id::text));

  select u.* into u_rec from public.units u
   where u.accommodation_type_id = at_rec.id and u.status = 'active'
     and public.unit_is_free(u.id, p_check_in, p_check_out)
   order by u.unit_code limit 1;
  if not found then
    raise exception 'no availability for these dates' using errcode = 'P0002';
  end if;

  n := p_check_out - p_check_in;
  tot := (select coalesce(sum(public.nightly_rate(at_rec.id, d::date)), 0)
            from generate_series(p_check_in, p_check_out - 1, interval '1 day') d);

  insert into public.guests (full_name, email, phone, phone_normalized)
  values (trim(p_full_name), nullif(trim(coalesce(p_email, '')), ''), p_phone, public.normalize_phone(p_phone))
  on conflict (phone_normalized) do update
     set full_name = excluded.full_name,
         email = coalesce(excluded.email, public.guests.email)
  returning id into g_id;

  select id into p_id from public.properties order by created_at limit 1;
  ref := 'FCH' || to_char(now() at time zone 'Africa/Nairobi', 'YYMM') || '-' || upper(substr(md5(gen_random_uuid()::text), 1, 5));

  insert into public.reservations (reference, property_id, guest_id, booking_source, status, accommodation_type_id,
                                   check_in, check_out, adults, children, special_requests, estimated_total_kes, hold_expires_at)
  values (ref, p_id, g_id, 'website', 'pending', at_rec.id, p_check_in, p_check_out, p_adults, p_children,
          nullif(trim(coalesce(p_special_requests, '')), ''), tot, hold)
  returning id into res_id;

  insert into public.reservation_units (reservation_id, unit_id, check_in, check_out, nights, nightly_rate_kes, total_kes)
  values (res_id, u_rec.id, p_check_in, p_check_out, n, round(tot / n, 2), tot);

  return query select ref, u_rec.unit_code, tot, hold, n;
end $$;

revoke all on function public.normalize_phone(text) from public, anon, authenticated;
revoke all on function public.nightly_rate(uuid, date) from public, anon, authenticated;
revoke all on function public.unit_is_free(uuid, date, date) from public, anon, authenticated;
revoke all on function public.search_availability(date, date, int, int, public.accommodation_category) from public, anon, authenticated;
revoke all on function public.create_booking_request(text, date, date, int, int, text, text, text, text) from public, anon, authenticated;
grant execute on function public.normalize_phone(text) to service_role;
grant execute on function public.nightly_rate(uuid, date) to service_role;
grant execute on function public.unit_is_free(uuid, date, date) to service_role;
grant execute on function public.search_availability(date, date, int, int, public.accommodation_category) to service_role;
grant execute on function public.create_booking_request(text, date, date, int, int, text, text, text, text) to service_role;
