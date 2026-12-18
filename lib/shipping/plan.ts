// One supplier's delivery: which vehicle the load needs and what the rate card says it costs (docs/delivery/estimates.md).
// Pure: the server actions load the catalogue, cart lines and pins, then act on the plan.
import { type Point, type Rate, rateCardCentavos, roadMeters } from "./estimate";
import { type Load, type LoadLine, loadOf, type Packing, pickVehicle, type Vehicle } from "./load";

export type Catalog = { vehicles: Vehicle[]; rates: Map<string, Rate>; fillPct: number; roadPct: number };

/** The packing columns of a products row, as the cart and booking read them. */
export type PackingRow = {
  pack_units: number; pack_weight_grams: number | null; pack_length_cm: number | null; pack_width_cm: number | null;
  pack_height_cm: number | null; ships_by_courier: boolean;
};
export const PACKING_COLUMNS = "pack_units, pack_weight_grams, pack_length_cm, pack_width_cm, pack_height_cm, ships_by_courier" as const;

export function packingOf(r: PackingRow): Packing {
  const dims = r.pack_length_cm !== null && r.pack_width_cm !== null && r.pack_height_cm !== null;
  return {
    units: r.pack_units, weightGrams: r.pack_weight_grams, byCourier: r.ships_by_courier,
    dimsCm: dims ? [r.pack_length_cm as number, r.pack_width_cm as number, r.pack_height_cm as number] : null,
  };
}

/** Largest delivery price the database accepts (courier_quotes.amount_centavos). */
export const MAX_DELIVERY_CENTAVOS = 10_000_000;

export type Plan =
  /** estimateCentavos is null when a pin or the vehicle's rate is missing. */
  | { kind: "vehicle"; vehicle: Vehicle; load: Load; meters: number | null; estimateCentavos: number | null }
  /** Heavier or bigger than the largest enabled vehicle: one courier trip cannot carry it. */
  | { kind: "too_big"; load: Load }
  /** A listing in the shipment never ships by courier. */
  | { kind: "not_courier"; load: Load }
  /** No vehicles set up yet: callers keep the old behaviour (supplier's default vehicle or the zone fee). */
  | { kind: "unset" };

export function planDelivery(input: {
  catalog: Catalog;
  lines: LoadLine[];
  usualParcelGrams: number;
  minimumKey: string | null;
  from: Point | null;
  to: Point | null;
}): Plan {
  const { catalog } = input;
  if (catalog.vehicles.length === 0) return { kind: "unset" };
  const load = loadOf(input.lines, input.usualParcelGrams);
  if (!load.byCourier) return { kind: "not_courier", load };
  const vehicle = pickVehicle(catalog.vehicles, load, catalog.fillPct, input.minimumKey);
  if (!vehicle) return { kind: "too_big", load };
  const meters = input.from && input.to ? roadMeters(input.from, input.to, catalog.roadPct) : null;
  const rate = catalog.rates.get(vehicle.key);
  const price = meters !== null && rate ? rateCardCentavos(rate, meters) : null;
  const estimateCentavos = price !== null && price >= 1 && price <= MAX_DELIVERY_CENTAVOS ? price : null;
  return { kind: "vehicle", vehicle, load, meters, estimateCentavos };
}
