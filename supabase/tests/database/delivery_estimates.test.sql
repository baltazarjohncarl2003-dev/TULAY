-- Delivery estimates (20261218135040): suppliers set packing on their own listings only; the vehicle catalogue and
-- rate card are public to read and written only by a super admin; saved delivery prices (estimates included) are
-- written by the server only.
begin;
create extension if not exists pgtap with schema extensions;
select plan(16);

insert into auth.users (id, email, raw_user_meta_data) values
  ('de000000-0000-4000-8000-000000000001', 'pack1@test.ph', '{"role":"supplier"}'),
  ('de000000-0000-4000-8000-000000000002', 'pack2@test.ph', '{"role":"supplier"}'),
  ('de000000-0000-4000-8000-000000000003', 'rates-admin@test.ph', '{"role":"buyer"}');
update public.profiles set role = 'admin' where id = 'de000000-0000-4000-8000-000000000003';
insert into public.admin_roles (user_id, sub_role) values ('de000000-0000-4000-8000-000000000003', 'super_admin');

insert into public.suppliers (id, owner_id, business_name, legal_name, category_id, city, province, moq, lead_days, description, status)
values
  ('df000000-0000-4000-8000-000000000001', 'de000000-0000-4000-8000-000000000001', 'Pack One', 'Pack One',
   (select id from public.categories limit 1), 'Manila', 'Metro Manila', 1, 1, 'Test', 'verified'),
  ('df000000-0000-4000-8000-000000000002', 'de000000-0000-4000-8000-000000000002', 'Pack Two', 'Pack Two',
   (select id from public.categories limit 1), 'Manila', 'Metro Manila', 1, 1, 'Test', 'verified');
insert into public.products (id, supplier_id, category_id, title, description, moq, unit, indicative_price_centavos, lead_days, return_class, listing_type, status, idempotency_key)
values
  ('d0000000-0000-4000-8000-000000000001', 'df000000-0000-4000-8000-000000000001', (select id from public.categories limit 1),
   'Kraft boxes', 'Plain kraft boxes', 1, 'pcs', 1000, 1, 'standard', 'product', 'approved', gen_random_uuid()),
  ('d0000000-0000-4000-8000-000000000002', 'df000000-0000-4000-8000-000000000002', (select id from public.categories limit 1),
   'Steel bars', 'Deformed steel bars', 1, 'pcs', 1000, 1, 'standard', 'product', 'approved', gen_random_uuid());

create function pg_temp.as_user(p_id text, p_aal text default 'aal1') returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_id, 'role', 'authenticated', 'aal', p_aal)::text, true);
$$;
grant execute on function pg_temp.as_user(text, text) to authenticated, anon;
set local role authenticated;

-- ---------------------------------------------------------------- packing
select pg_temp.as_user('de000000-0000-4000-8000-000000000001');
select lives_ok($$ select public.set_product_packing('d0000000-0000-4000-8000-000000000001', 50, 12000, 60, 40, 40, true) $$,
  'a supplier sets the packing of its own listing');
select is((select pack_units || '/' || pack_weight_grams from public.products where id = 'd0000000-0000-4000-8000-000000000001'),
  '50/12000', 'units per carton and carton weight are saved');
select throws_ok($$ select public.set_product_packing('d0000000-0000-4000-8000-000000000002', 1, 1000, null, null, null, false) $$,
  'P0002', null, 'a supplier cannot set another supplier''s packing');
select throws_ok($$ select public.set_product_packing('d0000000-0000-4000-8000-000000000001', 50, 12000, 60, null, 40, true) $$,
  '23514', null, 'carton size is all three sides or none');

-- ---------------------------------------------------------------- catalogue and rate card
select throws_ok($$ select public.admin_save_courier_vehicle('TEST_VAN', 'Test van', 600000, 210, 120, 120, true) $$,
  '42501', null, 'a supplier cannot edit the vehicle catalogue');
select throws_ok($$ insert into public.courier_vehicles (key, description, max_load_grams) values ('X', 'x', 1) $$,
  '42501', null, 'nobody writes the catalogue directly');
select throws_ok($$ select * from public.save_courier_quote('de000000-0000-4000-8000-000000000001',
  'df000000-0000-4000-8000-000000000001', gen_random_uuid(), 'estimate', 'VAN', 100) $$,
  '42501', null, 'only the server saves delivery prices');

select pg_temp.as_user('de000000-0000-4000-8000-000000000003', 'aal2');
select lives_ok($$ select public.admin_save_courier_vehicle('test_van', 'Test van', 600000, 210, 120, 120, true) $$,
  'a super admin adds a vehicle (key upper-cased)');
select lives_ok($$ select public.admin_save_delivery_rate('TEST_VAN', 35000, 2500, 2) $$, 'a super admin sets its rate');
select is((select base_fare_centavos from public.delivery_rate_card where vehicle_key = 'TEST_VAN'), 35000::bigint,
  'the rate card keeps whole centavos');
select throws_ok($$ select public.admin_save_delivery_rate('NO_SUCH', 1, 1, 0) $$, 'P0002', null, 'a rate needs a vehicle');

set local role anon;
select is((select description from public.courier_vehicles where key = 'TEST_VAN'), 'Test van', 'visitors can read the catalogue');
select is((select per_km_centavos from public.delivery_rate_card where vehicle_key = 'TEST_VAN'), 2500::bigint,
  'visitors can read the rate card');

-- ---------------------------------------------------------------- what the server (service role) reads
-- The service role only reads granted columns (20261201123804); these are the reads the delivery code makes.
reset role;
set local role service_role;
select lives_ok($$ select supplier_id, lat, lng, lalamove_service_type, parcel_weight_grams, line1, line2, barangay, city, province,
  postal_code from public.supplier_pickup_settings limit 1 $$, 'the server reads the pickup row with the usual parcel weight');
select lives_ok($$ select o.id, q.service_type from public.orders o left join public.courier_quotes q on q.id = o.shipping_quote_id limit 1 $$,
  'the server reads which vehicle an order was priced for');
select lives_ok($$ select id, amount_centavos, expires_at, carrier from public.courier_quotes
  where buyer_id is not null and supplier_id is not null and address_id is not null and service_type <> '' limit 1 $$,
  'the server reuses a held delivery price');

select * from finish();
rollback;
