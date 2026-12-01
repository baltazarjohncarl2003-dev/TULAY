-- Security audit 2026-12-01, batch 4: findings 10 (attach_payment_session), 12 (per-user caps, D3), 13 (idempotency keys).
begin;
create extension if not exists pgtap with schema extensions;
select plan(32);

create temp table t (k text primary key, id uuid);
grant select on t to authenticated, service_role;
insert into t values
  ('b1', '11111111-1111-4111-8111-111111111111'),   -- buyer@tulay.test, has RFQ c2..01 with supplier1
  ('b2', '11111111-1111-4111-8111-111111111112'),   -- buyer2@tulay.test
  ('s1owner', 'a1000000-0000-4000-8000-000000000001'),
  ('s1', 'b1000000-0000-4000-8000-000000000001'),
  ('rfq', 'c2000000-0000-4000-8000-000000000001'),
  ('product', 'c1000000-0000-4000-8000-000000000002'),
  ('fin', 'e7000000-0000-4000-8000-000000000001');
create function pg_temp.as_user(p_key text, p_aal text default 'aal1') returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', (select id from t where k = p_key), 'role', 'authenticated', 'aal', p_aal)::text, true);
$$;
create function pg_temp.n(p_sql text) returns int language plpgsql as $$
declare c int;
begin execute p_sql into c; return c; end $$;
grant execute on function pg_temp.n(text) to authenticated;

-- ---------------------------------------------------------------- finding 10: attach_payment_session is service-only

select pg_temp.as_user('b2');
set local role authenticated;
insert into public.addresses (label, recipient, phone, line1, city, province) values ('A', 'B Two', '09171234567', '1 St', 'Makati', 'Metro Manila');
insert into public.cart_items (product_id, quantity) select id, moq from public.products where id = (select id from t where k = 'product');
create temp table co as select checkout_id from public.start_checkout(gen_random_uuid(), 'qrph', (select id from public.addresses limit 1));
select throws_ok($$ select public.attach_payment_session((select id from t where k = 'b2'), (select checkout_id from co), 'fake', 'ref-x') $$,
  '42501', null, 'a signed-in buyer cannot call attach_payment_session');
reset role;
grant select on co to service_role;
set local role service_role;
select throws_ok($$ select public.attach_payment_session((select id from t where k = 'b1'), (select checkout_id from co), 'fake', 'ref-x') $$,
  'P0002', null, 'another buyer''s checkout is not found');
select throws_ok($$ select public.attach_payment_session((select id from t where k = 'b2'), (select checkout_id from co), 'made-up-gateway', 'ref-x') $$,
  '22023', null, 'unknown gateway names are refused');
select lives_ok($$ select public.attach_payment_session((select id from t where k = 'b2'), (select checkout_id from co), 'fake', 'ref-ok') $$,
  'the server attaches the session for the buyer');
reset role;
select results_eq($$ select provider, provider_ref from public.payments where checkout_id = (select checkout_id from co) $$,
  $$ values ('fake'::text, 'ref-ok'::text) $$, 'payment row has the gateway and reference');

-- ---------------------------------------------------------------- finding 12: per-user caps (admin settings)

select is((select value::text from public.platform_settings where key = 'max_saved_items_per_user'), '500', 'saved items cap defaults to 500');
select is((select value::text from public.platform_settings where key = 'max_addresses_per_user'), '20', 'addresses cap defaults to 20');
select is((select value::text from public.platform_settings where key = 'max_ai_chats_per_user'), '100', 'AI chats cap defaults to 100');
update public.platform_settings set value = '2' where key in ('max_saved_items_per_user', 'max_addresses_per_user', 'max_ai_chats_per_user');

select pg_temp.as_user('b2');
set local role authenticated;
delete from public.saved_items;
select throws_ok($$ insert into public.saved_items (kind, target_id) select 'product', id from public.products where status = 'approved' limit 3 $$,
  '22023', null, 'saved items: one request inserting past the cap is refused');
select lives_ok($$ insert into public.saved_items (kind, target_id) select 'product', id from public.products where status = 'approved' order by id limit 2 $$,
  'saved items: up to the cap is fine');
select lives_ok($$ insert into public.saved_items (kind, target_id) select 'product', id from public.products where status = 'approved' order by id limit 1
  on conflict do nothing $$, 'saved items: re-saving an item already saved is not a new one');
select throws_ok($$ insert into public.saved_items (kind, target_id) values ('supplier', (select id from t where k = 's1')) $$,
  '22023', null, 'saved items: one more is refused');

select lives_ok($$ insert into public.addresses (label, recipient, phone, line1, city, province) values ('B', 'B Two', '09171234567', '2 St', 'Makati', 'Metro Manila') $$,
  'addresses: second address (the cap) is fine');
select throws_ok($$ insert into public.addresses (label, recipient, phone, line1, city, province) values ('C', 'B Two', '09171234567', '3 St', 'Makati', 'Metro Manila') $$,
  '22023', null, 'addresses: one more is refused');

select lives_ok($$ select public.save_ai_turn('e8000000-0000-4000-8000-000000000001', 0, 'm', 'r', 'one', '[]') $$, 'AI chats: first chat');
select lives_ok($$ select public.save_ai_turn('e8000000-0000-4000-8000-000000000002', 0, 'm', 'r', 'two', '[]') $$, 'AI chats: second chat (the cap)');
select lives_ok($$ select public.save_ai_turn('e8000000-0000-4000-8000-000000000002', 1, 'm', 'r', 'two', '[]') $$, 'AI chats: a new turn in an existing chat still saves');
select throws_ok($$ select public.save_ai_turn('e8000000-0000-4000-8000-000000000003', 0, 'm', 'r', 'three', '[]') $$,
  '22023', null, 'AI chats: a third chat is refused');
reset role;

-- ---------------------------------------------------------------- finding 13: idempotency keys

-- addresses (direct insert from saveAddress)
select pg_temp.as_user('b2');
set local role authenticated;
delete from public.addresses where label <> 'A';
select lives_ok($$ insert into public.addresses (label, recipient, phone, line1, city, province, idempotency_key)
  values ('K', 'B Two', '09171234567', '4 St', 'Makati', 'Metro Manila', 'e9000000-0000-4000-8000-000000000001') $$, 'address with a key');
select throws_ok($$ insert into public.addresses (label, recipient, phone, line1, city, province, idempotency_key)
  values ('K', 'B Two', '09171234567', '4 St', 'Makati', 'Metro Manila', 'e9000000-0000-4000-8000-000000000001') $$,
  '23505', null, 'the same key again is a duplicate (the action treats it as done)');
select is(pg_temp.n($$ select count(*)::int from public.addresses where label = 'K' $$), 1, 'one address row for the key');
reset role;

-- send_rfq_message
select pg_temp.as_user('b1');
set local role authenticated;
select is(public.send_rfq_message((select id from t where k = 'rfq'), (select id from t where k = 's1'), 'Same message', 'e9000000-0000-4000-8000-000000000002'),
          public.send_rfq_message((select id from t where k = 'rfq'), (select id from t where k = 's1'), 'Same message', 'e9000000-0000-4000-8000-000000000002'),
  'send_rfq_message: the same key returns the same message');
select is(pg_temp.n($$ select count(*)::int from public.rfq_messages where body = 'Same message' $$), 1, 'send_rfq_message: one row');
select throws_ok($$ select public.send_rfq_message((select id from t where k = 'rfq'), (select id from t where k = 's1'), 'No key', null) $$,
  '22023', null, 'send_rfq_message: a key is required');
reset role;

-- add_claim_message (a claim on a delivered order of buyer2 from supplier1)
insert into public.checkouts (id, buyer_id, method, total_centavos, idempotency_key, expires_at)
values ('f5000000-0000-4000-8000-000000000001', (select id from t where k = 'b2'), 'qrph', 100, gen_random_uuid(), now() + interval '1 hour');
insert into public.orders (id, checkout_id, buyer_id, supplier_id, items_centavos, total_centavos, status, delivered_at)
values ('f5000000-0000-4000-8000-000000000002', 'f5000000-0000-4000-8000-000000000001', (select id from t where k = 'b2'), (select id from t where k = 's1'), 100, 100, 'delivered', now());
insert into public.claims (id, order_id, buyer_id, supplier_id, type, description)
values ('f5000000-0000-4000-8000-000000000003', 'f5000000-0000-4000-8000-000000000002', (select id from t where k = 'b2'), (select id from t where k = 's1'), 'damage', 'Torn box on arrival');
select pg_temp.as_user('b2');
set local role authenticated;
select lives_ok($$ select public.add_claim_message('f5000000-0000-4000-8000-000000000003', 'Photo attached', 'e9000000-0000-4000-8000-000000000003') $$, 'claim message');
select lives_ok($$ select public.add_claim_message('f5000000-0000-4000-8000-000000000003', 'Photo attached', 'e9000000-0000-4000-8000-000000000003') $$, 'same key again');
select is(pg_temp.n($$ select count(*)::int from public.claim_messages where body = 'Photo attached' $$), 1, 'add_claim_message: one row');
reset role;

-- admin_add_commission_schedule (finance admin with MFA)
insert into auth.users (id, email, raw_user_meta_data) values ((select id from t where k = 'fin'), 'fin-key@test.ph', '{"role":"buyer"}');
update public.profiles set role = 'admin' where id = (select id from t where k = 'fin');
insert into public.admin_roles (user_id, sub_role) values ((select id from t where k = 'fin'), 'finance');
select pg_temp.as_user('fin', 'aal2');
set local role authenticated;
select is(public.admin_add_commission_schedule(100, now() + interval '30 days', null, 'Step', 'e9000000-0000-4000-8000-000000000004'),
          public.admin_add_commission_schedule(100, now() + interval '30 days', null, 'Step', 'e9000000-0000-4000-8000-000000000004'),
  'commission schedule: the same key returns the same row');
select is(pg_temp.n($$ select count(*)::int from public.commission_schedules where note = 'Step' $$), 1, 'commission schedule: one row');
reset role;

-- submit_contact_message (service role, from the contact form)
set local role service_role;
select is(public.submit_contact_message('general', 'A', 'a@test.ph', '', 'Hello there, idempotent', repeat('d', 64), null, 'e9000000-0000-4000-8000-000000000005'),
          public.submit_contact_message('general', 'A', 'a@test.ph', '', 'Hello there, idempotent', repeat('d', 64), null, 'e9000000-0000-4000-8000-000000000005'),
  'contact message: the same key returns the same message');
reset role;
select is((select count(*)::int from public.contact_messages where message = 'Hello there, idempotent'), 1, 'contact message: one row');
select throws_ok($$ select public.submit_contact_message('general', 'A', 'a@test.ph', '', 'Hello there, no key', repeat('d', 64)) $$,
  '22023', null, 'contact message: a key is required');

select * from finish();
rollback;
