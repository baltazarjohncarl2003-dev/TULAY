-- Security audit 2026-12-01, finding 1. New tables are not exposed to the Data API roles by default, and no
-- migration granted service_role anything, so every read the server makes with the service-role client failed:
-- refunds were never sent (settleRefund read nothing and returned ok) and live delivery quotes were always
-- "unavailable". Grant exactly the columns those reads use (lib/refunds.ts, quoteCartShipping in
-- lib/actions/orders.ts), select only: every service-role write goes through a database function.

grant select (id, group_id, payment_id, amount_centavos, reason, status, idempotency_key) on public.refunds to service_role;
grant select (id, provider_ref) on public.payments to service_role;
grant select (supplier_id, lat, lng, lalamove_service_type, line1, line2, barangay, city, province, postal_code)
  on public.supplier_pickup_settings to service_role;
grant select (id, buyer_id, supplier_id, address_id, carrier, service_type, amount_centavos, expires_at, created_at)
  on public.courier_quotes to service_role;
