-- Supplier logos: owners write only their own supplier's folder; a supplier can only point at its own folder;
-- visitors can read the logo path of a verified supplier.
begin;
create extension if not exists pgtap with schema extensions;
select plan(10);

insert into auth.users (id, email, raw_user_meta_data) values
  ('5a000000-0000-4000-8000-000000000001', 'logo1@test.ph', '{"role":"supplier"}'),
  ('5a000000-0000-4000-8000-000000000002', 'logo2@test.ph', '{"role":"supplier"}'),
  ('5a000000-0000-4000-8000-000000000003', 'logo3@test.ph', '{"role":"buyer"}');

insert into public.suppliers (id, owner_id, business_name, legal_name, category_id, city, province, moq, lead_days, description, status)
values
  ('5b000000-0000-4000-8000-000000000001', '5a000000-0000-4000-8000-000000000001', 'Logo One', 'Logo One',
   (select id from public.categories limit 1), 'Manila', 'Metro Manila', 1, 1, 'Test', 'verified'),
  ('5b000000-0000-4000-8000-000000000002', '5a000000-0000-4000-8000-000000000002', 'Logo Two', 'Logo Two',
   (select id from public.categories limit 1), 'Manila', 'Metro Manila', 1, 1, 'Test', 'pending');

create function pg_temp.as_user(p_id text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_id, 'role', 'authenticated', 'aal', 'aal1')::text, true);
$$;
grant execute on function pg_temp.as_user(text) to authenticated, anon;
set local role authenticated;
select pg_temp.as_user('5a000000-0000-4000-8000-000000000001');

select lives_ok(
  $$ insert into storage.objects (bucket_id, name) values ('supplier-logos', '5b000000-0000-4000-8000-000000000001/logo.png') $$,
  'a supplier uploads into its own folder');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name) values ('supplier-logos', '5b000000-0000-4000-8000-000000000002/logo.png') $$,
  '42501', null, 'a supplier cannot upload into another supplier''s folder');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name) values ('supplier-logos', '5a000000-0000-4000-8000-000000000001/logo.png') $$,
  '42501', null, 'the user id is not a logo folder; only the supplier id is');

update public.suppliers set logo_path = '5b000000-0000-4000-8000-000000000001/logo.png'
  where id = '5b000000-0000-4000-8000-000000000001';
select is(
  (select logo_path from public.suppliers where id = '5b000000-0000-4000-8000-000000000001'),
  '5b000000-0000-4000-8000-000000000001/logo.png', 'a supplier sets its own logo');
select throws_ok(
  $$ update public.suppliers set logo_path = '5b000000-0000-4000-8000-000000000002/logo.png'
     where id = '5b000000-0000-4000-8000-000000000001' $$,
  '23514', null, 'a supplier cannot point at another supplier''s file');

-- Supplier 1 tries to set supplier 2's logo inside supplier 2's own folder (passes the check, so only RLS can stop it).
update public.suppliers set logo_path = '5b000000-0000-4000-8000-000000000002/x.png'
  where id = '5b000000-0000-4000-8000-000000000002';

select pg_temp.as_user('5a000000-0000-4000-8000-000000000003');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name) values ('supplier-logos', '5a000000-0000-4000-8000-000000000003/logo.png') $$,
  '42501', null, 'an account without a supplier cannot upload logos');
select is(
  (select count(*)::int from storage.objects where bucket_id = 'supplier-logos'),
  0, 'others cannot list a supplier''s logo files (public URL reads only)');

set local role anon;
select is(
  (select logo_path from public.suppliers where id = '5b000000-0000-4000-8000-000000000001'),
  '5b000000-0000-4000-8000-000000000001/logo.png', 'visitors can read a verified supplier''s logo path');

-- Checked with full rights, so the results above are not just RLS hiding rows from the reader.
reset role;
select is(
  (select logo_path from public.suppliers where id = '5b000000-0000-4000-8000-000000000002'),
  null, 'a supplier cannot change another supplier''s logo');
select is(
  (select count(*)::int from storage.objects where bucket_id = 'supplier-logos'),
  1, 'only the supplier''s own upload exists');

select * from finish();
rollback;
