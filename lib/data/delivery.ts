import "server-only";
import type { Rate } from "@/lib/shipping/estimate";
import type { Vehicle } from "@/lib/shipping/load";
import type { Catalog } from "@/lib/shipping/plan";
import { createClient } from "@/lib/supabase/server";

// The courier vehicle catalogue, rate card and delivery settings (docs/delivery/estimates.md). All public reads.

export type DeliveryCatalog = Catalog;

export type VehicleRow = Vehicle & { enabled: boolean; source: "lalamove" | "admin"; rate: Rate | null; updatedAt: string };

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

async function read() {
  const supabase = await createClient();
  const [vehicles, rates, settings] = await Promise.all([
    supabase.from("courier_vehicles").select("key, description, max_load_grams, max_length_cm, max_width_cm, max_height_cm, enabled, source, updated_at"),
    supabase.from("delivery_rate_card").select("vehicle_key, base_fare_centavos, per_km_centavos, included_km"),
    supabase.from("platform_settings").select("key, value").in("key", ["delivery_fill_factor_pct", "delivery_road_factor_pct"]),
  ]);
  const error = vehicles.error ?? rates.error ?? settings.error;
  if (error) throw new Error(`Could not load the delivery catalogue: ${error.message}`);
  const rateOf = new Map(
    (rates.data ?? []).map((r): [string, Rate] => [r.vehicle_key, { baseFareCentavos: r.base_fare_centavos, perKmCentavos: r.per_km_centavos, includedKm: r.included_km }]),
  );
  const setting = (key: string, fallback: number) => {
    const v = (settings.data ?? []).find((s) => s.key === key)?.value;
    return typeof v === "number" ? v : fallback;
  };
  const rows: VehicleRow[] = (vehicles.data ?? []).map((v) => ({
    key: v.key, description: v.description, maxLoadGrams: v.max_load_grams,
    dimsCm: v.max_length_cm !== null && v.max_width_cm !== null && v.max_height_cm !== null ? [v.max_length_cm, v.max_width_cm, v.max_height_cm] : null,
    enabled: v.enabled, source: v.source as VehicleRow["source"], rate: rateOf.get(v.key) ?? null, updatedAt: v.updated_at,
  }));
  return {
    rows,
    rateOf,
    // Out-of-range admin values are clamped, not trusted: a 0% fill factor would make every load "too big".
    fillPct: clamp(setting("delivery_fill_factor_pct", 80), 10, 100),
    roadPct: clamp(setting("delivery_road_factor_pct", 130), 100, 300),
  };
}

/** What estimates and vehicle choice use: enabled vehicles only. An empty list means "not set up yet". */
export async function getDeliveryCatalog(): Promise<DeliveryCatalog> {
  const { rows, rateOf, fillPct, roadPct } = await read();
  const vehicles = rows.filter((r) => r.enabled).map(({ key, description, maxLoadGrams, dimsCm }) => ({ key, description, maxLoadGrams, dimsCm }));
  return { vehicles, rates: rateOf, fillPct, roadPct };
}

/** Admin page: every vehicle (disabled too) with its rate. */
export async function listDeliveryVehicles(): Promise<{ vehicles: VehicleRow[]; fillPct: number; roadPct: number }> {
  const { rows, fillPct, roadPct } = await read();
  return { vehicles: rows.sort((a, b) => a.maxLoadGrams - b.maxLoadGrams), fillPct, roadPct };
}
