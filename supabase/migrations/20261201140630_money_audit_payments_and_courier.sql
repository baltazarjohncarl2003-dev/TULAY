-- Money audit 2026-12-01, batch 2: a paid event for a session we do not know yet is no longer swallowed, a buyer's
-- open delivery top-up survives the supplier pressing Book again (and a late top-up still counts while it is owed),
-- the delivery time cannot be earlier than the booking, support can mark a courier parcel delivered when the
-- courier's message never arrives, and a booking stuck "in progress" alerts support.

-- ---------------------------------------------------------------- payment webhook

create or replace function public.confirm_payment(
  p_provider text, p_event_id text, p_provider_ref text, p_amount_centavos bigint, p_fee_centavos bigint, p_payload jsonb
) returns text
language plpgsql security definer set search_path = '' as $$
declare
  pay public.payments;
  co public.checkouts;
  co_id uuid;
  fee bigint;
  txn uuid;
begin
  select checkout_id into co_id from public.payments where provider = p_provider and provider_ref = p_provider_ref;
  if co_id is null then
    -- Not stored as seen: the webhook route answers 503, and the gateway's retry confirms the payment once the
    -- session is recorded. Finance is told once per event.
    if not exists (select 1 from public.audit_log where action = 'payment.unknown' and target_table = 'payment_events' and target_id = p_event_id) then
      perform private.audit('payment.unknown', 'payment_events', p_event_id,
        jsonb_build_object('provider', p_provider, 'provider_ref', p_provider_ref, 'amount_centavos', p_amount_centavos));
      perform private.notify_admins(array['finance', 'support']::public.admin_sub_role[], 'Payment for an unknown session',
        'The gateway reported a payment of ' || private.php(coalesce(p_amount_centavos, 0))
          || ' that matches no checkout. If it does not clear by itself, check the gateway dashboard.', '/admin/payments');
    end if;
    return 'unknown';
  end if;
  -- Checkout first, then payment: the order cancel_checkout and the expiry job lock in, so they cannot deadlock with this.
  select * into co from public.checkouts where id = co_id for update;
  select * into pay from public.payments where checkout_id = co_id for update;
  insert into public.payment_events (provider, event_id, type, payload)
  values (p_provider, p_event_id, 'payment.paid', coalesce(p_payload, '{}'))
  on conflict do nothing;
  if not found then
    return 'duplicate';
  end if;
  -- A gateway can report one payment under several event ids; only the first one moves money in the ledger.
  if pay.status = 'paid' then
    return 'already_paid';
  end if;
  if pay.status = 'needs_review' then
    return 'already_needs_review';
  end if;
  fee := coalesce(p_fee_centavos, private.gateway_fee(pay.method, pay.amount_centavos));

  -- A delivery top-up paid after its checkout was closed (the price was checked again, or the payment window ran
  -- out) still counts while the order owes at least that much and has no booking: the buyer is never asked twice.
  if co.status in ('cancelled', 'expired') and co.shipping_topup and co.order_id is not null
     and p_amount_centavos = pay.amount_centavos
     and exists (select 1 from public.orders o where o.id = co.order_id and o.status not in ('pending_payment', 'cancelled')
                   and o.shipping_due_centavos >= pay.amount_centavos and o.courier_booking_claimed_at is null
                   and not exists (select 1 from public.shipments sh where sh.order_id = o.id and sh.voided_at is null)) then
    update public.checkouts set status = 'pending' where id = co.id;
    co.status := 'pending';
    perform private.audit('checkout.topup_reopened', 'checkouts', co.id::text, jsonb_build_object('order_id', co.order_id, 'amount_centavos', pay.amount_centavos));
  end if;

  if co.status <> 'pending' or p_amount_centavos is distinct from pay.amount_centavos then
    -- Close the checkout first so its orders are cancelled and its stock goes back on sale.
    perform private.release_checkout(co.id, 'cancelled', 'Payment did not match the checkout');
    update public.payments set status = 'needs_review', paid_at = now(), fee_centavos = fee where id = pay.id;
    txn := gen_random_uuid();
    perform private.post(txn, 'gateway_clearing', p_amount_centavos, 0, 'Unmatched payment', p_payment => pay.id);
    perform private.post(txn, 'unmatched_payments', 0, p_amount_centavos, 'Unmatched payment', p_payment => pay.id);
    perform private.notify_admins(array['finance', 'support']::public.admin_sub_role[], 'Payment needs review',
      'A payment did not match an open checkout and needs a refund.', '/admin/payments');
    perform private.notify(co.buyer_id, 'Payment needs review',
      'We received a payment that did not match your order. BUYSON will refund it to your original payment method.', '/buyer/orders');
    perform private.audit('payment.needs_review', 'payments', pay.id::text,
      jsonb_build_object('checkout_status', co.status, 'amount_centavos', p_amount_centavos));
    return 'needs_review';
  end if;

  update public.payments set status = 'paid', paid_at = now(), fee_centavos = fee where id = pay.id;
  perform private.confirm_checkout(co.id, pay.id, fee);
  perform private.audit('payment.paid', 'payments', pay.id::text, jsonb_build_object('fee_centavos', fee, 'event_id', p_event_id));
  return 'paid';
end $$;

create or replace function public.fail_payment(p_provider text, p_event_id text, p_provider_ref text, p_payload jsonb) returns text
language plpgsql security definer set search_path = '' as $$
declare
  pay public.payments;
  co_id uuid;
begin
  insert into public.payment_events (provider, event_id, type, payload)
  values (p_provider, p_event_id, 'payment.failed', coalesce(p_payload, '{}'))
  on conflict do nothing;
  if not found then
    return 'duplicate';
  end if;
  select checkout_id into co_id from public.payments where provider = p_provider and provider_ref = p_provider_ref;
  if co_id is null then
    return 'ignored';
  end if;
  -- Checkout first, then payment (see confirm_payment).
  perform 1 from public.checkouts where id = co_id for update;
  select * into pay from public.payments where checkout_id = co_id for update;
  if pay.status <> 'pending' then
    return 'ignored';
  end if;
  perform private.release_checkout(pay.checkout_id, 'cancelled', 'Payment failed');
  update public.payments set status = 'failed' where id = pay.id;
  perform private.audit('payment.failed', 'payments', pay.id::text, jsonb_build_object('event_id', p_event_id));
  return 'failed';
end $$;

-- ---------------------------------------------------------------- delivery top-up

create or replace function public.begin_courier_booking(p_order_id uuid, p_quote_centavos bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  o public.orders;
  held bigint;
  due bigint;
  need boolean;
  x uuid;
begin
  select * into o from public.orders where id = p_order_id for update;
  if o.id is null then
    raise exception 'Order not found' using errcode = 'P0002';
  end if;
  if o.fulfilment_mode <> 'courier' then
    raise exception 'This order is not delivered by courier' using errcode = '22023';
  end if;
  -- Lalamove does not collect COD here, and shipping_held would count unpaid shipping as paid.
  if o.payment_option = 'cod' then
    raise exception 'Cash on delivery orders cannot be booked on Lalamove yet. Ship with your own courier.' using errcode = '22023';
  end if;
  perform private.check_ready(o);
  if exists (select 1 from public.shipments where order_id = o.id and voided_at is null) then
    raise exception 'A courier is already booked for this order' using errcode = '22023';
  end if;
  if o.courier_booking_claimed_at is not null then
    raise exception 'A booking is already in progress for this order' using errcode = '22023';
  end if;
  if p_quote_centavos is null or p_quote_centavos <= 0 then
    raise exception 'Invalid delivery price' using errcode = '22023';
  end if;
  held := private.shipping_held(o);
  due := p_quote_centavos - held;
  need := due >= greatest(coalesce(private.setting_int('courier_topup_min_centavos'), 0), 1); -- a smaller rise is absorbed by the supplier
  -- An open top-up payment for exactly the difference still owed stays open: the buyer may be on the payment page
  -- right now. Any other open top-up is stale and is closed, so the buyer pays only the current difference.
  for x in select id from public.checkouts where order_id = o.id and shipping_topup and status = 'pending'
             and not (need and total_centavos = due) for update loop
    perform private.release_checkout(x, 'cancelled', 'Delivery price no longer owed');
  end loop;
  if need then
    update public.orders set shipping_due_centavos = due where id = o.id;
    perform private.notify(o.buyer_id, 'Delivery price changed', o.ref || ': delivery now costs ' || private.php(p_quote_centavos)
      || '. Please pay the ' || private.php(due) || ' difference so the supplier can book the pickup.',
      '/buyer/orders/' || o.id);
    perform private.audit('order.shipping_topup_due', 'orders', o.id::text,
      jsonb_build_object('quote_centavos', p_quote_centavos, 'held_centavos', held, 'due_centavos', due));
    return jsonb_build_object('action', 'topup', 'due_centavos', due);
  end if;
  update public.orders set courier_booking_claimed_at = now(), shipping_due_centavos = 0 where id = o.id;
  return jsonb_build_object('action', 'book', 'held_centavos', held);
end $$;

-- ---------------------------------------------------------------- delivery time

-- Same as before except where marked: the delivery time is the courier's, but never before the booking was made and
-- never in the future. It starts the payout hold and the buyer's report windows, so a wrong timestamp must not move them.
create or replace function private.apply_tracking_event(
  p_shipment_id uuid, p_event_id text, p_status public.shipment_status, p_occurred_at timestamptz, p_note text,
  p_cod_collected_centavos bigint, p_payload jsonb
) returns text
language plpgsql security definer set search_path = '' as $$
declare
  sh public.shipments;
  o public.orders;
  res public.stock_reservations;
  at timestamptz := coalesce(p_occurred_at, now());
  rid uuid;
begin
  select * into sh from public.shipments where id = p_shipment_id for update;
  insert into public.tracking_events (shipment_id, carrier, event_id, status, note, occurred_at, payload)
  values (sh.id, sh.carrier, p_event_id, p_status, left(coalesce(p_note, ''), 500), at, coalesce(p_payload, '{}'))
  on conflict do nothing;
  if not found then
    return 'duplicate';
  end if;
  -- An older event arriving late is kept for the history but does not move the shipment status back.
  if not exists (select 1 from public.tracking_events where shipment_id = sh.id and occurred_at > at) then
    update public.shipments set status = p_status where id = sh.id;
  end if;
  select * into o from public.orders where id = sh.order_id for update;

  if p_status in ('picked_up', 'in_transit', 'out_for_delivery') and o.status in ('paid', 'confirmed', 'in_production') then
    perform private.set_order_status(o.id, 'shipped', 'Picked up by the courier');
    perform private.notify(o.buyer_id, 'On the way', o.ref || ' was picked up by the courier.', '/buyer/orders/' || o.id);
  elsif p_status = 'delivered' and o.status not in ('delivered', 'completed', 'cancelled') then
    perform private.deliver(o.id, least(now(), greatest(at, sh.created_at)), 'Delivered by the courier'); -- clamped (audit 2026-12-01)
    if coalesce(p_cod_collected_centavos, 0) > 0 then
      insert into public.cod_remittances (order_id, amount_centavos) values (o.id, p_cod_collected_centavos) on conflict do nothing;
    end if;
    perform private.notify(o.buyer_id, 'Delivered', o.ref || ' was delivered.', '/buyer/orders/' || o.id);
  elsif p_status = 'failed_attempt' and o.status = 'shipped' then
    perform private.notify(o.buyer_id, 'Delivery attempt failed',
      o.ref || ': the courier could not deliver. ' || coalesce(nullif(p_note, ''), 'They will try again.'), '/buyer/orders/' || o.id);
    perform private.notify(s.owner_id, 'Delivery attempt failed',
      o.ref || ': ' || coalesce(nullif(p_note, ''), 'the courier could not deliver') || '. Contact the buyer if needed.', '/supplier/orders/' || o.id)
    from public.suppliers s where s.id = o.supplier_id;
  elsif p_status = 'returned' and o.status not in ('delivered', 'completed', 'cancelled') then
    -- Refused or undeliverable. Custom goods cannot be resold, so their online payment / COD downpayment is kept;
    -- stock items go back on sale and what the buyer paid online is refunded. Commission is reversed either way.
    perform private.set_order_status(o.id, 'cancelled', 'Returned to the supplier: ' || coalesce(nullif(p_note, ''), 'delivery failed'));
    if o.payment_option = 'cod' then
      update public.orders set refused_at = now() where id = o.id;
    end if;
    for res in select * from public.stock_reservations where order_id = o.id and status = 'converted' for update loop
      perform private.return_stock(res);
      update public.stock_reservations set status = 'released' where id = res.id;
    end loop;
    perform private.reverse_commission(o.id, 'Commission reversed: returned');
    if not private.is_custom(o.id) then
      rid := private.create_order_refund(o,
        (o.paid_online_centavos - coalesce((select sum(amount_centavos) from public.refunds where order_id = o.id and status <> 'failed'), 0))::bigint,
        'Parcel returned to the supplier', null);
    end if;
    perform private.notify(o.buyer_id, 'Delivery failed',
      o.ref || ' was returned to the supplier.' || case when rid is not null then ' Your online payment will be refunded.' else '' end,
      '/buyer/orders/' || o.id);
    perform private.notify(s.owner_id, 'Parcel returned', o.ref || ' is coming back to you.', '/supplier/orders/' || o.id)
    from public.suppliers s where s.id = o.supplier_id;
    perform private.notify_support('Parcel returned', o.ref || ' was returned to the supplier.', '/admin/shipments');
  end if;
  return case when rid is not null then 'refund:' || rid else 'recorded' end;
end $$;

-- ---------------------------------------------------------------- support: the courier's "delivered" never arrived

-- A courier-booked order moves only with the courier's messages. If the delivered message is lost, the order would
-- stay "shipped" and the supplier would never be paid. Support checks the courier dashboard and records it here.
create function public.admin_mark_delivered(p_order_id uuid, p_note text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  sh public.shipments;
  note text := btrim(coalesce(p_note, ''));
  res text;
begin
  if not public.has_admin_role('support') then
    raise exception 'Support role with MFA required' using errcode = '42501';
  end if;
  if char_length(note) < 3 then
    raise exception 'Say how you know it was delivered' using errcode = '22023';
  end if;
  select * into sh from public.shipments where order_id = p_order_id and not manual and voided_at is null for update;
  if sh.id is null then
    raise exception 'This order has no courier booking' using errcode = 'P0002';
  end if;
  if not exists (select 1 from public.orders where id = p_order_id and status in ('paid', 'confirmed', 'in_production', 'shipped')) then
    raise exception 'Only an order that is not delivered yet can be marked delivered' using errcode = '22023';
  end if;
  res := private.apply_tracking_event(sh.id, 'support-delivered-' || sh.id, 'delivered', now(), left(note, 500), null,
    jsonb_build_object('by_support', auth.uid()));
  perform private.audit('shipment.delivered_by_support', 'shipments', sh.id::text,
    jsonb_build_object('order_id', p_order_id, 'note', left(note, 500), 'result', res));
  return res;
end $$;
revoke execute on function public.admin_mark_delivered(uuid, text) from public, anon;
grant execute on function public.admin_mark_delivered(uuid, text) to authenticated;

-- ---------------------------------------------------------------- a booking stuck "in progress"

-- bookShipment flags support when a booking result is unknown. If the server dies between the courier's answer and
-- recording it, nobody is told and the claim blocks the order. This job tells support once per stuck claim.
insert into public.platform_settings (key, value, description) values
  ('courier_claim_stale_minutes', '15', 'Minutes a courier booking may stay in progress without a recorded shipment before support is alerted.');

create index orders_booking_claim_idx on public.orders (courier_booking_claimed_at) where courier_booking_claimed_at is not null;

create function private.flag_stale_booking_claims() returns integer
language plpgsql security definer set search_path = '' as $$
declare
  o record;
  n integer := 0;
  mins integer := coalesce(private.setting_int('courier_claim_stale_minutes'), 15);
begin
  for o in
    select x.id, x.ref from public.orders x
    where x.courier_booking_claimed_at < now() - make_interval(mins => mins)
      and not exists (select 1 from public.shipments s where s.order_id = x.id and s.voided_at is null)
      and not exists (select 1 from public.audit_log a where a.action = 'courier.issue' and a.target_table = 'orders'
                        and a.target_id = x.id::text and a.created_at >= x.courier_booking_claimed_at)
  loop
    perform public.flag_courier_issue(null, null, o.id, o.ref || ': a courier booking has been in progress for more than ' || mins
      || ' minutes with no shipment recorded. Check the courier dashboard, then record the booking or release the booking claim from the admin order page.');
    n := n + 1;
  end loop;
  return n;
end $$;
select cron.schedule('tulay-flag-stale-bookings', '*/10 * * * *', 'select private.flag_stale_booking_claims()');

revoke execute on all functions in schema private from public, anon, authenticated;
