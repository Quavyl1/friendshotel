-- 0002 catalogue seed (applied to vdhovlohmdjywqfsculx on 2026-12-07 via execute_query).
-- Source: website prices (see /home/user/docs/PRICE_MAP.md). Guarded: aborts if any accommodation_types exist.
-- Decisions: Deluxe 2,000 and Executive 3,000 (comparison-table figures, user-confirmed); one unit per type.
-- Standard Room is seeded at 1,000 (the low end of the published 1,000–1,500 range; to confirm).
-- max_adults for Airbnb units and Family Room capacity are estimates to confirm.

do $$ declare pid uuid; n int; begin
  select count(*) into n from public.accommodation_types;
  if n > 0 then raise exception 'catalogue already seeded (% types)', n; end if;
  select id into strict pid from public.properties limit 1;

  insert into public.accommodation_types (property_id, slug, name, category, description, bed_configuration, max_adults, max_children, base_rate_kes, sort_order) values
  (pid,'standard-room','Standard Room','hotel_room','Cozy and affordable, en-suite with hot shower, Smart TV, free Wi-Fi and garden view.','1 Queen bed',2,0,1000,1),
  (pid,'deluxe-room','Deluxe Room','hotel_room','En-suite with hot shower, Smart TV, Wi-Fi, work desk and floral verandah.','1 King bed',2,0,2000,2),
  (pid,'executive-suite','Executive Suite','hotel_room','En-suite, kitchenette items and fridge, sitting area, work desk and Wi-Fi.','1 King bed + lounge',2,0,3000,3),
  (pid,'family-room','Family Room','hotel_room','En-suite with hot shower, Smart TV, Wi-Fi and garden access.','2 large double beds',4,0,3800,4),
  (pid,'studio-apartment','Studio Apartment','furnished_apartment','Comfortable bed, clean linen, private bathroom with hot shower, kitchenette.','Studio',2,0,2000,5),
  (pid,'one-bedroom-flat','1-Bedroom Flat','furnished_apartment','Separate private bedroom, living room with smart TV, full kitchen.','1 bedroom',2,0,3000,6),
  (pid,'two-bedroom-flat','2-Bedroom Flat','furnished_apartment','Two private spacious bedrooms and a comfortable family sitting room.','2 bedrooms',4,0,4000,7),
  (pid,'three-bedroom-flat','3-Bedroom Flat','furnished_apartment','Three bedrooms with quality beds.','3 bedrooms',6,0,4500,8),
  (pid,'five-bedroom-villa','5-Bedroom Villa','furnished_apartment','Complete standalone 5-bedroom home.','5 bedrooms',10,0,8000,9);

  insert into public.units (property_id, accommodation_type_id, unit_code, display_name)
  select pid, at.id, v.code, v.uname from (values
    ('standard-room','STD-01','Standard Room 1'), ('deluxe-room','DLX-01','Deluxe Room 1'),
    ('executive-suite','EXE-01','Executive Suite 1'), ('family-room','FAM-01','Family Room 1'),
    ('studio-apartment','AB-STUDIO-01','Studio Apartment'), ('one-bedroom-flat','AB-1BR-01','1-Bedroom Flat'),
    ('two-bedroom-flat','AB-2BR-01','2-Bedroom Flat'), ('three-bedroom-flat','AB-3BR-01','3-Bedroom Flat'),
    ('five-bedroom-villa','AB-5BR-01','5-Bedroom Villa')) as v(slug, code, uname)
  join public.accommodation_types at on at.slug = v.slug;

  insert into public.rate_plans (property_id, name, kind, priority) values (pid, 'Website rates', 'base', 0);

  insert into public.rate_periods (rate_plan_id, accommodation_type_id, starts_on, ends_on, nightly_rate_kes)
  select rp.id, at.id, date '2026-01-01', date '2099-12-31', at.base_rate_kes
  from public.rate_plans rp cross join public.accommodation_types at
  where rp.property_id = pid and rp.name = 'Website rates' and at.base_rate_kes is not null;
end $$;
