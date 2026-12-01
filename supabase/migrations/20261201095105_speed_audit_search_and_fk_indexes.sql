-- Loading-time audit 2026-12-01. No table, column, policy or grant changes.

-- ---------------------------------------------------------------- catalog search

-- Same function as in 20261128062911_scaled_reads.sql, with the params CTE materialized: inlined, the planner
-- evaluated catalog_tsquery (a plpgsql loop with a synonyms lookup) once per listing, 270-450 ms at 1,881
-- listings instead of once per search.
create or replace function public.search_catalog_supplier_ids(p_query text) returns uuid[]
language sql stable set search_path = '' as $$
  with params as materialized (select left(btrim(coalesce(p_query, '')), 200) as qtext, public.catalog_tsquery(p_query) as q)
  select coalesce(array_agg(distinct p.supplier_id), '{}')
  from params
  cross join public.products p
  join public.suppliers s on s.id = p.supplier_id
  join public.categories c on c.id = p.category_id
  where params.qtext <> '' and p.status = 'approved' and s.status = 'verified'
    and (
      (params.q is not null and (
        setweight(to_tsvector('english', p.title), 'A')
        || setweight(to_tsvector('english', c.name), 'B')
        || setweight(to_tsvector('english', p.description), 'C')
        || setweight(to_tsvector('english', s.keywords), 'D')) @@ params.q)
      or extensions.word_similarity(params.qtext, p.title) >= 0.5
    );
$$;

-- ---------------------------------------------------------------- foreign key indexes

-- Every foreign key without an index that starts with its column: joins and the cascade or restrict checks on
-- deleting the referenced row no longer scan the whole referencing table.
create index categories_parent_id_idx on public.categories (parent_id);
create index suppliers_category_id_idx on public.suppliers (category_id);
create index products_category_id_idx on public.products (category_id);
create index rfqs_category_id_idx on public.rfqs (category_id);
create index offers_quote_id_idx on public.offers (quote_id);
create index offers_related_offer_id_idx on public.offers (related_offer_id);
create index offers_supplier_id_idx on public.offers (supplier_id);
create index selections_buyer_id_idx on public.selections (buyer_id);
create index selections_offer_id_idx on public.selections (offer_id);
create index selections_quote_id_idx on public.selections (quote_id);
create index selections_supplier_id_idx on public.selections (supplier_id);
create index rfq_messages_supplier_id_idx on public.rfq_messages (supplier_id);
create index stock_movements_variant_id_idx on public.stock_movements (variant_id);
create index cart_items_product_id_idx on public.cart_items (product_id);
create index cart_items_variant_id_idx on public.cart_items (variant_id);
create index orders_checkout_id_idx on public.orders (checkout_id);
create index orders_shipping_quote_id_idx on public.orders (shipping_quote_id);
create index order_items_product_id_idx on public.order_items (product_id);
create index order_items_variant_id_idx on public.order_items (variant_id);
create index stock_reservations_order_id_idx on public.stock_reservations (order_id);
create index stock_reservations_product_id_idx on public.stock_reservations (product_id);
create index stock_reservations_variant_id_idx on public.stock_reservations (variant_id);
create index refunds_payment_id_idx on public.refunds (payment_id);
create index payouts_supplier_id_idx on public.payouts (supplier_id);
create index payout_items_order_id_idx on public.payout_items (order_id);
create index ledger_entries_payment_id_idx on public.ledger_entries (payment_id);
create index ledger_entries_payout_id_idx on public.ledger_entries (payout_id);
create index ledger_entries_refund_id_idx on public.ledger_entries (refund_id);
create index claims_buyer_id_idx on public.claims (buyer_id);
create index claims_online_refund_id_idx on public.claims (online_refund_id);
create index reviews_buyer_id_idx on public.reviews (buyer_id);
create index contact_messages_user_id_idx on public.contact_messages (user_id);
create index direct_messages_product_id_idx on public.direct_messages (product_id);
create index courier_quotes_address_id_idx on public.courier_quotes (address_id);
create index courier_quotes_supplier_id_idx on public.courier_quotes (supplier_id);
