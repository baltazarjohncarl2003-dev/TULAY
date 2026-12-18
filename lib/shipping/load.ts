// Delivery load and vehicle choice (docs/delivery/estimates.md). Pure functions, whole numbers only.

/** A listing's packing profile. weightGrams null = no profile: the supplier's usual parcel weight stands in ("rough"). */
export type Packing = {
  units: number;
  weightGrams: number | null;
  /** Carton length, width, height in cm; null when unknown (only weight is checked). */
  dimsCm: [number, number, number] | null;
  byCourier: boolean;
};

export type LoadLine = { quantity: number; packing: Packing };

export type Load = {
  cartons: number;
  weightGrams: number;
  volumeCm3: number;
  /** Per-side maximum over every carton type, longest side first; null when no carton has a size. */
  sidesCm: [number, number, number] | null;
  /** True when some line had no packing profile, so the weight is the supplier's usual parcel. */
  rough: boolean;
  /** False when a line never ships by courier (supplier delivers or quotes it). */
  byCourier: boolean;
};

export type Vehicle = { key: string; description: string; maxLoadGrams: number; dimsCm: [number, number, number] | null };

const desc = (d: [number, number, number]) => [...d].sort((a, b) => b - a) as [number, number, number];
const volume = (d: [number, number, number]) => d[0] * d[1] * d[2];

/** What one supplier's shipment weighs and how much room it needs. A part-filled carton counts as full. */
export function loadOf(lines: LoadLine[], usualParcelGrams: number): Load {
  let cartons = 0;
  let weightGrams = 0;
  let volumeCm3 = 0;
  let sidesCm: [number, number, number] | null = null;
  let unprofiled = false;
  let byCourier = true;
  for (const { quantity, packing: p } of lines) {
    if (!p.byCourier) byCourier = false;
    if (p.weightGrams === null) {
      unprofiled = true;
      continue;
    }
    const n = Math.ceil(quantity / Math.max(1, p.units));
    cartons += n;
    weightGrams += n * p.weightGrams;
    if (p.dimsCm) {
      volumeCm3 += n * volume(p.dimsCm);
      const s = desc(p.dimsCm);
      sidesCm = sidesCm ? [Math.max(sidesCm[0], s[0]), Math.max(sidesCm[1], s[1]), Math.max(sidesCm[2], s[2])] : s;
    }
  }
  // Listings without a profile travel as one usual parcel between them.
  if (unprofiled) weightGrams += usualParcelGrams;
  return { cartons, weightGrams, volumeCm3, sidesCm, rough: unprofiled, byCourier };
}

/** Weight within the limit, cartons within the usable space (fillPct of it), and the biggest carton through the door. */
export function fits(v: Vehicle, load: Load, fillPct: number): boolean {
  if (load.weightGrams > v.maxLoadGrams) return false;
  if (!v.dimsCm) return true;
  if (load.volumeCm3 * 100 > volume(v.dimsCm) * fillPct) return false;
  if (!load.sidesCm) return true;
  const room = desc(v.dimsCm);
  return load.sidesCm.every((side, i) => side <= room[i]);
}

/** Smallest first: by load, then by space. */
export function byCapacity(vehicles: Vehicle[]): Vehicle[] {
  return [...vehicles].sort((a, b) => a.maxLoadGrams - b.maxLoadGrams || (a.dimsCm ? volume(a.dimsCm) : 0) - (b.dimsCm ? volume(b.dimsCm) : 0));
}

/** The smallest vehicle that fits, never smaller than the supplier's minimum (its default vehicle). null = too big. */
export function pickVehicle(vehicles: Vehicle[], load: Load, fillPct: number, minimumKey: string | null): Vehicle | null {
  const sorted = byCapacity(vehicles);
  const start = Math.max(0, sorted.findIndex((v) => v.key === minimumKey));
  return sorted.slice(start).find((v) => fits(v, load, fillPct)) ?? null;
}

/** One step of the staircase: from `fromQty` up to `toQty` units this vehicle carries the order. */
export type Step = { fromQty: number; toQty: number; vehicle: Vehicle };

/**
 * Where the vehicle changes as the quantity of one profiled listing grows (from `fromQty`). The last step's toQty is
 * the most one trip can carry; above it the order is too big for one courier trip. Empty for unprofiled listings.
 */
export function steps(packing: Packing, vehicles: Vehicle[], fillPct: number, minimumKey: string | null, fromQty: number): Step[] {
  if (packing.weightGrams === null || !packing.byCourier) return [];
  const sorted = byCapacity(vehicles);
  const start = Math.max(0, sorted.findIndex((v) => v.key === minimumKey));
  const cartonFits = (v: Vehicle) => fits(v, loadOf([{ quantity: 1, packing }], 0), fillPct);
  const out: Step[] = [];
  let next = fromQty;
  for (const v of sorted.slice(start)) {
    if (!cartonFits(v)) continue;
    // Most cartons by weight, then by space.
    let maxCartons = Math.floor(v.maxLoadGrams / packing.weightGrams);
    if (v.dimsCm && packing.dimsCm) maxCartons = Math.min(maxCartons, Math.floor((volume(v.dimsCm) * fillPct) / (100 * volume(packing.dimsCm))));
    const toQty = maxCartons * Math.max(1, packing.units);
    if (toQty < next) continue;
    out.push({ fromQty: next, toQty, vehicle: v });
    next = toQty + 1;
  }
  return out;
}
