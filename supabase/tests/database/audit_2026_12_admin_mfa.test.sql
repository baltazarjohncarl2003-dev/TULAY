-- Security audit 2026-12-01, finding 4 (owner decision D1): an account must have a verified authenticator before it
-- can be granted an admin role, so admin MFA is never trust-on-first-use.
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

insert into auth.users (id, email, raw_user_meta_data) values
  ('e6000000-0000-4000-8000-000000000001', 'mfa-super@test.ph', '{"role":"buyer"}'),
  ('e6000000-0000-4000-8000-000000000002', 'mfa-nofactor@test.ph', '{"role":"buyer"}'),
  ('e6000000-0000-4000-8000-000000000003', 'mfa-unverified@test.ph', '{"role":"buyer"}'),
  ('e6000000-0000-4000-8000-000000000004', 'mfa-verified@test.ph', '{"role":"buyer"}');
update public.profiles set role = 'admin' where id = 'e6000000-0000-4000-8000-000000000001';
insert into public.admin_roles (user_id, sub_role) values ('e6000000-0000-4000-8000-000000000001', 'super_admin');
insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at, secret) values
  (gen_random_uuid(), 'e6000000-0000-4000-8000-000000000003', 'half done', 'totp', 'unverified', now(), now(), 'X'),
  (gen_random_uuid(), 'e6000000-0000-4000-8000-000000000004', 'phone', 'totp', 'verified', now(), now(), 'X');

select set_config('request.jwt.claims',
  json_build_object('sub', 'e6000000-0000-4000-8000-000000000001', 'role', 'authenticated', 'aal', 'aal2')::text, true);
set local role authenticated;

select throws_ok($$ select public.admin_grant_role('e6000000-0000-4000-8000-000000000002', 'support') $$, '22023', null,
  'no authenticator: the grant is refused');
select throws_ok($$ select public.admin_grant_role('e6000000-0000-4000-8000-000000000003', 'support') $$, '22023', null,
  'an unverified (half-finished) authenticator does not count');
select lives_ok($$ select public.admin_grant_role('e6000000-0000-4000-8000-000000000004', 'support') $$,
  'a verified authenticator: the grant succeeds');
reset role;

select is((select role::text from public.profiles where id = 'e6000000-0000-4000-8000-000000000002'), 'buyer', 'refused account stays a buyer');
select is((select count(*)::int from public.admin_roles where user_id in ('e6000000-0000-4000-8000-000000000002', 'e6000000-0000-4000-8000-000000000003')), 0,
  'refused accounts get no admin role');
select is((select sub_role::text from public.admin_roles where user_id = 'e6000000-0000-4000-8000-000000000004'), 'support', 'granted account has the role');

select * from finish();
rollback;
