// Rate-card delivery estimates (docs/delivery/estimates.md). Whole centavos and whole metres only.

export type Rate = { baseFareCentavos: number; perKmCentavos: number; includedKm: number };
export type Point = { lat: number; lng: number };

const EARTH_RADIUS_M = 6_371_000;
const rad = (deg: number) => (deg * Math.PI) / 180;

/** Great-circle distance between two pins, in whole metres. */
export function straightLineMeters(a: Point, b: Point): number {
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(h)));
}

/** Road distance from the straight line: roadPct is the admin setting delivery_road_factor_pct (130 = 1.3 times). */
export function roadMeters(a: Point, b: Point, roadPct: number): number {
  return Math.round((straightLineMeters(a, b) * roadPct) / 100);
}

/** Base fare, plus the per-km rate for every started kilometre past the included ones. */
export function rateCardCentavos(rate: Rate, meters: number): number {
  const extraKm = Math.ceil(Math.max(0, meters - rate.includedKm * 1000) / 1000);
  return rate.baseFareCentavos + extraKm * rate.perKmCentavos;
}
