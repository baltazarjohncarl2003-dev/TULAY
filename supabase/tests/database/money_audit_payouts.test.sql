-- Money audit 2026-12-01, batch 1. A payout never pays more than is owed: an out-of-date payout is refused and
-- replaced, and an order with an open claim or a refund on its way is held. Every ledger transaction balances, a
-- fully refunded order returns all of its commission, and append-only money tables cannot be truncated.
begin;
create extension if not exists pgtap with schema extensions;
select plan(25);

update public.suppliers set status = 'suspended'; -- hide seed suppliers; rolled back at the end

insert into auth.users (id, email, raw_user_meta_data) values
  ('e6000000-0000-4000-8000-000000000001', 'mab@test.ph', '{"role":"buyer"}'),
  ('e6000000-0000-4000-8000-000000000002', 'mas1@test.ph', '{"role":"supplier"}'),
  ('e6000000-0000-4000-8000-000000000003', 'mas2@test.ph', '{"role":"supplier"}'),
  ('e6000000-0000-4000-8000-000000000005', 'maa@test.ph', '{"role":"buyer"}');
update public.profiles set role = 'admin' where id = 'e6000000-0000-4000-8000-000000000005';
insert into public.admin_roles (user_id, sub_role) values ('e6000000-0000-4000-8000-000000000005', 'finance');
insert into public.suppliers (id, owner_id, business_name, legal_name, category_id, city, province, moq, lead_days, description, status)
select v.id, v.owner, v.name, v.name, (select id from public.categories where slug = 'mailers'), 'Pasig', 'Metro Manila', 1, 7, 'x', 'verified'
from (values
  ('e7000000-0000-4000-8000-000000000001'::uuid, 'e6000000-0000-4000-8000-000000000002'::uuid, 'Audit Co'),
  ('e7000000-0000-4000-8000-000000000002'::uuid, 'e6000000-0000-4000-8000-000000000003'::uuid, 'Tiny Co')
) as v (id, owner, name);
-- Tiny Co ships free in Metro Manila, so its 10.00 item makes a 10.00 order.
insert into public.supplier_shipping_rates (supplier_id, zone, fee_centavos) values ('e7000000-0000-4000-8000-000000000002', 'metro_manila', 0);
insert into public.products (id, supplier_id, category_id, title, description, moq, unit, indicative_price_centavos, return_class, status, idempotency_key)
select v.id, v.sup, (select id from public.categories where slug = v.cat), v.title, 'x', 1, 'pcs', v.price, 'standard', 'approved', gen_random_uuid()
from (values
  ('e8000000-0000-4000-8000-000000000001'::uuid, 'e7000000-0000-4000-8000-000000000001'::uuid, 'mailers', 'Mailer', 10000::bigint),
  ('e8000000-0000-4000-8000-000000000002'::uuid, 'e7000000-0000-4000-8000-000000000001'::uuid, 'boxes', 'Carton', 900::bigint),
  ('e8000000-0000-4000-8000-000000000003'::uuid, 'e7000000-0000-4000-8000-000000000002'::uuid, 'mailers', 'Sticker', 1000::bigint)
) as v (id, sup, cat, title, price);
insert into public.addresses (id, user_id, recipient, phone, line1, city, province, lat, lng) values
  ('e9000000-0000-4000-8000-000000000001', 'e6000000-0000-4000-8000-000000000001', 'Buyer', '09171234567', '1 St', 'Makati', 'Metro Manila', 14.5547, 121.0244);
-- 5% commission on boxes only, for the commission remainder test.
insert into public.commission_schedules (category_id, rate_bps, starts_at, note)
values ((select id from public.categories where slug = 'boxes'), 500, now() - interval '1 day', 'test');

create function pg_temp.as_user(p_id text, p_aal text default 'aal1') returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_id, 'role', 'authenticated', 'aal', p_aal)::text, true);
$$;
create function pg_temp.val(p_sql text) returns text language plpgsql security definer as $$
declare r text;
begin execute p_sql into r; return r; end $$;
create function pg_temp.run_sql(p_sql text) returns void language plpgsql security definer as $$
begin execute p_sql; end $$;
-- Buyer puts one product in the cart, checks out (flat delivery fee, no live quote) and pays. Returns the order id.
create function pg_temp.buy(p_product uuid, p_qty integer, p_method text) returns uuid language plpgsql as $$
declare co uuid; due bigint; ref text := 'ma-' || gen_random_uuid(); prev text := current_setting('role');
begin
  perform set_config('role', 'authenticated', true);
  perform pg_temp.as_user('e6000000-0000-4000-8000-000000000001');
  delete from public.cart_items;
  insert into public.cart_items (product_id, quantity) values (p_product, p_qty);
  select s.checkout_id, s.amount_centavos into co, due
  from public.start_checkout(gen_random_uuid(), p_method::public.payment_method, 'e9000000-0000-4000-8000-000000000001') s;
  perform set_config('role', 'service_role', true);
  perform public.attach_payment_session('e6000000-0000-4000-8000-000000000001', co, 'fake', ref);
  perform public.confirm_payment('fake', 'evt-' || ref, ref, due, null, '{}');
  perform set_config('role', prev, true);
  return pg_temp.val('select id from public.orders where checkout_id = ''' || co || '''')::uuid;
end $$;
-- Supplier ships on its own courier, the buyer confirms, and the delivery is moved 8 days back (past the payout hold).
create function pg_temp.deliver(p_order uuid, p_owner text) returns void language plpgsql as $$
declare prev text := current_setting('role');
begin
  perform set_config('role', 'authenticated', true);
  perform pg_temp.as_user(p_owner);
  perform public.record_manual_shipment(p_order, 'lbc', '', 'MA-' || left(p_order::text, 8));
  perform public.mark_delivered(p_order);
  perform pg_temp.as_user('e6000000-0000-4000-8000-000000000001');
  perform public.confirm_delivery(p_order);
  perform set_config('role', prev, true);
  perform pg_temp.run_sql('update public.orders set delivered_at = now() - interval ''8 days'' where id = ''' || p_order || '''');
end $$;
-- Finance refunds part of an order; p_settle = the gateway confirmed it.
create function pg_temp.refund(p_order uuid, p_amount bigint, p_settle boolean) returns uuid language plpgsql as $$
declare prev text := current_setting('role'); rid uuid;
begin
  perform set_config('role', 'authenticated', true);
  perform pg_temp.as_user('e6000000-0000-4000-8000-000000000005', 'aal2');
  rid := public.admin_create_refund(p_order, p_amount, 'audit test refund', gen_random_uuid());
  if p_settle then
    perform set_config('role', 'service_role', true);
    perform public.complete_refund(rid, 'rf-' || rid, true);
  end if;
  perform set_config('role', prev, true);
  return rid;
end $$;
create function pg_temp.owed(p_order uuid) returns text language sql as $$
  select pg_temp.val('select coalesce(sum(credit_centavos - debit_centavos), 0) from public.ledger_entries where account = ''supplier_payable'' and order_id = ''' || p_order || '''');
$$;
create function pg_temp.ev(p_order uuid, p_claim uuid) returns jsonb language sql as $$
  select jsonb_build_array(jsonb_build_object('path', p_order || '/claims/' || p_claim || '/photo.jpg', 'fileName', 'photo.jpg'))
$$;
create temp table ids (k text primary key, v uuid);
grant all on ids to authenticated, service_role;
grant execute on all functions in schema pg_temp to authenticated, service_role;

-- ------------------------------------------------------------ a refund lands after the payout was scheduled
-- 100.00 item + 150.00 flat delivery = 25,000 by QR Ph; fee 335; the supplier is owed 24,665.
insert into ids select 'a', pg_temp.buy('e8000000-0000-4000-8000-000000000001', 1, 'qrph');
select pg_temp.deliver((select v from ids where k = 'a'), 'e6000000-0000-4000-8000-000000000002');
select is(private.schedule_payouts(), 1, 'the payout is scheduled once the 7 days have passed');
insert into ids select 'po1', id from public.payouts where status = 'scheduled';
select is((select amount_centavos from public.payouts where id = (select v from ids where k = 'po1')), 24665::bigint, 'for the 24,665 owed');
select pg_temp.refund((select v from ids where k = 'a'), 5000, true);
set local role authenticated;
select pg_temp.as_user('e6000000-0000-4000-8000-000000000005', 'aal2');
select throws_ok($$ select public.admin_release_payout((select v from ids where k = 'po1'), 'bank-1') $$, '22023', null,
  'a payout scheduled before a 5,000 refund cannot be released at the old amount');
reset role;
select is(private.schedule_payouts(), 1, 'the next run replaces it');
select is((select status::text from public.payouts where id = (select v from ids where k = 'po1')), 'cancelled', 'the old payout is cancelled, not edited');
insert into ids select 'po2', id from public.payouts where status = 'scheduled';
select is((select amount_centavos from public.payouts where id = (select v from ids where k = 'po2')), 19665::bigint, 'the new payout is for the 19,665 still owed');
set local role authenticated;
select pg_temp.as_user('e6000000-0000-4000-8000-000000000005', 'aal2');
select lives_ok($$ select public.admin_release_payout((select v from ids where k = 'po2'), 'bank-2') $$, 'the current payout is released');
reset role;
select is(pg_temp.owed((select v from ids where k = 'a')), '0', 'and the supplier is owed nothing more on the order, never less than nothing');

-- ------------------------------------------------------------ an open claim holds the order's payout
insert into ids select 'b', pg_temp.buy('e8000000-0000-4000-8000-000000000001', 1, 'qrph');
select pg_temp.deliver((select v from ids where k = 'b'), 'e6000000-0000-4000-8000-000000000002');
insert into ids values ('cb1', gen_random_uuid()), ('cb2', gen_random_uuid());
set local role authenticated;
select pg_temp.as_user('e6000000-0000-4000-8000-000000000001');
select public.open_claim((select v from ids where k = 'cb1'), (select v from ids where k = 'b'), 'return', '{}', 'Do not need it',
  pg_temp.ev((select v from ids where k = 'b'), (select v from ids where k = 'cb1')));
reset role;
select is(private.schedule_payouts(), 0, 'no payout while the claim is open');
set local role authenticated;
select pg_temp.as_user('e6000000-0000-4000-8000-000000000001');
select public.cancel_claim((select v from ids where k = 'cb1'));
reset role;
select is(private.schedule_payouts(), 1, 'the payout is scheduled once the buyer withdraws the claim');
insert into ids select 'po3', id from public.payouts where status = 'scheduled';
-- A claim opened after scheduling, before release.
set local role authenticated;
select pg_temp.as_user('e6000000-0000-4000-8000-000000000001');
select public.open_claim((select v from ids where k = 'cb2'), (select v from ids where k = 'b'), 'return', '{}', 'Changed my mind again',
  pg_temp.ev((select v from ids where k = 'b'), (select v from ids where k = 'cb2')));
select pg_temp.as_user('e6000000-0000-4000-8000-000000000005', 'aal2');
select throws_ok($$ select public.admin_release_payout((select v from ids where k = 'po3'), 'bank-3') $$, '22023', null,
  'a payout whose order now has an open claim cannot be released');
select pg_temp.as_user('e6000000-0000-4000-8000-000000000002');
select public.respond_claim((select v from ids where k = 'cb2'), false, null, null, null, 'Past our return terms');
select pg_temp.as_user('e6000000-0000-4000-8000-000000000005', 'aal2');
select lives_ok($$ select public.admin_release_payout((select v from ids where k = 'po3'), 'bank-3') $$,
  'a rejected claim does not hold the payout (a later escalation comes off the next one)');
reset role;

-- ------------------------------------------------------------ a refund on its way holds the order's payout
insert into ids select 'c', pg_temp.buy('e8000000-0000-4000-8000-000000000001', 1, 'qrph');
select pg_temp.deliver((select v from ids where k = 'c'), 'e6000000-0000-4000-8000-000000000002');
insert into ids select 'rc', pg_temp.refund((select v from ids where k = 'c'), 1000, false);
select is(private.schedule_payouts(), 0, 'no payout while a refund is still pending at the gateway');
set local role service_role;
select public.complete_refund((select v from ids where k = 'rc'), 'rf-c', true);
reset role;
select is(private.schedule_payouts(), 1, 'the payout is scheduled once the refund has settled');
select is((select amount_centavos from public.payouts where status = 'scheduled'), 23665::bigint, 'for 24,665 less the 1,000 refund');

-- ------------------------------------------------------------ a payment smaller than the gateway fee still balances
-- 10.00 by card: the fee is 3% + 15.00 = 1,530, so the supplier owes 530 and the clearing line is a credit.
insert into ids select 'd', pg_temp.buy('e8000000-0000-4000-8000-000000000003', 1, 'card');
select is((select status::text from public.orders where id = (select v from ids where k = 'd')), 'paid', 'the 10.00 card order is paid');
select is((select count(*) from (select txn_id from public.ledger_entries group by txn_id having sum(debit_centavos) <> sum(credit_centavos)) x), 0::bigint,
  'every ledger transaction balances');
select is(pg_temp.owed((select v from ids where k = 'd')), '-530', 'the supplier owes the 530 the fee exceeds the payment by');
select is((select sum(debit_centavos - credit_centavos) from public.ledger_entries where account = 'gateway_clearing' and order_id = (select v from ids where k = 'd')),
  -530::numeric, 'and the gateway side shows the same 530 short');
select lives_ok($$ set constraints all immediate $$, 'the balance check passes for everything this test has posted');
set constraints all deferred;

-- ------------------------------------------------------------ a full refund in parts returns all of the commission
-- 333 x 9.00 = 299,700 at 5% = 14,985 commission; 314,700 paid with delivery. Thirds used to leave 2 centavos behind.
insert into ids select 'e', pg_temp.buy('e8000000-0000-4000-8000-000000000002', 333, 'qrph');
select pg_temp.refund((select v from ids where k = 'e'), 100001, true);
select pg_temp.refund((select v from ids where k = 'e'), 100002, true);
select pg_temp.refund((select v from ids where k = 'e'), 114697, true);
select is((select sum(credit_centavos - debit_centavos) from public.ledger_entries where account = 'platform_revenue' and order_id = (select v from ids where k = 'e')),
  0::numeric, 'BUYSON keeps no commission on a fully refunded order');

-- ------------------------------------------------------------ append-only tables cannot be truncated
select throws_ok('truncate public.payment_events', '42501', null, 'payment events cannot be truncated');
select throws_ok('truncate public.order_status_history', '42501', null, 'order status history cannot be truncated');
select throws_ok('truncate public.payout_items', '42501', null, 'payout items cannot be truncated');

-- ------------------------------------------------------------ a one-sided transaction cannot be committed
insert into public.ledger_entries (txn_id, account, debit_centavos, credit_centavos, memo) values (gen_random_uuid(), 'gateway_clearing', 100, 0, 'one-sided');
select throws_ok($$ set constraints all immediate $$, '23514', null, 'a ledger transaction that does not balance is refused at commit');

select * from finish();
rollback;
