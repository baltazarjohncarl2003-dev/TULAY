-- Money audit 2026-12-01, batch 1: a payout never pays more than the supplier is owed, every ledger transaction
-- balances, a fully refunded order gives back all of its commission, and append-only tables cannot be truncated.

-- ---------------------------------------------------------------- payouts

-- An order's payout waits while a claim can still end in a refund, or a refund is on its way. A rejected claim does
-- not hold it: if the buyer escalates later and wins, the refund comes off the next payout like any later claim.
create function private.payout_hold(p_order_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.claims c where c.order_id = p_order_id
                   and c.status in ('open', 'escalated', 'awaiting_return', 'refund_pending'))
      or exists (select 1 from public.refunds r where r.order_id = p_order_id and r.status = 'pending');
$$;

-- A scheduled payout is current while every item still equals what the ledger owes for its order and no order is on hold.
create function private.payout_is_current(p_payout_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select not exists (
    select 1 from public.payout_items i
    where i.payout_id = p_payout_id
      and (private.payout_hold(i.order_id)
           or i.amount_centavos <> coalesce((select sum(e.credit_centavos - e.debit_centavos) from public.ledger_entries e
                                              where e.order_id = i.order_id and e.account = 'supplier_payable'), 0)));
$$;

create or replace function private.schedule_payouts() returns integer
language plpgsql security definer set search_path = '' as $$
declare
  sup uuid;
  amount bigint;
  pid uuid;
  made integer := 0;
  stale public.payouts;
  delay integer := coalesce(private.setting_int('payout_delay_days'), 7);
begin
  -- One run at a time: two runs side by side would each schedule the same orders.
  if not pg_try_advisory_xact_lock(hashtext('tulay-schedule-payouts')) then
    return 0;
  end if;
  -- payout_items is append-only, so an out-of-date payout is cancelled here and its orders are scheduled again below
  -- (at once when only the amount changed, later when an order is on hold).
  for stale in select * from public.payouts where status = 'scheduled' for update loop
    if not private.payout_is_current(stale.id) then
      update public.payouts set status = 'cancelled' where id = stale.id;
      perform private.audit('payout.cancel', 'payouts', stale.id::text,
        jsonb_build_object('amount_centavos', stale.amount_centavos, 'reason', 'out of date'));
      perform private.notify_admins(array['finance']::public.admin_sub_role[], 'Payout replaced',
        stale.ref || ' was out of date (a refund or a claim changed what is owed) and was cancelled. Do not send it.', '/admin/payouts');
      perform private.notify_supplier(stale.supplier_id, 'Payout replaced',
        stale.ref || ' was cancelled because a refund or a claim changed what you are owed. A new payout is scheduled once it is settled.',
        '/supplier/payouts');
    end if;
  end loop;

  for sup in select distinct supplier_id from public.orders where paid_at is not null loop
    create temp table if not exists due (order_id uuid, balance bigint) on commit drop;
    truncate due;
    insert into due
    select o.id, b.balance
    from public.orders o
    cross join lateral (
      select coalesce(sum(e.credit_centavos - e.debit_centavos), 0) as balance
      from public.ledger_entries e where e.order_id = o.id and e.account = 'supplier_payable'
    ) b
    where o.supplier_id = sup and b.balance <> 0
      and not private.payout_hold(o.id)
      and not exists (select 1 from public.payout_items pi join public.payouts p on p.id = pi.payout_id
                      where pi.order_id = o.id and p.status = 'scheduled')
      and (
        (o.status in ('delivered', 'completed') and o.delivered_at <= now() - make_interval(days => delay))
        or exists (select 1 from public.payout_items pi where pi.order_id = o.id) -- carried balance
        or (o.status = 'cancelled' and b.balance < 0) -- gateway fee kept on a refunded cancellation
        or (o.status = 'cancelled' and b.balance > 0 and private.is_custom(o.id) -- refused custom goods: the supplier keeps the payment
            and exists (select 1 from public.shipments s join public.tracking_events te on te.shipment_id = s.id
                        where s.order_id = o.id and te.status = 'returned' and te.occurred_at <= now() - make_interval(days => delay)))
      );
    select coalesce(sum(balance), 0) into amount from due;
    if amount > 0 then
      insert into public.payouts (supplier_id, amount_centavos) values (sup, amount) returning id into pid;
      insert into public.payout_items (payout_id, order_id, amount_centavos) select pid, order_id, balance from due;
      perform private.notify_supplier(sup, 'Payout scheduled', private.php(amount) || ' is scheduled for release.', '/supplier/payouts');
      perform private.notify_admins(array['finance']::public.admin_sub_role[], 'Payout to release',
        private.php(amount) || ' is scheduled for a supplier.', '/admin/payouts');
      made := made + 1;
    end if;
  end loop;
  return made;
end $$;

create or replace function public.admin_release_payout(p_payout_id uuid, p_provider_ref text default '') returns void
language plpgsql security definer set search_path = '' as $$
declare
  po public.payouts;
  it record;
  txn uuid := gen_random_uuid();
begin
  if not public.has_admin_role('finance') then
    raise exception 'Finance role with MFA required' using errcode = '42501';
  end if;
  select * into po from public.payouts where id = p_payout_id for update;
  if po.id is null then
    raise exception 'Payout not found' using errcode = 'P0002';
  end if;
  if po.status = 'cancelled' then
    raise exception 'This payout was cancelled and replaced. Do not send it.' using errcode = '22023';
  end if;
  if po.status <> 'scheduled' then
    raise exception 'This payout was already released' using errcode = '22023';
  end if;
  -- Refunds lock the order before they are created and before they post, so what is checked here cannot change under it.
  perform 1 from public.orders o join public.payout_items i on i.order_id = o.id where i.payout_id = po.id order by o.id for update of o;
  if not private.payout_is_current(po.id) then
    raise exception 'This payout is out of date: a refund or an open claim changed what the supplier is owed. Do not send it. It is replaced within the hour.'
      using errcode = '22023';
  end if;
  for it in select * from public.payout_items where payout_id = po.id loop
    perform private.post(txn, 'supplier_payable', greatest(it.amount_centavos, 0), greatest(-it.amount_centavos, 0),
      'Payout ' || po.ref, po.supplier_id, it.order_id, p_payout => po.id);
  end loop;
  perform private.post(txn, 'gateway_clearing', 0, po.amount_centavos, 'Payout ' || po.ref, po.supplier_id, p_payout => po.id);
  update public.payouts set status = 'released', released_at = now(), released_by = auth.uid(),
    provider_ref = btrim(coalesce(p_provider_ref, '')) where id = po.id;
  perform private.notify(s.owner_id, 'Payout released', po.ref || ' has been released to you.', '/supplier/payouts')
  from public.suppliers s where s.id = po.supplier_id;
  perform private.audit('payout.release', 'payouts', po.id::text, jsonb_build_object('amount_centavos', po.amount_centavos));
end $$;

-- ---------------------------------------------------------------- ledger: every transaction balances

-- A gateway fee above the payment (a tiny card payment) used to drop the clearing line and leave a one-sided
-- transaction. The clearing line is now a credit in that case, like the supplier line already was.
create or replace function private.post_order_paid(p_order public.orders, p_paid bigint, p_fee bigint, p_payment uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  txn uuid := gen_random_uuid();
  net bigint := p_paid - p_fee - p_order.commission_centavos;
begin
  perform private.post(txn, 'gateway_clearing', greatest(p_paid - p_fee, 0), greatest(p_fee - p_paid, 0), 'Order paid',
    p_order.supplier_id, p_order.id, p_payment);
  perform private.post(txn, 'platform_revenue', 0, p_order.commission_centavos, 'Commission', p_order.supplier_id, p_order.id, p_payment);
  perform private.post(txn, 'supplier_payable', greatest(-net, 0), greatest(net, 0),
    case when p_fee > 0 then 'Order paid, less gateway fee' else 'Order paid' end, p_order.supplier_id, p_order.id, p_payment);
end $$;

-- Checked when the database transaction commits, so a function may post its lines one by one.
create index ledger_entries_txn_idx on public.ledger_entries (txn_id);
create function private.check_txn_balanced() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  d bigint;
  c bigint;
begin
  select coalesce(sum(debit_centavos), 0), coalesce(sum(credit_centavos), 0) into d, c
  from public.ledger_entries where txn_id = new.txn_id;
  if d <> c then
    raise exception 'Ledger transaction % does not balance: debits % against credits %', new.txn_id, d, c using errcode = '23514';
  end if;
  return null;
end $$;
create constraint trigger ledger_entries_txn_balanced after insert on public.ledger_entries
  deferrable initially deferred for each row execute function private.check_txn_balanced();

-- ---------------------------------------------------------------- refunds: the last part returns the commission left

create or replace function public.complete_refund(p_refund_id uuid, p_provider_refund_ref text, p_success boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  rf public.refunds;
  o public.orders;
  comm bigint;
  left_c bigint;
  cl uuid;
  txn uuid := gen_random_uuid();
begin
  select * into rf from public.refunds where id = p_refund_id for update;
  if rf.id is null then
    raise exception 'Refund not found' using errcode = 'P0002';
  end if;
  if rf.status <> 'pending' then
    return;
  end if;
  update public.refunds set status = case when p_success then 'succeeded' else 'failed' end::public.refund_status,
    provider_refund_ref = p_provider_refund_ref, completed_at = now()
  where id = rf.id;
  if not p_success then
    perform private.notify_admins(array['finance']::public.admin_sub_role[], 'Refund failed',
      'The gateway refused a refund of ' || private.php(rf.amount_centavos) || '. Send it again from Payments.', '/admin/payments');
    perform private.audit('refund.failed', 'refunds', rf.id::text);
    return;
  end if;
  if rf.order_id is null then
    perform private.post(txn, 'unmatched_payments', rf.amount_centavos, 0, 'Unmatched payment refunded', p_payment => rf.payment_id, p_refund => rf.id);
    perform private.post(txn, 'gateway_clearing', 0, rf.amount_centavos, 'Unmatched payment refunded', p_payment => rf.payment_id, p_refund => rf.id);
  else
    -- Locked so a payout being released at the same moment sees either the old balance or the new one, never half.
    select * into o from public.orders where id = rf.order_id for update;
    select coalesce(sum(credit_centavos - debit_centavos), 0) into left_c
    from public.ledger_entries where order_id = o.id and account = 'platform_revenue';
    comm := case when rf.shipping_adjustment then 0
      else least(left_c, case when o.paid_online_centavos > 0 then (o.commission_centavos * rf.amount_centavos) / o.paid_online_centavos else 0 end) end;
    -- Each part rounds its share down; the part that completes a full refund returns whatever commission is left.
    if not rf.shipping_adjustment
       and (select coalesce(sum(amount_centavos), 0) from public.refunds where order_id = o.id and status = 'succeeded') >= o.paid_online_centavos then
      comm := left_c;
    end if;
    perform private.post(txn, 'supplier_payable', rf.amount_centavos - comm, 0, 'Refund', o.supplier_id, o.id, rf.payment_id, rf.id);
    perform private.post(txn, 'platform_revenue', comm, 0, 'Commission returned', o.supplier_id, o.id, rf.payment_id, rf.id);
    perform private.post(txn, 'gateway_clearing', 0, rf.amount_centavos, 'Refund', o.supplier_id, o.id, rf.payment_id, rf.id);
    perform private.notify(o.buyer_id, 'Refund sent', o.ref || ': ' || private.php(rf.amount_centavos)
      || ' is on its way to your original payment method.', '/buyer/orders/' || o.id);
    for cl in select id from public.claims where online_refund_id = coalesce(rf.group_id, rf.id) loop
      perform private.try_resolve_claim(cl);
    end loop;
  end if;
  perform private.audit('refund.succeeded', 'refunds', rf.id::text, jsonb_build_object('amount_centavos', rf.amount_centavos));
end $$;

-- ---------------------------------------------------------------- append-only tables cannot be truncated either

-- Only ledger_entries and audit_log had this guard. Every table that forbids update and delete now forbids truncate.
do $$
declare t text;
begin
  for t in
    select distinct c.relname
    from pg_trigger g
    join pg_class c on c.oid = g.tgrelid
    join pg_namespace n on n.oid = c.relnamespace
    join pg_proc p on p.oid = g.tgfoid
    where n.nspname = 'public' and p.proname = 'forbid_change' and not g.tgisinternal
      and not exists (select 1 from pg_trigger g2 join pg_proc p2 on p2.oid = g2.tgfoid
                      where g2.tgrelid = c.oid and p2.proname = 'forbid_change' and g2.tgtype & 32 = 32)
  loop
    execute format('create trigger %I before truncate on public.%I for each statement execute function private.forbid_change()',
      t || '_no_truncate', t);
  end loop;
end $$;

revoke execute on all functions in schema private from public, anon, authenticated;
