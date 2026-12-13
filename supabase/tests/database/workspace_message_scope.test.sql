-- Isolated store and buyer. No dependency on seeded accounts.
begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

insert into auth.users (id, email, raw_user_meta_data) values
  ('7a000000-0000-4000-8000-000000000001', 'workspace-buyer@tulay.test', '{"role":"buyer"}'),
  ('7a000000-0000-4000-8000-000000000002', 'workspace-seller@tulay.test', '{"role":"supplier"}');

insert into public.suppliers (id, owner_id, business_name, legal_name, category_id, city, province, moq, lead_days, description, status)
values ('7a000000-0000-4000-8000-000000000003', '7a000000-0000-4000-8000-000000000002',
  'Fixture Prints', 'Fixture Prints', private.category_id('packaging'), 'Pasig', 'Metro Manila', 10, 7, 'Packaging', 'verified');
insert into public.direct_conversations (id, buyer_id, supplier_id, buyer_name, last_message_at)
values ('7a000000-0000-4000-8000-000000000004', '7a000000-0000-4000-8000-000000000001',
  '7a000000-0000-4000-8000-000000000003', 'Fixture buyer', now());
insert into public.rfqs (id, buyer_id, product, quantity, unit, idempotency_key, status)
values ('7a000000-0000-4000-8000-000000000005', '7a000000-0000-4000-8000-000000000001',
  'Mailers', 10, 'boxes', gen_random_uuid(), 'invited');
insert into public.rfq_invites (rfq_id, supplier_id, status)
values ('7a000000-0000-4000-8000-000000000005', '7a000000-0000-4000-8000-000000000003', 'invited');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"7a000000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal1"}', true);
select lives_ok($$ select public.send_direct_message('7a000000-0000-4000-8000-000000000004', null, 'Available', gen_random_uuid()) $$,
  'verified store can reply to its buyer');
select lives_ok($$ select public.send_rfq_message('7a000000-0000-4000-8000-000000000005', '7a000000-0000-4000-8000-000000000003', 'Available', gen_random_uuid()) $$,
  'verified store can reply to its invited request');

reset role;
update public.suppliers set status = 'suspended' where id = '7a000000-0000-4000-8000-000000000003';
set local role authenticated;
select throws_ok($$ select public.send_direct_message('7a000000-0000-4000-8000-000000000004', null, 'No', gen_random_uuid()) $$,
  '42501', 'Selling requires a verified store', 'suspended store cannot reply to existing direct chat');
select throws_ok($$ select public.send_rfq_message('7a000000-0000-4000-8000-000000000005', '7a000000-0000-4000-8000-000000000003', 'No', gen_random_uuid()) $$,
  '42501', 'Selling requires a verified store', 'suspended store cannot reply to existing request');

reset role;
update public.suppliers set status = 'rejected' where id = '7a000000-0000-4000-8000-000000000003';
set local role authenticated;
select throws_ok($$ select public.send_direct_message('7a000000-0000-4000-8000-000000000004', null, 'No', gen_random_uuid()) $$,
  '42501', 'Selling requires a verified store', 'rejected store cannot send direct messages');
select throws_ok($$ select public.send_rfq_message('7a000000-0000-4000-8000-000000000005', '7a000000-0000-4000-8000-000000000003', 'No', gen_random_uuid()) $$,
  '42501', 'Selling requires a verified store', 'rejected store cannot send quotation messages');

reset role;
select is((select count(*) from public.direct_messages where conversation_id = '7a000000-0000-4000-8000-000000000004'), 1::bigint, 'no extra direct messages');
select is((select count(*) from public.rfq_messages where rfq_id = '7a000000-0000-4000-8000-000000000005'), 1::bigint, 'no extra request messages');
select * from finish();
rollback;
