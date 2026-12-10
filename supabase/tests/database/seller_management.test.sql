begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

insert into auth.users (id, email) values
  ('78530000-0000-4000-8000-000000000001', 'seller-management-owner@test.ph'),
  ('78530000-0000-4000-8000-000000000002', 'seller-management-buyer@test.ph');

insert into public.suppliers (id, owner_id, business_name, legal_name, category_id, city, province, moq, lead_days, description, status)
values ('78530000-0000-4000-8000-000000000003', '78530000-0000-4000-8000-000000000001',
  'Original Shop', 'Verified Legal Name', private.category_id('packaging'), 'Pasig', 'Metro Manila', 10, 7, 'Original description', 'verified');

insert into public.products (id, supplier_id, category_id, title, description, moq, unit, return_class, idempotency_key, status)
values ('78530000-0000-4000-8000-000000000004', '78530000-0000-4000-8000-000000000003',
  private.category_id('packaging'), 'Test listing', 'Test description', 10, 'pcs', 'standard', gen_random_uuid(), 'approved');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"78530000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal1"}', true);
select throws_ok($$ select public.archive_product('78530000-0000-4000-8000-000000000004') $$,
  'P0002', 'Product not found', 'another account cannot delete a visible listing');
select throws_ok($$ select public.update_storefront_profile('Other Shop', 'packaging', 'Pasig', 'Metro Manila', 10, 7, 'Description', 'supplier') $$,
  '42501', null, 'a buyer cannot update a storefront');

select set_config('request.jwt.claims', '{"sub":"78530000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal1"}', true);
select lives_ok($$ select public.update_storefront_profile('Updated Shop', 'packaging', 'Pasig', 'Metro Manila', 12, 8, 'Updated description', 'manufacturer', 3) $$,
  'a verified seller can update their storefront');
select results_eq(
  $$ select business_name, legal_name, status::text, years_operating from public.suppliers where id = '78530000-0000-4000-8000-000000000003' $$,
  $$ values ('Updated Shop'::text, 'Verified Legal Name'::text, 'verified'::text, 3) $$,
  'storefront fields change while the verified identity and status are preserved');
select lives_ok($$ select public.archive_product('78530000-0000-4000-8000-000000000004') $$, 'seller deletes a live listing');
select lives_ok($$ select public.archive_product('78530000-0000-4000-8000-000000000004') $$, 'delete can be retried');
select is((select count(*) from public.product_status_history where product_id = '78530000-0000-4000-8000-000000000004' and to_status = 'archived'),
  1::bigint, 'one deletion is recorded');
select throws_ok($$ select public.submit_product('78530000-0000-4000-8000-000000000004') $$,
  '22023', 'This listing has been deleted', 'deleted listing cannot be resubmitted');

reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select is((select count(*) from public.products where id = '78530000-0000-4000-8000-000000000004'), 0::bigint, 'deleted listing is private');
select is((select business_name from public.suppliers where id = '78530000-0000-4000-8000-000000000003'), 'Updated Shop', 'storefront update is publicly visible');

reset role;
select is((select status::text from public.products where id = '78530000-0000-4000-8000-000000000004'), 'archived', 'the listing row remains available for historical references');
select * from finish();
rollback;
