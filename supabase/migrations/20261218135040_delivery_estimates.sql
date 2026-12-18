-- Delivery estimates that follow the load (docs/delivery/estimates.md, owner decisions 2026-12-18):
--   * a packing profile per listing (optional): units per carton, carton weight and size, courier or not;
--   * the courier vehicle catalogue, Lalamove's truck classes included (limits from Lalamove or typed by admins);
--   * the rate card (base fare + per km per vehicle; Lalamove forwards the figures, admins enter them);
--   * each saved delivery price records the vehicle, load and distance it was made for. A rate-card estimate is
--     saved like a live quote (carrier 'estimate'), so checkout charges it the same way and the booking re-quote
--     settles the exact difference as before.

-- ---------------------------------------------------------------- packing profile

alter table public.products
  add column pack_units integer not null default 1 check (pack_units between 1 and 1000000),
  add column pack_weight_grams integer check (pack_weight_grams between 1 and 5000000),
  add column pack_length_cm integer check (pack_length_cm between 1 and 2000),
  add column pack_width_cm integer check (pack_width_cm between 1 and 2000),
  add column pack_height_cm integer check (pack_height_cm between 1 and 2000),
  add column ships_by_courier boolean not null default true,
  add constraint products_pack_dims_all_or_none check (
    (pack_length_cm is null) = (pack_width_cm is null) and (pack_width_cm is null) = (pack_height_cm is null));
-- Public like the rest of the listing (column grants since 20261122110049): buyers' delivery estimates read them.
grant select (pack_units, pack_weight_grams, pack_length_cm, pack_width_cm, pack_height_cm, ships_by_courier)
  on public.products to anon, authenticated;

-- Packing is logistics data, not listing content, so it is edited directly (no review, no listing revision).
create function public.set_product_packing(
  p_product_id uuid, p_pack_units integer, p_pack_weight_grams integer,
  p_length_cm integer, p_width_cm integer, p_height_cm integer, p_ships_by_courier boolean
) returns void
language plpgsql security definer set search_path = '' as $$
declare sid uuid := private.require_verified_supplier();
begin
  update public.products set
    pack_units = coalesce(p_pack_units, 1), pack_weight_grams = p_pack_weight_grams,
    pack_length_cm = p_length_cm, pack_width_cm = p_width_cm, pack_height_cm = p_height_cm,
    ships_by_courier = coalesce(p_ships_by_courier, true)
  where id = p_product_id and supplier_id = sid;
  if not found then
    raise exception 'Listing not found' using errcode = 'P0002';
  end if;
end $$;

-- ---------------------------------------------------------------- vehicles and rate card

create table public.courier_vehicles (
  key text primary key check (key ~ '^[A-Z0-9_]{1,40}$'),
  description text not null check (char_length(btrim(description)) between 1 and 100),
  max_load_grams integer not null check (max_load_grams between 1 and 50000000),
  max_length_cm integer check (max_length_cm between 1 and 3000),
  max_width_cm integer check (max_width_cm between 1 and 3000),
  max_height_cm integer check (max_height_cm between 1 and 3000),
  enabled boolean not null default true,
  source text not null default 'admin' check (source in ('lalamove', 'admin')),
  updated_at timestamptz not null default now(),
  constraint courier_vehicles_dims_all_or_none check (
    (max_length_cm is null) = (max_width_cm is null) and (max_width_cm is null) = (max_height_cm is null))
);
create trigger courier_vehicles_touch before update on public.courier_vehicles
  for each row execute function private.touch_updated_at();

create table public.delivery_rate_card (
  vehicle_key text primary key references public.courier_vehicles (key) on delete cascade,
  base_fare_centavos bigint not null check (base_fare_centavos between 0 and 100000000),
  per_km_centavos bigint not null check (per_km_centavos between 0 and 10000000),
  included_km integer not null default 0 check (included_km between 0 and 1000),
  updated_at timestamptz not null default now(),
  updated_by uuid
);
create trigger delivery_rate_card_touch before update on public.delivery_rate_card
  for each row execute function private.touch_updated_at();

-- Public read: prices shown on product pages and in the cart come from these. Writes only through the admin functions.
revoke all on public.courier_vehicles, public.delivery_rate_card from anon, authenticated;
grant select on public.courier_vehicles, public.delivery_rate_card to anon, authenticated;
alter table public.courier_vehicles enable row level security;
alter table public.delivery_rate_card enable row level security;
create policy "courier_vehicles: public" on public.courier_vehicles for select to anon, authenticated using (true);
create policy "delivery_rate_card: public" on public.delivery_rate_card for select to anon, authenticated using (true);

create function public.admin_save_courier_vehicle(
  p_key text, p_description text, p_max_load_grams integer,
  p_length_cm integer, p_width_cm integer, p_height_cm integer, p_enabled boolean
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_admin_role('super_admin') then
    raise exception 'Super admin with MFA required' using errcode = '42501';
  end if;
  insert into public.courier_vehicles as v (key, description, max_load_grams, max_length_cm, max_width_cm, max_height_cm, enabled, source)
  values (upper(btrim(p_key)), btrim(p_description), p_max_load_grams, p_length_cm, p_width_cm, p_height_cm, coalesce(p_enabled, true), 'admin')
  on conflict (key) do update set
    description = excluded.description, max_load_grams = excluded.max_load_grams, max_length_cm = excluded.max_length_cm,
    max_width_cm = excluded.max_width_cm, max_height_cm = excluded.max_height_cm, enabled = excluded.enabled, source = 'admin';
  perform private.audit('courier_vehicle.save', 'courier_vehicles', upper(btrim(p_key)),
    jsonb_build_object('max_load_grams', p_max_load_grams, 'enabled', coalesce(p_enabled, true)));
end $$;

create function public.admin_delete_courier_vehicle(p_key text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_admin_role('super_admin') then
    raise exception 'Super admin with MFA required' using errcode = '42501';
  end if;
  delete from public.courier_vehicles where key = p_key;
  if not found then
    raise exception 'Vehicle not found' using errcode = 'P0002';
  end if;
  perform private.audit('courier_vehicle.delete', 'courier_vehicles', p_key);
end $$;

create function public.admin_save_delivery_rate(
  p_vehicle_key text, p_base_fare_centavos bigint, p_per_km_centavos bigint, p_included_km integer
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_admin_role('super_admin') then
    raise exception 'Super admin with MFA required' using errcode = '42501';
  end if;
  if not exists (select 1 from public.courier_vehicles where key = p_vehicle_key) then
    raise exception 'Vehicle not found' using errcode = 'P0002';
  end if;
  insert into public.delivery_rate_card as r (vehicle_key, base_fare_centavos, per_km_centavos, included_km, updated_by)
  values (p_vehicle_key, p_base_fare_centavos, p_per_km_centavos, coalesce(p_included_km, 0), auth.uid())
  on conflict (vehicle_key) do update set
    base_fare_centavos = excluded.base_fare_centavos, per_km_centavos = excluded.per_km_centavos,
    included_km = excluded.included_km, updated_by = excluded.updated_by;
  perform private.audit('delivery_rate.save', 'delivery_rate_card', p_vehicle_key,
    jsonb_build_object('base_fare_centavos', p_base_fare_centavos, 'per_km_centavos', p_per_km_centavos, 'included_km', coalesce(p_included_km, 0)));
end $$;

-- Admin settings (business values, never constants): how full cartons pack a vehicle, and how much longer the road
-- is than the straight line between the two pins.
insert into public.platform_settings (key, value, description) values
  ('delivery_fill_factor_pct', '80', 'Delivery estimates: share of a vehicle''s space cartons can really fill, in percent (10 to 100).'),
  ('delivery_road_factor_pct', '130', 'Delivery estimates: road distance as a percentage of the straight line between the pins (100 to 300).');

-- ---------------------------------------------------------------- saved prices remember what they priced

alter table public.courier_quotes drop constraint courier_quotes_carrier_check;
alter table public.courier_quotes add constraint courier_quotes_carrier_check check (carrier in ('lalamove', 'fake', 'estimate'));
alter table public.courier_quotes
  add column load_grams integer check (load_grams >= 0),
  add column volume_cm3 bigint check (volume_cm3 >= 0),
  add column distance_m integer check (distance_m >= 0);

-- Same as 20261127124305_lalamove.sql, plus the load and distance. Server only.
drop function public.save_courier_quote(uuid, uuid, uuid, text, text, bigint);
create function public.save_courier_quote(
  p_buyer uuid, p_supplier uuid, p_address uuid, p_carrier text, p_service_type text, p_amount_centavos bigint,
  p_load_grams integer default null, p_volume_cm3 bigint default null, p_distance_m integer default null
) returns table (id uuid, expires_at timestamptz)
language plpgsql security definer set search_path = '' as $$
declare
  qid uuid;
  qexp timestamptz;
begin
  if not exists (select 1 from public.addresses a where a.id = p_address and a.user_id = p_buyer) then
    raise exception 'Delivery address not found' using errcode = 'P0002';
  end if;
  if not exists (select 1 from public.suppliers s where s.id = p_supplier and s.status = 'verified') then
    raise exception 'This supplier cannot take orders right now' using errcode = '22023';
  end if;
  insert into public.courier_quotes as q
    (buyer_id, supplier_id, address_id, carrier, service_type, amount_centavos, expires_at, load_grams, volume_cm3, distance_m)
  values (p_buyer, p_supplier, p_address, p_carrier, coalesce(p_service_type, ''), p_amount_centavos,
    now() + make_interval(mins => coalesce(private.setting_int('courier_quote_ttl_minutes'), 15)),
    p_load_grams, p_volume_cm3, p_distance_m)
  returning q.id, q.expires_at into qid, qexp;
  return query select qid, qexp;
end $$;

-- ---------------------------------------------------------------- privileges

revoke execute on all functions in schema private from public, anon, authenticated;
revoke execute on function
  public.set_product_packing(uuid, integer, integer, integer, integer, integer, boolean),
  public.admin_save_courier_vehicle(text, text, integer, integer, integer, integer, boolean),
  public.admin_delete_courier_vehicle(text),
  public.admin_save_delivery_rate(text, bigint, bigint, integer),
  public.save_courier_quote(uuid, uuid, uuid, text, text, bigint, integer, bigint, integer)
  from public, anon, authenticated;
grant execute on function
  public.set_product_packing(uuid, integer, integer, integer, integer, integer, boolean),
  public.admin_save_courier_vehicle(text, text, integer, integer, integer, integer, boolean),
  public.admin_delete_courier_vehicle(text),
  public.admin_save_delivery_rate(text, bigint, bigint, integer)
  to authenticated;
grant execute on function public.save_courier_quote(uuid, uuid, uuid, text, text, bigint, integer, bigint, integer) to service_role;
