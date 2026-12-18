-- Address book (20261218132815): one default per user, the first address is the default, deleting the default
-- promotes another, clients cannot write is_default, and a supplier's pickup address comes from its own book and
-- follows later edits.
begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

insert into auth.users (id, email, raw_user_meta_data) values
  ('ab000000-0000-4000-8000-000000000001', 'book1@test.ph', '{"role":"supplier"}'),
  ('ab000000-0000-4000-8000-000000000002', 'book2@test.ph', '{"role":"buyer"}');

insert into public.suppliers (id, owner_id, business_name, legal_name, category_id, city, province, moq, lead_days, description, status)
values ('ac000000-0000-4000-8000-000000000001', 'ab000000-0000-4000-8000-000000000001', 'Book One', 'Book One',
  (select id from public.categories limit 1), 'Manila', 'Metro Manila', 1, 1, 'Test', 'verified');

create function pg_temp.as_user(p_id text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_id, 'role', 'authenticated', 'aal', 'aal1')::text, true);
$$;
grant execute on function pg_temp.as_user(text) to authenticated, anon;
set local role authenticated;

-- ---------------------------------------------------------------- defaults
select pg_temp.as_user('ab000000-0000-4000-8000-000000000001');
insert into public.addresses (label, recipient, phone, line1, city, province)
values ('Warehouse', 'Ana Cruz', '09171234567', '12 Rizal St', 'Pasig', 'Metro Manila');
insert into public.addresses (label, recipient, phone, line1, city, province)
values ('Office', 'Ben Cruz', '09181234567', '5 Ortigas Ave', 'Pasig', 'Metro Manila');

select is((select is_default from public.addresses where label = 'Warehouse'), true, 'the first address becomes the default');
select is((select is_default from public.addresses where label = 'Office'), false, 'a later address is not the default');

select lives_ok($$ select public.set_default_address((select id from public.addresses where label = 'Office')) $$,
  'the owner moves the default');
select is((select array_agg(label order by label) from public.addresses where is_default), array['Office'],
  'exactly one default after moving it');

select throws_ok($$ update public.addresses set is_default = true where label = 'Warehouse' $$, '42501', null,
  'a client cannot write is_default directly');

-- ---------------------------------------------------------------- pickup from the book
select lives_ok($$ select public.set_pickup_from_address((select id from public.addresses where label = 'Warehouse')) $$,
  'a verified supplier picks its pickup address from its book');
update public.addresses set line1 = '14 Rizal St' where label = 'Warehouse';
select is((select line1 from public.supplier_pickup_settings where supplier_id = 'ac000000-0000-4000-8000-000000000001'),
  '14 Rizal St', 'editing the chosen address updates the pickup copy');

select lives_ok($$ select public.set_pickup_settings('Ana Cruz', '09171234567', '20 Shaw Blvd', '', '', 'Mandaluyong',
  'Metro Manila', '', 1000) $$, 'typing a pickup address by hand still works');
select is((select address_id from public.supplier_pickup_settings where supplier_id = 'ac000000-0000-4000-8000-000000000001'),
  null, 'a hand-typed pickup address is detached from the book');

-- ---------------------------------------------------------------- other users
select pg_temp.as_user('ab000000-0000-4000-8000-000000000002');
select throws_ok($$ select public.set_default_address((select id from public.addresses
  where user_id = 'ab000000-0000-4000-8000-000000000001' limit 1)) $$, 'P0002', null,
  'another user''s address cannot be made default (RLS hides it, so it is not found)');

-- ---------------------------------------------------------------- deleting the default
select pg_temp.as_user('ab000000-0000-4000-8000-000000000001');
delete from public.addresses where label = 'Office';
select is((select is_default from public.addresses where label = 'Warehouse'), true,
  'deleting the default promotes the remaining address');
select is((select count(*)::int from public.addresses where is_default), 1, 'still exactly one default');

select * from finish();
rollback;
