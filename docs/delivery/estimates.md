# BUYSON delivery estimates: price that follows the load

Status: **design, not built** (2026-12-18). Code waits for the owner's approval and the decisions at the end.

## The problem

A buyer should see what delivery will cost before checkout, and the price should move with the order: a few units cost little, more units cost more. Today it does not:

| Where | What BUYSON charges now | Why it is wrong for bigger orders |
| --- | --- | --- |
| Zone fee (`private.shipping_fee`) | One flat fee per supplier order, by the buyer's province zone (`supplier_shipping_rates`, else `shipping_flat_fee_centavos`) | Same fee for 5 units and 500 units |
| Live Lalamove quote (`quoteCartShipping`) | Pickup pin to buyer pin, **the supplier's default vehicle** (`supplier_pickup_settings.lalamove_service_type`) | 500 units still priced on a motorcycle; the booking then fails or the buyer is charged a big top-up later |
| Product page | Nothing | The buyer learns the delivery price only in the cart, after picking an address |

## How Lalamove actually prices

Lalamove charges **per trip**, not per item: the vehicle type, the distance between the pins, and surcharges. Quantity changes the price only by changing **which vehicle** (or how many trips) the load needs. So "5 units ₱50, 10 units ₱100" is not linear; it is a staircase:

```
units   1 ─────────── 12 │ 13 ──────────── 80 │ 81 ─────── 160 │ 161+
vehicle Motorcycle        │ Sedan               │ MPV / Van       │ 2 trips or quote
price   ₱ low (flat)      │ ₱ step up (flat)    │ ₱ step up       │ ...
```

(The breakpoints above are illustrative. Real ones come from each product's packing data and each vehicle's limits.)

Predicting the price accurately therefore means three things, in order: know the **load** (weight and size of what ships), pick the **right vehicle** for it, and price **that vehicle over that distance**.

## The system

```mermaid
flowchart LR
  P[Product packing profile<br/>units per carton, carton kg and cm] --> L[Load calculator<br/>cartons, kg, volume]
  C[Cart lines or drawer quantity] --> L
  L --> V[Vehicle picker<br/>smallest vehicle that fits]
  VC[(courier_vehicles<br/>limits from Lalamove)] --> V
  V --> Q{Pinned address and<br/>Lalamove live?}
  Q -- yes --> LQ[Live Lalamove quotation<br/>for that vehicle]
  Q -- no --> RC[Rate-card estimate<br/>base fare + per km]
  RC --> RT[(delivery_rate_card<br/>admin settings)]
  LQ --> OUT[Delivery price, vehicle, trips, basis]
  RC --> OUT
  OUT --> UI[Drawer, cart, checkout]
  LQ --> CAL[(estimate vs live log)] --> RT
```

### 1. Packing profile (supplier enters it per listing)

New columns on `products` (and optional overrides on `product_variants`), entered in the product form:

| Column | Type | Meaning |
| --- | --- | --- |
| `pack_units` | integer > 0, default 1 | Units in one shipping carton or bundle (e.g. 50 mugs per carton) |
| `pack_weight_grams` | integer 1–1,000,000 | Weight of one full carton |
| `pack_length_cm`, `pack_width_cm`, `pack_height_cm` | integer 1–1,000, nullable | Carton size. Optional: without it only weight is checked |
| `ships_by_courier` | boolean, default true | False for goods that never fit a Lalamove vehicle (lumber, steel): delivery is then by quote or the supplier's own transport |

Cartons for a line = `ceil(quantity / pack_units)`. A partly filled last carton counts as a full one (safe side).
Listings without a profile fall back to the supplier's existing `parcel_weight_grams` per unit, and the UI marks the price "rough estimate".

### 2. Vehicle catalogue (`courier_vehicles`)

One row per Lalamove service in the Philippines: `key`, `description`, `max_load_grams`, `max_length_cm`, `max_width_cm`, `max_height_cm`, `enabled`, `sort_order`, `source` (`lalamove` or `admin`), `updated_at`.

- Filled from `GET /v3/cities` (already called by `vehicles()`); `parseCities` is extended to read the load and the dimensions the response carries. **Lalamove does not document PH keys or dimension fields**: read them from the sandbox first (`docs/lalamove/integration.md`, open point 4). Until the sandbox is available, admins enter the rows by hand from Lalamove's published vehicle limits, marked `source = admin`.
- Admins can disable a vehicle (for example motorcycle for glass).
- The supplier's default vehicle becomes a **minimum** vehicle: the picker never goes below it.

### 3. Load calculator and vehicle picker (`lib/shipping/load.ts`, pure functions, unit-tested)

For one supplier shipment (all cart lines from that supplier, or one drawer quantity):

1. `cartons`, `weightGrams` = sum over lines; `volumeCm3` = sum of carton volumes; `longestCm` = the longest carton side.
2. Fit test per vehicle, smallest first: weight ≤ `max_load_grams`; volume ≤ vehicle volume × `delivery_fill_factor` (admin setting, default 0.8: cartons never fill a vehicle perfectly); `longestCm` ≤ the vehicle's longest side.
3. First vehicle that fits, at or above the supplier's minimum, wins.
4. Nothing fits: `trips = ceil(max(weight ratio, volume ratio))` on the largest vehicle. **Phase 1 does not book multi-trip deliveries** (one active shipment per order, index `shipments_order_active`): the drawer shows "Too big for one courier trip. Ask the supplier for a delivery quote", and checkout falls back to the quote flow. Multi-trip booking is a later decision.
5. `breakpoints(product, fromQty, toQty)` returns the quantities where the vehicle changes, so the drawer can say "Up to 80 units by Sedan. 81 or more moves to a Van".

### 4. Pricing the trip (`lib/shipping/estimate.ts`)

`estimateDelivery({ supplierId, destination, lines }) → { vehicleKey, trips, amountCentavos, basis, expiresAt? }`, integer centavos only, where `basis` is one of:

| Basis | When | Source |
| --- | --- | --- |
| `live` | Signed-in buyer, pinned address, Lalamove connected | `POST /v3/quotations` with the **picked** vehicle (today's `quote()`, new `serviceType`). Held for `courier_quote_ttl_minutes` as now |
| `estimate` | No pin, guest, or Lalamove not connected yet | Rate card: `base_fare + per_km × max(0, km − included_km)` per vehicle, km = straight-line distance between pins × `delivery_road_factor` (admin setting, default 1.3) |
| `zone` | No pickup pin or no coordinates at all | Today's zone fee, unchanged, labelled "standard fee" |

`delivery_rate_card` (admin table): `vehicle_key`, `base_fare_centavos`, `per_km_centavos`, `included_km`. These are business values, so they are admin settings, never constants (CLAUDE.md rule 7). Seed them from Lalamove's published PH fares and correct them from the calibration log.

Guests and buyers without a pinned address see "Add your address to see the delivery price" (decision 3: the address book comes first, so no city coordinate table is needed).

### 5. Calibration: how "accurate" is kept honest

Every live quote stores the estimate the rate card would have given (`courier_quotes.estimate_centavos`, `vehicle_key`, `distance_m`). An admin report shows median and worst error per vehicle over the last 30 days, and suggests a new base fare and per-km rate (least squares over the logged pairs). The admin accepts or edits; nothing changes prices automatically.

Target to state publicly only once measured: "estimates within ±15% for 9 in 10 orders".

### 6. Where the buyer sees it

- **Order drawer (product page):** "Delivery to Makati: about ₱165 for 40 units (Sedan)", the basis in small text ("estimate" or "live Lalamove price, held until 3:40 PM"), the next breakpoint, and the per-unit price with delivery in the sticky footer.
- **Cart:** one delivery line per supplier, priced on the combined load of that supplier's lines, with the vehicle named.
- **Checkout:** unchanged money path. The buyer pays the live quote (or zone fee); at booking BUYSON quotes again **with the same vehicle** and the existing "exact difference" rules apply (top-up before booking, refund after). A better vehicle choice means fewer and smaller differences.

## Database and money changes (master only)

| Change | Kind |
| --- | --- |
| `products` / `product_variants`: packing columns + checks; RLS unchanged (suppliers edit their own) | Migration, catalogue |
| `courier_vehicles`, `delivery_rate_card` tables, admin-only write, public read of enabled rows | Migration + RLS + tests |
| `courier_quotes`: `vehicle_key`, `load_grams`, `volume_cm3`, `estimate_centavos`, `distance_m` | Migration touching money: master |
| `begin_courier_booking` re-quotes with the order's stored `vehicle_key` instead of the supplier default | Postgres function touching money: master |
| `start_checkout`: unchanged rule (charge the held quote or the zone fee); it validates that a held quote's vehicle still fits the cart's load | Postgres function touching money: master |
| Settings: `delivery_fill_factor`, `delivery_road_factor` | Admin settings |

## Build order

1. Migrations, RLS and database tests (master).
2. `load.ts`, `estimate.ts` with unit tests: carton rounding, vehicle fit, minimum vehicle, breakpoints, multi-trip detection, rate-card maths in centavos (master).
3. `quoteCartShipping` picks the vehicle by load; booking re-quotes the same vehicle (master).
4. Product form packing fields with Zod (worker), admin pages for vehicles and the rate card (worker).
5. Order drawer and cart display (worker, reviewed), Playwright test of the staircase.
6. Calibration report (worker).

## Owner decisions (2026-12-18)

1. **Packing data is optional.** A listing without a packing profile is priced from the supplier's per-unit parcel weight and labelled "rough estimate".
2. **Big loads use Lalamove's bigger vehicles.** The vehicle catalogue includes Lalamove's truck classes and the rate card prices them; "too big" means bigger than Lalamove's largest truck, not bigger than a van. Multi-trip booking stays out of scope.
3. **Address book first (Shopee pattern).** Buyers and suppliers set up their address book (contact name, phone, address, map pin) before ordering or selling; checkout picks from it, and the supplier's courier pickup address is chosen from the same book. Estimates therefore always run between two pinned addresses; no city-coordinate table is needed. Guests see "Add your address to see the delivery price".
4. **Supplier own-delivery fees use the common marketplace shipping template** (Shopee and Alibaba style): per zone, a fee for the first weight step plus a fee per additional kilogram, rounded up to the next kilogram, with an optional free-delivery threshold on the order subtotal. Table `supplier_delivery_templates (supplier_id, zone, first_weight_grams, first_fee_centavos, step_fee_centavos_per_kg, free_over_centavos)`. The money rule for who receives this fee needs its own owner confirmation before checkout charges it.
5. **Rates come from Lalamove.** Once BUYSON has a Lalamove partnership, Lalamove forwards its rates and admins enter them in `delivery_rate_card`; calibration against live quotes then keeps them current.

## Built so far

- 2026-12-18, Stage B: load-based delivery pricing. Migration `20261218135040_delivery_estimates.sql` (packing columns and `set_product_packing`, `courier_vehicles`, `delivery_rate_card` and their super-admin functions, settings `delivery_fill_factor_pct` / `delivery_road_factor_pct`, `courier_quotes` carrier `estimate` plus `load_grams`, `volume_cm3`, `distance_m`), test `supabase/tests/database/delivery_estimates.test.sql`. Logic: `lib/shipping/load.ts`, `estimate.ts`, `plan.ts` (unit tests in `load.test.ts`); catalogue loader `lib/data/delivery.ts`; cart pricing `quoteCartShipping` (lib/actions/orders.ts); booking re-quotes the priced vehicle (`bookShipment`); product page estimate `lib/actions/delivery-estimate.ts`. Local seed has SAMPLE vehicles and rates only.
- Not built yet: calibration report (needs live Lalamove quotes), multi-trip bookings, supplier own-delivery templates (decision 4, money rule to confirm), database-side check that a cart without quotes is not too big (shortcut: the cart blocks it and the booking re-quote catches the rest).

- 2026-12-18, Stage A: Shopee-style address book. `addresses.is_default` (one per user, first address automatic, deleting the default promotes another), `set_default_address`, `set_pickup_from_address` and `supplier_pickup_settings.address_id` (the pickup copy follows edits of the chosen address). Migration `20261218132815_address_book_defaults.sql`, test `supabase/tests/database/address_book_defaults.test.sql`.
