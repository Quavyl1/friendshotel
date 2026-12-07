-- Phase 1 checks for the booking schema. Run with the SQL editor or `supabase db query`.
-- The whole block runs in one transaction and ends with an exception, so nothing is kept.
-- Expected result: "ALL_PASS checks=11 (rolled back)". Any failure lists its check ids.
do $$
declare
  fails text := '';
  p uuid; t uuid; u1 uuid; u2 uuid; g uuid; r1 uuid; r2 uuid; r3 uuid; r4 uuid; r5 uuid; n int; st text; rls_missing int; cnt int := 0;
begin
  select id into p from public.properties limit 1;
  insert into public.accommodation_types (property_id, slug, name, category, max_adults, base_rate_kes) values (p,'test-type','Test type','hotel_room',2,1000) returning id into t;
  insert into public.units (property_id, accommodation_type_id, unit_code, display_name) values (p,t,'T-1','Test 1') returning id into u1;
  insert into public.units (property_id, accommodation_type_id, unit_code, display_name) values (p,t,'T-2','Test 2') returning id into u2;
  insert into public.guests (full_name, phone, phone_normalized) values ('Test Guest','+254700000001','254700000001') returning id into g;

  insert into public.reservations (reference, property_id, guest_id, booking_source, status, accommodation_type_id, check_in, check_out, adults, estimated_total_kes, hold_expires_at)
    values ('TEST-1', p, g, 'website', 'pending', t, '2027-01-10','2027-01-12', 2, 2000, now()+interval '24 hours') returning id into r1;
  insert into public.reservation_units (reservation_id, unit_id, check_in, check_out, nights, nightly_rate_kes, total_kes)
    values (r1, u1, '2027-01-10','2027-01-12', 2, 1000, 2000);

  -- 1. Overlapping stay on the same unit is rejected
  insert into public.reservations (reference, property_id, guest_id, booking_source, status, accommodation_type_id, check_in, check_out, adults, estimated_total_kes, hold_expires_at)
    values ('TEST-2', p, g, 'website', 'pending', t, '2027-01-11','2027-01-13', 2, 2000, now()+interval '24 hours') returning id into r2;
  begin
    insert into public.reservation_units (reservation_id, unit_id, check_in, check_out, nights, nightly_rate_kes, total_kes)
      values (r2, u1, '2027-01-11','2027-01-13', 2, 1000, 2000);
    fails := fails || 'T2;';
  exception when exclusion_violation then cnt := cnt + 1;
  end;

  -- 2. Back-to-back stay (check-out day = check-in day) is allowed
  insert into public.reservations (reference, property_id, guest_id, booking_source, status, accommodation_type_id, check_in, check_out, adults, estimated_total_kes, hold_expires_at)
    values ('TEST-3', p, g, 'website', 'pending', t, '2027-01-12','2027-01-14', 2, 2000, now()+interval '24 hours') returning id into r3;
  begin
    insert into public.reservation_units (reservation_id, unit_id, check_in, check_out, nights, nightly_rate_kes, total_kes)
      values (r3, u1, '2027-01-12','2027-01-14', 2, 1000, 2000);
    cnt := cnt + 1;
  exception when others then fails := fails || 'T3;';
  end;

  -- 3. A stay inside a maintenance block is rejected
  insert into public.availability_blocks (unit_id, starts_on, ends_on, reason) values (u2, '2027-02-01','2027-02-05','maintenance');
  insert into public.reservations (reference, property_id, guest_id, booking_source, status, accommodation_type_id, check_in, check_out, adults, estimated_total_kes, hold_expires_at)
    values ('TEST-4', p, g, 'website', 'pending', t, '2027-02-02','2027-02-03', 2, 1000, now()+interval '24 hours') returning id into r4;
  begin
    insert into public.reservation_units (reservation_id, unit_id, check_in, check_out, nights, nightly_rate_kes, total_kes)
      values (r4, u2, '2027-02-02','2027-02-03', 1, 1000, 1000);
    fails := fails || 'T4;';
  exception when sqlstate 'P0001' then cnt := cnt + 1;
  end;

  -- 4. A block over an existing stay is rejected
  begin
    insert into public.availability_blocks (unit_id, starts_on, ends_on, reason) values (u1, '2027-01-11','2027-01-12','owner_use');
    fails := fails || 'T5;';
  exception when sqlstate 'P0001' then cnt := cnt + 1;
  end;

  -- 5. Cancelling a stay frees its dates
  update public.reservations set status = 'cancelled', cancelled_at = now() where id = r1;
  select occupies::text into st from public.reservation_units where reservation_id = r1;
  if st is distinct from 'false' then fails := fails || 'T6;'; else cnt := cnt + 1; end if;
  insert into public.reservations (reference, property_id, guest_id, booking_source, status, accommodation_type_id, check_in, check_out, adults, estimated_total_kes, hold_expires_at)
    values ('TEST-5', p, g, 'website', 'pending', t, '2027-01-10','2027-01-12', 2, 2000, now()+interval '24 hours') returning id into r5;
  insert into public.reservation_units (reservation_id, unit_id, check_in, check_out, nights, nightly_rate_kes, total_kes)
    values (r5, u1, '2027-01-10','2027-01-12', 2, 1000, 2000);
  cnt := cnt + 1;

  -- 6. Check-out before check-in is rejected
  begin
    insert into public.reservations (reference, property_id, guest_id, booking_source, status, accommodation_type_id, check_in, check_out, adults, estimated_total_kes)
      values ('TEST-6', p, g, 'website', 'confirmed', t, '2027-03-05','2027-03-04', 2, 0);
    fails := fails || 'T7;';
  exception when check_violation then cnt := cnt + 1;
  end;

  -- 7. A pending request without a hold is rejected
  begin
    insert into public.reservations (reference, property_id, guest_id, booking_source, status, accommodation_type_id, check_in, check_out, adults, estimated_total_kes)
      values ('TEST-7', p, g, 'website', 'pending', t, '2027-03-05','2027-03-06', 2, 0);
    fails := fails || 'T8;';
  exception when check_violation then cnt := cnt + 1;
  end;

  -- 8. Expired holds are released
  insert into public.reservations (reference, property_id, guest_id, booking_source, status, accommodation_type_id, check_in, check_out, adults, estimated_total_kes, hold_expires_at)
    values ('TEST-8', p, g, 'website', 'pending', t, '2027-03-01','2027-03-02', 1, 1000, now() - interval '1 hour') returning id into r5;
  n := public.release_expired_holds();
  select status::text into st from public.reservations where id = r5;
  if st = 'cancelled' and n >= 1 then cnt := cnt + 1; else fails := fails || 'T9;'; end if;

  -- 9. Row level security is on for every hotel table
  select count(*) into rls_missing from pg_class c join pg_namespace ns on ns.oid = c.relnamespace
   where ns.nspname = 'public' and c.relkind = 'r'
     and c.relname in ('properties','booking_sources','amenities','accommodation_types','units','unit_amenities','guests','rate_plans','rate_periods','availability_blocks','staff_profiles','reservations','reservation_units','notifications','audit_logs')
     and not c.relrowsecurity;
  if rls_missing = 0 then cnt := cnt + 1; else fails := fails || 'T10;'; end if;

  -- 10. Admin changes are audited
  select count(*) into n from public.audit_logs where table_name = 'reservations';
  if n > 0 then cnt := cnt + 1; else fails := fails || 'T11;'; end if;

  if fails = '' then
    raise exception 'ALL_PASS checks=% (rolled back)', cnt;
  else
    raise exception 'FAILED: % passed=%', fails, cnt;
  end if;
end $$;
