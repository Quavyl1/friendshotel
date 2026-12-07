-- 0004: public rate limiting, open-request cap per phone, and staff booking operations (Stage 3).
-- Everything here is service-role only. Edge Functions call these after verifying the caller.

-- ---------- rate limiting ----------
create table public.rate_limits (
  bucket text primary key,
  window_start timestamptz not null,
  hits int not null default 0
);
alter table public.rate_limits enable row level security;  -- no policies: service role only

-- Returns true while the bucket is under its limit in the current window.
create or replace function public.rate_limit_allow(p_bucket text, p_max int, p_window interval)
returns boolean language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare allowed boolean;
begin
  if random() < 0.01 then
    delete from public.rate_limits where window_start < now() - interval '1 day';
  end if;
  insert into public.rate_limits as r (bucket, window_start, hits) values (p_bucket, now(), 1)
  on conflict (bucket) do update set
    window_start = case when r.window_start < now() - p_window then now() else r.window_start end,
    hits = case when r.window_start < now() - p_window then 1 else r.hits + 1 end
  returning (r.hits <= p_max) into allowed;
  return allowed;
end $$;

-- ---------- open requests per phone ----------
-- Pending requests (not yet confirmed or expired) for this phone number.
create or replace function public.phone_open_requests(p_phone text) returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int
    from public.reservations r
    join public.guests g on g.id = r.guest_id
   where g.phone_normalized = public.normalize_phone(p_phone)
     and r.status = 'pending'
     and r.hold_expires_at > now()
$$;

-- ---------- staff: status changes ----------
-- Allowed moves: pending -> confirmed | rejected | cancelled; confirmed -> checked_in | cancelled;
-- checked_in -> checked_out. Every move is written to audit_logs with the staff member's id.
create or replace function public.staff_transition(
  p_reservation uuid, p_to public.reservation_status, p_actor uuid, p_note text default null)
returns table (reference text, status public.reservation_status)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare r public.reservations; from_s public.reservation_status;
begin
  perform public.release_expired_holds();
  select * into r from public.reservations where id = p_reservation for update;
  if not found then
    raise exception 'reservation not found' using errcode = 'P0005';
  end if;
  from_s := r.status;
  if not (
    (from_s = 'pending'   and p_to in ('confirmed', 'rejected', 'cancelled')) or
    (from_s = 'confirmed' and p_to in ('checked_in', 'cancelled')) or
    (from_s = 'checked_in' and p_to = 'checked_out')
  ) then
    raise exception 'cannot move a % reservation to %', from_s, p_to using errcode = '22023';
  end if;

  update public.reservations set
    status = p_to,
    confirmed_at   = case when p_to = 'confirmed'   then now() else confirmed_at end,
    cancelled_at   = case when p_to in ('cancelled', 'rejected') then now() else cancelled_at end,
    checked_in_at  = case when p_to = 'checked_in'  then now() else checked_in_at end,
    checked_out_at = case when p_to = 'checked_out' then now() else checked_out_at end,
    hold_expires_at = case when p_to = 'confirmed' then null else hold_expires_at end,
    internal_notes = case when p_note is null or p_note = '' then internal_notes
                          else coalesce(internal_notes || E'\n', '') || p_note end
   where id = p_reservation;

  insert into public.audit_logs (actor_id, action, table_name, record_id, before_data, after_data)
  values (p_actor, 'STATUS ' || from_s || ' -> ' || p_to, 'reservations', p_reservation::text,
          jsonb_build_object('status', from_s), jsonb_build_object('status', p_to, 'note', p_note));

  return query select r.reference, p_to;
end $$;

-- ---------- staff: manual bookings (WhatsApp, phone, walk-in, Airbnb, Booking.com) ----------
-- Staff entries are confirmed on creation. A unit can be named, or the first free unit is used.
create or replace function public.staff_create_booking(
  p_type_slug text, p_unit_code text, p_check_in date, p_check_out date, p_adults int, p_children int,
  p_full_name text, p_phone text, p_email text, p_source text, p_notes text, p_actor uuid)
returns table (reservation_reference text, unit_code text, total_kes numeric, nights int)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare
  at_rec public.accommodation_types;
  u_rec public.units;
  g_id uuid; p_id uuid; res_id uuid; ref text;
  n int; tot numeric;
begin
  if p_check_out <= p_check_in then
    raise exception 'check_out must be after check_in' using errcode = '22023';
  end if;
  if p_check_in < (now() at time zone 'Africa/Nairobi')::date then
    raise exception 'check-in cannot be in the past' using errcode = '22023';
  end if;
  if p_full_name is null or length(trim(p_full_name)) < 2 then
    raise exception 'name is required' using errcode = '22023';
  end if;
  if length(public.normalize_phone(p_phone)) < 9 then
    raise exception 'phone number is required' using errcode = '22023';
  end if;
  if not exists (select 1 from public.booking_sources bs where bs.code = p_source and bs.is_active) then
    raise exception 'unknown booking source' using errcode = '22023';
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

  if p_unit_code is not null and p_unit_code <> '' then
    select u.* into u_rec from public.units u
     where u.unit_code = p_unit_code and u.accommodation_type_id = at_rec.id and u.status = 'active'
       and public.unit_is_free(u.id, p_check_in, p_check_out);
    if not found then
      raise exception 'that unit is not free for these dates' using errcode = 'P0002';
    end if;
  else
    select u.* into u_rec from public.units u
     where u.accommodation_type_id = at_rec.id and u.status = 'active'
       and public.unit_is_free(u.id, p_check_in, p_check_out)
     order by u.unit_code limit 1;
    if not found then
      raise exception 'no availability for these dates' using errcode = 'P0002';
    end if;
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
                                   check_in, check_out, adults, children, special_requests, internal_notes,
                                   estimated_total_kes, confirmed_at)
  values (ref, p_id, g_id, p_source, 'confirmed', at_rec.id, p_check_in, p_check_out, p_adults, p_children,
          null, nullif(trim(coalesce(p_notes, '')), ''), tot, now())
  returning id into res_id;

  insert into public.reservation_units (reservation_id, unit_id, check_in, check_out, nights, nightly_rate_kes, total_kes)
  values (res_id, u_rec.id, p_check_in, p_check_out, n, round(tot / n, 2), tot);

  insert into public.audit_logs (actor_id, action, table_name, record_id, after_data)
  values (p_actor, 'MANUAL BOOKING via ' || p_source, 'reservations', res_id::text,
          jsonb_build_object('reference', ref, 'unit', u_rec.unit_code, 'status', 'confirmed'));

  return query select ref, u_rec.unit_code, tot, n;
end $$;

-- ---------- privileges ----------
revoke all on function public.rate_limit_allow(text, int, interval) from public, anon, authenticated;
revoke all on function public.phone_open_requests(text) from public, anon, authenticated;
revoke all on function public.staff_transition(uuid, public.reservation_status, uuid, text) from public, anon, authenticated;
revoke all on function public.staff_create_booking(text, text, date, date, int, int, text, text, text, text, text, uuid) from public, anon, authenticated;
grant execute on function public.rate_limit_allow(text, int, interval) to service_role;
grant execute on function public.phone_open_requests(text) to service_role;
grant execute on function public.staff_transition(uuid, public.reservation_status, uuid, text) to service_role;
grant execute on function public.staff_create_booking(text, text, date, date, int, int, text, text, text, text, text, uuid) to service_role;
