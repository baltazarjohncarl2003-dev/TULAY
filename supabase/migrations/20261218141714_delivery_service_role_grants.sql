-- Follow-up to 20261218135040_delivery_estimates.sql. The service-role client only reads columns granted to it
-- (20261201123804_audit_money_path_grants.sql), and the load-based delivery code reads two more:
--   * supplier_pickup_settings.parcel_weight_grams: the usual parcel weight that stands in for listings without a
--     packing profile (quoteCartShipping, estimateProductDelivery). Without it the pickup read failed (42501) and every
--     cart fell back to "delivery price unavailable".
--   * orders.shipping_quote_id: bookShipment re-quotes the vehicle the buyer paid for. Without it the read failed
--     quietly and the booking used the supplier's default vehicle.
-- Select only; every service-role write still goes through a database function.

grant select (parcel_weight_grams) on public.supplier_pickup_settings to service_role;
grant select (id, shipping_quote_id) on public.orders to service_role;
