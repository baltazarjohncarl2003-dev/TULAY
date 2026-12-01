-- Security audit 2026-12-01, batch 1. The service-role reads the app makes (refund settlement, live delivery
-- quotes) must work; the buyer's Add to Cart writes (insert without user_id, update quantity) must work.
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

-- ---------------------------------------------------------------- service-role reads (lib/refunds.ts, quoteCartShipping)

set local role service_role;
select lives_ok($$ select r.amount_centavos, r.reason, r.status, r.idempotency_key from public.refunds r
  left join public.payments p on p.id = r.payment_id where r.id = gen_random_uuid() and p.provider_ref is not null $$,
  'service role reads a refund with its payment reference (settleRefund)');
select lives_ok($$ select id, group_id from public.refunds where id = gen_random_uuid() $$,
  'service role reads a refund group head (settleRefundGroup)');
select lives_ok($$ select id from public.refunds where status = 'pending' and (id = gen_random_uuid() or group_id = gen_random_uuid()) $$,
  'service role lists pending refunds of a group');
select lives_ok($$ select supplier_id, lat, lng, lalamove_service_type, line1, line2, barangay, city, province, postal_code
  from public.supplier_pickup_settings where supplier_id = any (array[gen_random_uuid()]) $$,
  'service role reads supplier pickup pins (quoteCartShipping)');
select lives_ok($$ select id, amount_centavos, expires_at from public.courier_quotes
  where buyer_id = gen_random_uuid() and supplier_id = gen_random_uuid() and address_id = gen_random_uuid()
    and carrier = 'fake' and service_type = '' and expires_at > now() order by created_at desc limit 1 $$,
  'service role reads a held courier quote (quoteCartShipping)');
select throws_ok($$ update public.refunds set status = 'succeeded' where id = gen_random_uuid() $$, '42501', null,
  'service role still cannot write refunds directly (writes go through complete_refund)');
reset role;

-- ---------------------------------------------------------------- Add to Cart (lib/actions/orders.ts addToCart)

create temp table t_ids as
select (select id from public.profiles where email = 'buyer2@tulay.test') as buyer,
       (select p.id from public.products p where p.status = 'approved' order by p.id limit 1) as product;
grant select on t_ids to authenticated;
select set_config('request.jwt.claims', json_build_object('sub', (select buyer from t_ids), 'role', 'authenticated', 'aal', 'aal1')::text, true);
set local role authenticated;
delete from public.cart_items;
select lives_ok($$ insert into public.cart_items (product_id, variant_id, quantity) select product, null, 2 from t_ids $$,
  'buyer inserts a cart line without user_id');
select lives_ok($$ update public.cart_items set quantity = 5 where product_id = (select product from t_ids) and variant_id is null $$,
  'buyer sets the quantity of an existing line');
select results_eq($$ select user_id, quantity from public.cart_items $$,
  $$ select buyer, 5 from t_ids $$, 'one line, owned by the buyer, with the new quantity');
reset role;

select * from finish();
rollback;
