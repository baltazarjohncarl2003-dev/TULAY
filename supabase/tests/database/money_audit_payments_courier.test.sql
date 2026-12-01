-- Money audit 2026-12-01, batch 2. A paid event for a session the database does not know yet is not swallowed; the
-- buyer's open delivery top-up survives a second Book press and a late top-up still counts while it is owed; the
-- delivery time cannot be earlier than the booking; support can mark a courier parcel delivered; a booking stuck
-- "in progress" alerts support once.
begin;
create extension if not exists pgtap with schema extensions;
select plan(25);

update public.suppliers set status = 'suspended'; -- hide seed suppliers; rolled back at the end

insert into auth.users (id, email, raw_user_meta_data) values
  ('f6000000-0000-4000-8000-000000000001', 'mpb@test.ph', '{"role":"buyer"}'),
  ('f6000000-0000-4000-8000-000000000002', 'mps@test.ph', '{"role":"supplier"}'),
  ('f6000000-0000-4000-8000-000000000005', 'mpa@test.ph', '{"role":"buyer"}');
update public.profiles set role = 'admin' where id = 'f6000000-0000-4000-8000-000000000005';
insert into public.admin_roles (user_id, sub_role) values ('f6000000-0000-4000-8000-000000000005', 'support');
insert into public.suppliers (id, owner_id, business_name, legal_name, category_id, city, province, moq, lead_days, description, status)
values ('f7000000-0000-4000-8000-000000000001', 'f6000000-0000-4000-8000-000000000002', 'Courier Co', 'Courier Co',
  (select id from public.categories where slug = 'mailers'), 'Pasig', 'Metro Manila', 1, 7, 'x', 'verified');
insert into public.products (id, supplier_id, category_id, title, description, moq, unit, indicative_price_centavos, return_class, status, idempotency_key)
values ('f8000000-0000-4000-8000-000000000001', 'f7000000-0000-4000-8000-000000000001', (select id from public.categories where slug = 'mailers'),
  'Mailer', 'x', 1, 'pcs', 10000, 'standard', 'approved', gen_random_uuid());
insert into public.addresses (id, user_id, recipient, phone, line1, city, province, lat, lng) values
  ('f9000000-0000-4000-8000-000000000001', 'f6000000-0000-4000-8000-000000000001', 'Buyer', '09171234567', '1 St', 'Makati', 'Metro Manila', 14.5547, 121.0244);

create function pg_temp.as_user(p_id text, p_aal text default 'aal1') returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_id, 'role', 'authenticated', 'aal', p_aal)::text, true);
$$;
create function pg_temp.val(p_sql text) returns text language plpgsql security definer as $$
declare r text;
begin execute p_sql into r; return r; end $$;
create function pg_temp.run_sql(p_sql text) returns void language plpgsql security definer as $$
begin execute p_sql; end $$;
-- Buyer checks out one mailer (100.00 + 150.00 flat delivery = 25,000). p_pay = false stops before the gateway session.
create function pg_temp.checkout() returns uuid language plpgsql as $$
declare co uuid; prev text := current_setting('role');
begin
  perform set_config('role', 'authenticated', true);
  perform pg_temp.as_user('f6000000-0000-4000-8000-000000000001');
  delete from public.cart_items;
  insert into public.cart_items (product_id, quantity) values ('f8000000-0000-4000-8000-000000000001', 1);
  select s.checkout_id into co from public.start_checkout(gen_random_uuid(), 'qrph', 'f9000000-0000-4000-8000-000000000001') s;
  perform set_config('role', prev, true);
  return co;
end $$;
-- The server attaches the gateway session and the paid webhook arrives. Returns the order id.
create function pg_temp.buy() returns uuid language plpgsql as $$
declare co uuid := pg_temp.checkout(); ref text := 'mp-' || gen_random_uuid(); prev text := current_setting('role');
begin
  perform set_config('role', 'service_role', true);
  perform public.attach_payment_session('f6000000-0000-4000-8000-000000000001', co, 'fake', ref);
  perform public.confirm_payment('fake', 'evt-' || ref, ref, 25000, null, '{}');
  perform set_config('role', prev, true);
  return pg_temp.val('select id from public.orders where checkout_id = ''' || co || '''')::uuid;
end $$;
-- The supplier's booking attempt at a live price (the server calls this with the service role).
create function pg_temp.book(p_order uuid, p_quote bigint) returns jsonb language plpgsql as $$
declare prev text := current_setting('role'); res jsonb;
begin
  perform set_config('role', 'service_role', true);
  res := public.begin_courier_booking(p_order, p_quote);
  perform set_config('role', prev, true);
  return res;
end $$;
-- Buyer opens the delivery top-up payment page (checkout + gateway session p_ref). Returns the checkout id.
create function pg_temp.topup_page(p_order uuid, p_ref text) returns uuid language plpgsql as $$
declare c uuid; prev text := current_setting('role');
begin
  perform set_config('role', 'authenticated', true);
  perform pg_temp.as_user('f6000000-0000-4000-8000-000000000001');
  select s.checkout_id into c from public.start_shipping_topup_checkout(p_order, gen_random_uuid(), 'qrph') s;
  perform set_config('role', 'service_role', true);
  perform public.attach_payment_session('f6000000-0000-4000-8000-000000000001', c, 'fake', p_ref);
  perform set_config('role', prev, true);
  return c;
end $$;
create function pg_temp.paid(p_ref text, p_amount bigint, p_event text) returns text language plpgsql as $$
declare prev text := current_setting('role'); res text;
begin
  perform set_config('role', 'service_role', true);
  res := public.confirm_payment('fake', p_event, p_ref, p_amount, null, '{}');
  perform set_config('role', prev, true);
  return res;
end $$;
create function pg_temp.o(p_order uuid, p_expr text) returns text language sql as $$
  select pg_temp.val('select ' || p_expr || ' from public.orders where id = ''' || p_order || '''');
$$;
create temp table ids (k text primary key, v uuid);
grant all on ids to authenticated, service_role;
grant execute on all functions in schema pg_temp to authenticated, service_role;

-- ------------------------------------------------------------ a paid event before the session is recorded
insert into ids select 'uco', pg_temp.checkout();
select is(pg_temp.paid('ref-u', 25000, 'evt-u'), 'unknown', 'a paid event for a session we do not know yet is reported as unknown');
select is((select count(*) from public.payment_events where event_id = 'evt-u'), 0::bigint, 'and is not stored as seen');
select ok((select count(*) from public.notifications where title = 'Payment for an unknown session') > 0, 'finance is told');
create temp table told as select count(*) as n from public.notifications where title = 'Payment for an unknown session';
select is(pg_temp.paid('ref-u', 25000, 'evt-u'), 'unknown', 'the gateway''s retry is unknown again while the session is missing');
select is((select count(*) from public.notifications where title = 'Payment for an unknown session'), (select n from told), 'finance is told once per event');
set local role service_role;
select public.attach_payment_session('f6000000-0000-4000-8000-000000000001', (select v from ids where k = 'uco'), 'fake', 'ref-u');
reset role;
select is(pg_temp.paid('ref-u', 25000, 'evt-u'), 'paid', 'once the session is recorded, the same event confirms the payment');
select is(pg_temp.paid('ref-u', 25000, 'evt-u'), 'duplicate', 'and only once');

-- ------------------------------------------------------------ the supplier presses Book again at the same price
-- Buyer paid 15,000 for delivery; the live price is 22,000, so 7,000 is due.
insert into ids select 'a', pg_temp.buy();
select pg_temp.book((select v from ids where k = 'a'), 22000);
insert into ids select 'atop', pg_temp.topup_page((select v from ids where k = 'a'), 'ref-a');
select pg_temp.book((select v from ids where k = 'a'), 22000);
select is((select status::text from public.checkouts where id = (select v from ids where k = 'atop')), 'pending',
  'the buyer''s open top-up page stays valid when the price has not changed');
select is(pg_temp.paid('ref-a', 7000, 'evt-a'), 'paid', 'the buyer pays the 7,000 once');
select is(pg_temp.o((select v from ids where k = 'a'), 'shipping_due_centavos'), '0', 'and nothing more is due');
select is(pg_temp.book((select v from ids where k = 'a'), 22000) ->> 'action', 'book', 'so the supplier can book');

-- ------------------------------------------------------------ the price moved, then the buyer paid the old page
insert into ids select 'b', pg_temp.buy();
select pg_temp.book((select v from ids where k = 'b'), 22000);
insert into ids select 'btop', pg_temp.topup_page((select v from ids where k = 'b'), 'ref-b');
select pg_temp.book((select v from ids where k = 'b'), 23000); -- now 8,000 is due: the 7,000 page is stale
select is((select status::text from public.checkouts where id = (select v from ids where k = 'btop')), 'cancelled', 'a top-up for a different amount is closed');
select is(pg_temp.paid('ref-b', 7000, 'evt-b'), 'paid', 'a late 7,000 still counts while the order owes at least that much');
select is(pg_temp.o((select v from ids where k = 'b'), 'shipping_due_centavos'), '1000', 'only the remaining 1,000 is due');
select is(pg_temp.o((select v from ids where k = 'b'), 'shipping_centavos'), '22000', 'and the buyer has paid 22,000 for delivery');
select is((select coalesce(sum(credit_centavos - debit_centavos), 0) from public.ledger_entries where account = 'unmatched_payments'), 0::numeric,
  'nothing waits for a manual refund');

-- ------------------------------------------------------------ a late top-up that is no longer owed still goes to review
insert into ids select 'c', pg_temp.buy();
select pg_temp.book((select v from ids where k = 'c'), 22000);
insert into ids select 'ctop', pg_temp.topup_page((select v from ids where k = 'c'), 'ref-c');
set local role authenticated;
select pg_temp.as_user('f6000000-0000-4000-8000-000000000002');
select public.record_manual_shipment((select v from ids where k = 'c'), 'lbc', '', 'LBC-C'); -- the supplier ships on its own courier
reset role;
select is(pg_temp.paid('ref-c', 7000, 'evt-c'), 'needs_review', 'a top-up the order no longer owes is held for refund');

-- ------------------------------------------------------------ a delivered message with an old timestamp
insert into ids select 'd', pg_temp.buy();
select pg_temp.book((select v from ids where k = 'd'), 15000);
set local role service_role;
select public.record_shipment((select v from ids where k = 'd'), 'fake', 'FAKE-D00000000001', 15000, null);
select public.record_tracking_event('fake', 'trk-d1', 'FAKE-D00000000001', 'delivered', now() - interval '90 days', '', null, '{}');
reset role;
select ok(pg_temp.val('select delivered_at >= paid_at from public.orders where id = ''' || (select v from ids where k = 'd') || '''')::boolean,
  'the delivery time is never before the order was paid and booked');
insert into ids values ('dclaim', gen_random_uuid());
set local role authenticated;
select pg_temp.as_user('f6000000-0000-4000-8000-000000000001');
select lives_ok($$ select public.open_claim((select v from ids where k = 'dclaim'), (select v from ids where k = 'd'), 'damage', '{}', 'Crushed box',
  jsonb_build_array(jsonb_build_object('path', (select v from ids where k = 'd') || '/claims/' || (select v from ids where k = 'dclaim') || '/a.jpg', 'fileName', 'a.jpg'))) $$,
  'so the buyer can still report damage');
reset role;

-- ------------------------------------------------------------ the courier's delivered message never arrives
insert into ids select 'e', pg_temp.buy();
select pg_temp.book((select v from ids where k = 'e'), 15000);
set local role service_role;
select public.record_shipment((select v from ids where k = 'e'), 'fake', 'FAKE-E00000000001', 15000, null);
select public.record_tracking_event('fake', 'trk-e1', 'FAKE-E00000000001', 'picked_up', now(), '', null, '{}');
reset role;
set local role authenticated;
select pg_temp.as_user('f6000000-0000-4000-8000-000000000001');
select throws_ok($$ select public.admin_mark_delivered((select v from ids where k = 'e'), 'I got it') $$, '42501', null, 'a buyer cannot mark a courier parcel delivered');
select pg_temp.as_user('f6000000-0000-4000-8000-000000000005', 'aal2');
select is(public.admin_mark_delivered((select v from ids where k = 'e'), 'Lalamove dashboard shows it completed'), 'recorded', 'support records the delivery');
reset role;
select is(pg_temp.o((select v from ids where k = 'e'), 'status'), 'delivered', 'the order is delivered, so the payout hold starts');
set local role authenticated;
select pg_temp.as_user('f6000000-0000-4000-8000-000000000005', 'aal2');
select throws_ok($$ select public.admin_mark_delivered((select v from ids where k = 'e'), 'again') $$, '22023', null, 'a delivered order cannot be marked again');
reset role;

-- ------------------------------------------------------------ a booking stuck in progress
insert into ids select 'f', pg_temp.buy();
select pg_temp.book((select v from ids where k = 'f'), 15000); -- claimed; the server then died before recording a shipment
select pg_temp.run_sql('update public.orders set courier_booking_claimed_at = now() - interval ''20 minutes'' where id = ''' || (select v from ids where k = 'f') || '''');
select is(private.flag_stale_booking_claims(), 1, 'support is alerted about the booking stuck for 20 minutes');
select is(private.flag_stale_booking_claims(), 0, 'once');

select * from finish();
rollback;
