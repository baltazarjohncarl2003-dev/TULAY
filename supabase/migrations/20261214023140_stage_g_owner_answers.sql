-- Stage G: the owner's answers of 2026-12-14 to the UI audit questions (docs/ui-audit/feature-decisions.md).

-- ================================================================ Q1: payouts follow the provider's release schedule

-- Until PayMongo is connected, the 7-day hold stays the default. Finance may release earlier only by recording the
-- payment provider's release reference or date; it is kept on the payout and in the audit log.
alter table public.payouts add column early_release_note text not null default ''
  check (char_length(early_release_note) <= 300);

drop function public.admin_release_payout(uuid, text);
create function public.admin_release_payout(p_payout_id uuid, p_provider_ref text default '', p_early_note text default '')
returns void
language plpgsql security definer set search_path = '' as $$
declare
  po public.payouts;
  it record;
  txn uuid := gen_random_uuid();
  early boolean;
  note text := btrim(coalesce(p_early_note, ''));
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
  early := po.scheduled_at > now();
  if early and char_length(note) < 5 then
    raise exception 'This payout is scheduled for %. Releasing it earlier needs the payment provider''s release reference or date.',
      to_char(po.scheduled_at at time zone 'Asia/Manila', 'YYYY-MM-DD') using errcode = '22023';
  end if;
  if char_length(note) > 300 then
    raise exception 'Keep the early-release note under 300 characters' using errcode = '22023';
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
    provider_ref = btrim(coalesce(p_provider_ref, '')), early_release_note = case when early then note else '' end
  where id = po.id;
  perform private.notify(s.owner_id, 'Payout released', po.ref || ' has been released to you.', '/supplier/payouts')
  from public.suppliers s where s.id = po.supplier_id;
  perform private.audit('payout.release', 'payouts', po.id::text,
    jsonb_build_object('amount_centavos', po.amount_centavos, 'early', early, 'early_note', case when early then note else '' end));
end $$;

revoke execute on function public.admin_release_payout(uuid, text, text) from public, anon;
grant execute on function public.admin_release_payout(uuid, text, text) to authenticated;

-- ================================================================ Q6: downpayments on posted-request quotes

-- The supplier's quote names the downpayment; the buyer pays it at selection and the balance before shipment,
-- the same split order chat deals use. 100 = full payment at selection (every quote sent before this change).
alter table public.quotes add column downpayment_percent integer not null default 100
  check (downpayment_percent between 0 and 100);

drop function public.submit_quote(uuid, uuid, integer, bigint, bigint, bigint, bigint, integer, date, text, text,
  public.delivery_terms, public.bir_invoice, jsonb);
create function public.submit_quote(
  p_rfq_id uuid,
  p_idempotency_key uuid,
  p_quantity integer,
  p_unit_price_centavos bigint,
  p_setup_fee_centavos bigint,
  p_shipping_fee_centavos bigint,
  p_tax_centavos bigint,
  p_lead_days integer,
  p_valid_until date,
  p_payment_terms text,
  p_notes text,
  p_delivery_terms public.delivery_terms,
  p_bir_invoice public.bir_invoice,
  p_price_tiers jsonb default '[]',
  p_downpayment_percent integer default 100
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  sid uuid := private.require_verified_supplier();
  inv public.invite_status;
  r public.rfqs;
  q_id uuid;
  rev integer;
begin
  if p_idempotency_key is null then
    raise exception 'Idempotency key required' using errcode = '22023';
  end if;
  select id into q_id from public.quotes where supplier_id = sid and idempotency_key = p_idempotency_key;
  if q_id is not null then
    return q_id;
  end if;
  if p_downpayment_percent is null or p_downpayment_percent not between 1 and 100 then
    raise exception 'The downpayment is 1 to 100 percent of the total' using errcode = '22023';
  end if;

  select * into r from public.rfqs where id = p_rfq_id for update;
  select status into inv from public.rfq_invites where rfq_id = p_rfq_id and supplier_id = sid for update;
  if r.id is null or inv is null then
    raise exception 'Invitation not found' using errcode = 'P0002';
  end if;
  if inv = 'declined' then
    raise exception 'You declined this invitation' using errcode = '22023';
  end if;
  if r.status not in ('invited', 'quoting') then
    raise exception 'This request is not accepting quotes' using errcode = '22023';
  end if;
  if p_valid_until is null or p_valid_until < private.manila_today() then
    raise exception 'Valid-until must be today or later' using errcode = '22023';
  end if;

  select coalesce(max(revision), 0) + 1 into rev from public.quotes where rfq_id = p_rfq_id and supplier_id = sid;
  insert into public.quotes (rfq_id, supplier_id, revision, quantity, unit_price_centavos, setup_fee_centavos, shipping_fee_centavos,
    tax_centavos, lead_days, valid_until, payment_terms, notes, delivery_terms, bir_invoice, price_tiers, idempotency_key, created_by,
    downpayment_percent)
  values (p_rfq_id, sid, rev, p_quantity, p_unit_price_centavos, p_setup_fee_centavos, p_shipping_fee_centavos,
    p_tax_centavos, p_lead_days, p_valid_until, btrim(coalesce(p_payment_terms, '')), btrim(coalesce(p_notes, '')),
    p_delivery_terms, p_bir_invoice, private.clean_tiers(p_price_tiers, p_quantity), p_idempotency_key, auth.uid(),
    p_downpayment_percent)
  returning id into q_id;

  if inv = 'invited' then
    update public.rfq_invites set status = 'accepted', responded_at = now() where rfq_id = p_rfq_id and supplier_id = sid;
  end if;
  if r.status = 'invited' then
    perform private.set_rfq_status(p_rfq_id, 'invited', 'quoting');
  end if;
  perform private.notify(r.buyer_id, case when rev = 1 then 'New quotation' else 'Revised quotation' end,
    (select business_name from public.suppliers where id = sid) || ' sent a quote for ' || r.ref || '.', '/buyer/rfqs/' || r.id);
  perform private.audit('quote.submit', 'quotes', q_id::text,
    jsonb_build_object('rfq_id', p_rfq_id, 'revision', rev, 'downpayment_percent', p_downpayment_percent));
  return q_id;
end $$;

revoke execute on function public.submit_quote(uuid, uuid, integer, bigint, bigint, bigint, bigint, integer, date, text, text,
  public.delivery_terms, public.bir_invoice, jsonb, integer) from public, anon;
grant execute on function public.submit_quote(uuid, uuid, integer, bigint, bigint, bigint, bigint, integer, date, text, text,
  public.delivery_terms, public.bir_invoice, jsonb, integer) to authenticated;

-- Buyer pays for a selected deal: the quote's downpayment now (a split order), or the full amount when it is 100%.
create or replace function public.start_selection_checkout(
  p_selection_id uuid, p_idempotency_key uuid, p_method public.payment_method, p_address_id uuid
) returns table (checkout_id uuid, amount_centavos bigint)
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_user();
  sel public.selections;
  r public.rfqs;
  q public.quotes;
  o public.offers;
  co public.checkouts;
  qty integer;
  unit bigint;
  total bigint;
  down bigint;
  split boolean;
  due bigint;
  mode public.fulfilment_mode;
begin
  if p_idempotency_key is null then
    raise exception 'Idempotency key required' using errcode = '22023';
  end if;
  select * into co from public.checkouts c where c.buyer_id = uid and c.idempotency_key = p_idempotency_key;
  if co.id is not null then
    return query select co.id, co.total_centavos;
    return;
  end if;
  select * into sel from public.selections where id = p_selection_id and buyer_id = uid for update;
  if sel.id is null then
    raise exception 'Deal not found' using errcode = 'P0002';
  end if;
  if exists (select 1 from public.checkouts c where c.selection_id = sel.id and c.status in ('pending', 'paid', 'needs_review')) then
    raise exception 'This deal already has a checkout' using errcode = '22023';
  end if;
  if not exists (select 1 from public.suppliers where id = sel.supplier_id and status = 'verified') then
    raise exception 'This supplier cannot take orders right now' using errcode = '22023';
  end if;
  select * into r from public.rfqs where id = sel.rfq_id;
  select * into q from public.quotes where id = sel.quote_id;
  mode := case q.delivery_terms when 'buyer_pickup' then 'buyer_pickup' when 'third_party_freight' then 'freight'
               else 'supplier_delivery' end;
  if sel.offer_id is not null then
    select * into o from public.offers where id = sel.offer_id;
    qty := o.quantity;
    unit := o.unit_price_centavos;
  else
    qty := q.quantity;
    unit := coalesce((
      select (t ->> 'unitPriceCentavos')::bigint from jsonb_array_elements(q.price_tiers) t
      where (t ->> 'minQty')::integer <= qty order by (t ->> 'minQty')::integer desc limit 1
    ), q.unit_price_centavos);
  end if;

  insert into public.checkouts (buyer_id, method, total_centavos, selection_id, idempotency_key, expires_at)
  values (uid, p_method, sel.amount_centavos, sel.id, p_idempotency_key,
    now() + make_interval(mins => coalesce(private.setting_int('checkout_ttl_minutes'), 15)))
  returning * into co;
  total := private.create_orders(co.id, uid, jsonb_build_array(jsonb_build_object(
      'supplierId', sel.supplier_id, 'productId', '', 'variantId', '', 'title', r.product, 'variantName', '',
      'unit', r.unit, 'quantity', qty, 'unitPrice', unit, 'bps', public.commission_rate_bps(r.category_id, now()),
      'returnClass', 'custom')),
    sel.amount_centavos - unit * qty, 0, mode, private.ship_to(p_address_id, uid, mode <> 'buyer_pickup'), 'online');
  if total <> sel.amount_centavos then
    raise exception 'Deal amount mismatch' using errcode = 'XX000';
  end if;
  down := private.bps_of(total, coalesce(q.downpayment_percent, 100) * 100);
  split := down > 0 and down < total;
  due := case when split then down else total end;
  if split then
    -- create_orders knows online and COD only; a split order is online with the downpayment due first.
    update public.orders x set payment_option = 'split', downpayment_centavos = down where x.checkout_id = co.id;
  end if;
  perform private.finish_checkout(co.id, p_method, due);
  perform private.audit('checkout.start', 'checkouts', co.id::text,
    jsonb_build_object('selection_id', sel.id, 'due_centavos', due, 'total_centavos', total, 'split', split));
  return query select co.id, due;
end $$;

-- ================================================================ Q8: admins see basic details, super admins everything

-- People's personal details (name, email, mobile) are for super admins, plus support, whose work is contacting
-- users. Verifiers and finance keep business-level details: supplier rows, documents for verifiers, orders and money.
drop policy "profiles: admins read all" on public.profiles;
create policy "profiles: support and super admins read all" on public.profiles for select to authenticated
  using ((select public.has_admin_role('support')));

-- ================================================================ Q2: buyer requests scanned automatically, no manual review

-- A submitted request (under_review) is scanned by the server right after it is saved: the banned-terms list
-- (also enforced by the rfqs_reject_banned trigger) and BUYSON AI. Clean: it goes live at once and opted-in
-- matching suppliers are invited. Flagged: it goes back to the buyer (needs_information) with the reason.
-- Only the server (service role) can call this; buyers and admins cannot skip the scan.
create function public.system_review_rfq(p_rfq_id uuid, p_flagged boolean, p_reason text default '') returns text
language plpgsql security definer set search_path = '' as $$
declare
  r public.rfqs;
  reason text := left(btrim(coalesce(p_reason, '')), 500);
  auto_max integer := coalesce(private.setting_int('rfq_auto_invite_max'), 0);
  invited integer := 0;
  s record;
begin
  select * into r from public.rfqs where id = p_rfq_id for update;
  if r.id is null then
    raise exception 'Request not found' using errcode = 'P0002';
  end if;
  if r.status <> 'under_review' then
    return r.status::text; -- already decided (a retry)
  end if;
  if p_flagged then
    if char_length(reason) < 3 then
      reason := 'This request may describe an item BUYSON does not allow.';
    end if;
    update public.rfqs set review_note = reason where id = p_rfq_id;
    perform private.set_rfq_status(p_rfq_id, 'under_review', 'needs_information', reason);
    perform private.notify(r.buyer_id, 'Request not posted', r.ref || ': ' || reason, '/buyer/rfqs/' || r.id);
    perform private.audit('rfq.auto_review', 'rfqs', p_rfq_id::text, jsonb_build_object('flagged', true, 'reason', reason));
    return 'needs_information';
  end if;
  update public.rfqs set review_note = '' where id = p_rfq_id;
  perform private.set_rfq_status(p_rfq_id, 'under_review', 'matching', 'Automatic check passed');
  for s in
    select k.supplier_id from private.rank_suppliers(p_rfq_id) k
    join public.suppliers x on x.id = k.supplier_id
    where x.auto_invites limit greatest(least(auto_max, private.setting_int('rfq_max_invites')), 0)
  loop
    if private.invite(p_rfq_id, s.supplier_id, true) then
      invited := invited + 1;
    end if;
  end loop;
  if invited > 0 then
    perform private.set_rfq_status(p_rfq_id, 'matching', 'invited', 'Auto-invited ' || invited || ' supplier(s)');
  end if;
  perform private.notify(r.buyer_id, 'Request posted', r.ref || case when invited > 0
      then ' is live and was sent to ' || invited || ' matching supplier(s).'
      else ' is live. No supplier was matched automatically yet; suppliers can still find it if it is on the Buyer Requests board.' end,
    '/buyer/rfqs/' || r.id);
  perform private.audit('rfq.auto_review', 'rfqs', p_rfq_id::text, jsonb_build_object('flagged', false, 'auto_invited', invited));
  return case when invited > 0 then 'invited' else 'matching' end;
end $$;
revoke execute on function public.system_review_rfq(uuid, boolean, text) from public, anon, authenticated;
grant execute on function public.system_review_rfq(uuid, boolean, text) to service_role;

-- The text the automatic check reads: the stored request, never what a caller claims it is. Server only.
create function public.system_rfq_text(p_rfq_id uuid) returns table (product text, description text, specs text, status public.rfq_status)
language sql stable security definer set search_path = '' as $$
  select r.product, r.description, r.specs, r.status from public.rfqs r where r.id = p_rfq_id;
$$;
revoke execute on function public.system_rfq_text(uuid) from public, anon, authenticated;
grant execute on function public.system_rfq_text(uuid) to service_role;

-- Support takes down a request that slipped through (after the fact; no approval step any more).
create function public.admin_take_down_rfq(p_rfq_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r public.rfqs;
  reason text := btrim(coalesce(p_reason, ''));
begin
  if not public.has_admin_role('support') then
    raise exception 'Support role with MFA required' using errcode = '42501';
  end if;
  if char_length(reason) < 3 or char_length(reason) > 500 then
    raise exception 'Give the buyer a reason (3 to 500 characters)' using errcode = '22023';
  end if;
  select * into r from public.rfqs where id = p_rfq_id for update;
  if r.id is null then
    raise exception 'Request not found' using errcode = 'P0002';
  end if;
  if r.status not in ('under_review', 'needs_information', 'matching', 'invited', 'quoting') then
    raise exception 'This request is no longer open' using errcode = '22023';
  end if;
  update public.rfqs set review_note = reason where id = p_rfq_id;
  perform private.set_rfq_status(p_rfq_id, r.status, 'cancelled', reason);
  insert into public.notifications (user_id, title, body, link)
  select s.owner_id, 'RFQ cancelled', r.ref || ' was taken down by BUYSON.', '/supplier/rfqs/' || r.id
  from public.rfq_invites i join public.suppliers s on s.id = i.supplier_id
  where i.rfq_id = p_rfq_id and i.status <> 'declined';
  perform private.notify(r.buyer_id, 'Request taken down', r.ref || ': ' || reason, '/buyer/rfqs/' || r.id);
  perform private.audit('rfq.take_down', 'rfqs', p_rfq_id::text, jsonb_build_object('from', r.status, 'reason', reason));
end $$;
revoke execute on function public.admin_take_down_rfq(uuid, text) from public, anon;
grant execute on function public.admin_take_down_rfq(uuid, text) to authenticated;

-- Submitting no longer pings support for a manual review: the server scans and decides at once (same body otherwise).
create or replace function public.save_rfq(
  p_rfq_id uuid,
  p_idempotency_key uuid,
  p_product text,
  p_category_slug text,
  p_description text,
  p_specs text,
  p_quantity integer,
  p_unit public.product_unit,
  p_city text,
  p_province text,
  p_required_by date,
  p_budget_centavos bigint,
  p_sharing_consent boolean,
  p_delivery_preference public.delivery_preference,
  p_needs_bir_invoice boolean,
  p_submit boolean
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_user();
  cat uuid;
  r public.rfqs;
  daily integer;
begin
  if (select role from public.profiles where id = uid) = 'admin' then
    raise exception 'Admin accounts cannot post requests' using errcode = '42501';
  end if;
  if btrim(coalesce(p_product, '')) = '' then
    raise exception 'Name the product you need' using errcode = '22023';
  end if;
  if nullif(btrim(coalesce(p_category_slug, '')), '') is not null then
    cat := private.category_id(p_category_slug);
  end if;

  if p_rfq_id is null then
    if p_idempotency_key is null then
      raise exception 'Idempotency key required' using errcode = '22023';
    end if;
    insert into public.rfqs (buyer_id, idempotency_key, product) values (uid, p_idempotency_key, btrim(coalesce(p_product, '')))
    on conflict (buyer_id, idempotency_key) do nothing
    returning * into r;
    if r.id is null then
      -- Same key again: a retry of a create that already happened.
      return (select id from public.rfqs where buyer_id = uid and idempotency_key = p_idempotency_key);
    end if;
    insert into public.rfq_status_history (rfq_id, from_status, to_status, actor_id) values (r.id, null, 'draft', uid);
  else
    select * into r from public.rfqs where id = p_rfq_id and buyer_id = uid for update;
    if r.id is null then
      raise exception 'Request not found' using errcode = 'P0002';
    end if;
    if r.status not in ('draft', 'needs_information') then
      raise exception 'This request can no longer be edited' using errcode = '22023';
    end if;
  end if;

  update public.rfqs set
    product = btrim(coalesce(p_product, '')), category_id = cat, description = btrim(coalesce(p_description, '')),
    specs = btrim(coalesce(p_specs, '')), quantity = p_quantity, unit = coalesce(p_unit, 'pcs'),
    city = btrim(coalesce(p_city, '')), province = btrim(coalesce(p_province, '')), required_by = p_required_by,
    budget_centavos = p_budget_centavos, sharing_consent = coalesce(p_sharing_consent, false),
    delivery_preference = coalesce(p_delivery_preference, 'any'), needs_bir_invoice = coalesce(p_needs_bir_invoice, false)
  where id = r.id
  returning * into r;

  if p_submit then
    if r.category_id is null or r.description = '' or r.specs = '' or r.quantity is null or r.city = '' or r.province = ''
       or r.required_by is null then
      raise exception 'Fill in every required field before submitting' using errcode = '22023';
    end if;
    if r.required_by < private.manila_today() then
      raise exception 'The required-by date is in the past' using errcode = '22023';
    end if;
    if not r.sharing_consent then
      raise exception 'Consent to share the request with suppliers is required' using errcode = '22023';
    end if;
    select count(*) into daily from public.rfqs
    where buyer_id = uid and id <> r.id and submitted_at >= (private.manila_today()::timestamp at time zone 'Asia/Manila');
    if daily >= private.setting_int('rfq_max_per_day') then
      raise exception 'You can submit % requests per day; try again tomorrow', private.setting_int('rfq_max_per_day') using errcode = '22023';
    end if;
    update public.rfqs set submitted_at = now() where id = r.id;
    perform private.set_rfq_status(r.id, r.status, 'under_review');
    perform private.audit('rfq.submit', 'rfqs', r.id::text, jsonb_build_object('from', r.status));
  else
    perform private.audit('rfq.save', 'rfqs', r.id::text);
  end if;
  return r.id;
end $$;

update public.platform_settings set description =
  'When a request passes the automatic check, invite up to this many best-matching suppliers who opted in to auto-invites (0 = off).'
where key = 'rfq_auto_invite_max';

-- The manual review, suggestion and invite tools are retired (owner, 2026-12-14).
drop function public.admin_review_rfq(uuid, text, text);
drop function public.admin_suggest_suppliers(uuid);
drop function public.admin_invite_suppliers(uuid, uuid[]);

-- ================================================================ Q7: sellers restore archived listings

-- An archived ("deleted") listing comes back in the state it had before: live listings go live again while the
-- store is verified, otherwise to review. Orders keep their own copy of the listing, so history is unchanged.
create or replace function private.guard_archived_product() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.status = 'archived' and coalesce(current_setting('buyson.restoring_product', true), '') <> old.id::text then
    raise exception 'This listing has been deleted' using errcode = '22023';
  end if;
  return new;
end $$;

create function public.restore_product(p_product_id uuid) returns public.product_status
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_user();
  p public.products;
  verified boolean;
  before public.product_status;
  target public.product_status;
begin
  select x.* into p from public.products x join public.suppliers s on s.id = x.supplier_id
  where x.id = p_product_id and s.owner_id = uid for update of x;
  if p.id is null then
    raise exception 'Product not found' using errcode = 'P0002';
  end if;
  if p.status <> 'archived' then
    raise exception 'This listing is not archived' using errcode = '22023';
  end if;
  select s.status = 'verified' into verified from public.suppliers s where s.id = p.supplier_id;
  select h.from_status into before from public.product_status_history h
  where h.product_id = p.id and h.to_status = 'archived' order by h.created_at desc limit 1;
  target := case
    when before = 'approved' and verified then 'approved'
    when before in ('approved', 'pending') then 'pending'
    when before = 'rejected' then 'rejected'
    else 'draft' end;
  perform set_config('buyson.restoring_product', p.id::text, true);
  update public.products set status = target where id = p.id;
  perform set_config('buyson.restoring_product', '', true);
  insert into public.product_status_history (product_id, from_status, to_status, reason, actor_id)
  values (p.id, 'archived', target, 'Restored by seller', uid);
  perform private.audit('product.restore', 'products', p.id::text, jsonb_build_object('to', target));
  return target;
end $$;
revoke all on function public.restore_product(uuid) from public, anon;
grant execute on function public.restore_product(uuid) to authenticated;

revoke execute on all functions in schema private from public, anon, authenticated;
