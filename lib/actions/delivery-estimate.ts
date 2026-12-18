"use server";

import { z } from "zod";
import type { ActionResult } from "@/lib/action-result";
import { getDeliveryCatalog } from "@/lib/data/delivery";
import { rateCardCentavos } from "@/lib/shipping/estimate";
import { steps } from "@/lib/shipping/load";
import { PACKING_COLUMNS, packingOf, planDelivery } from "@/lib/shipping/plan";
import { toStop } from "@/lib/shipping/stops";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { MAX_QUANTITY } from "@/lib/validation/forms";

// Product page: what delivery to the buyer's default address would cost, and where the vehicle steps up as the
// quantity grows (docs/delivery/estimates.md). Display only: nothing is saved; the cart prices the real order.

type Fail = Exclude<ActionResult, { ok: true }>;

/** One row of "delivery by quantity". amountCentavos null = no rate for that vehicle yet. */
export type DeliveryStep = { fromQty: number; toQty: number; vehicle: string; amountCentavos: number | null };

export type ProductDeliveryEstimate =
  | {
      ok: true;
      kind: "estimate";
      /** Rate-card price for the asked quantity; null when the vehicle has no rate yet. */
      amountCentavos: number | null;
      vehicle: string;
      /** The listing has no packing profile: the supplier's usual parcel weight stood in. */
      rough: boolean;
      /** Where it would go: the buyer's default address city. */
      city: string;
      steps: DeliveryStep[];
    }
  /** Above the last step: too big for one courier trip. steps still shows what one trip can carry. */
  | { ok: true; kind: "too_big"; steps: DeliveryStep[] }
  /** This listing is delivered by the supplier or by quote, never by courier. */
  | { ok: true; kind: "not_courier" }
  /** Signed out, no default address, or the address has no map pin. */
  | { ok: true; kind: "needs_address"; signedIn: boolean }
  /** The supplier has no pickup pin, or no vehicles are set up yet. */
  | { ok: true; kind: "unavailable" };

const input = z.object({ productId: z.string().uuid(), quantity: z.number().int().min(1).max(MAX_QUANTITY) });

export async function estimateProductDelivery(productId: string, quantity: number): Promise<ProductDeliveryEstimate | Fail> {
  const parsed = input.safeParse({ productId, quantity });
  if (!parsed.success) return { ok: false, error: "Enter a whole quantity." };
  const supabase = await createClient();
  const { data: product } = await supabase.from("products").select(`supplier_id, moq, ${PACKING_COLUMNS}`).eq("id", productId).maybeSingle();
  if (!product) return { ok: false, error: "That listing was not found." };
  const packing = packingOf(product);
  if (!packing.byCourier) return { ok: true, kind: "not_courier" };

  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { ok: true, kind: "needs_address", signedIn: false };
  const { data: address } = await supabase
    .from("addresses")
    .select("lat, lng, line1, line2, barangay, city, province, postal_code")
    .eq("is_default", true)
    .maybeSingle();
  const dropoff = address ? toStop(address) : null;
  if (!address || !dropoff) return { ok: true, kind: "needs_address", signedIn: true };

  // Pickup pins are private to each supplier; only the distance leaves the server.
  const [{ data: pickup }, catalog] = await Promise.all([
    createAdminClient()
      .from("supplier_pickup_settings")
      .select("lat, lng, lalamove_service_type, parcel_weight_grams, line1, line2, barangay, city, province, postal_code")
      .eq("supplier_id", product.supplier_id)
      .maybeSingle(),
    getDeliveryCatalog(),
  ]);
  const from = pickup ? toStop(pickup) : null;
  if (!pickup || !from) return { ok: true, kind: "unavailable" };

  const minimumKey = pickup.lalamove_service_type ?? null;
  const plan = planDelivery({
    catalog, lines: [{ quantity, packing }], usualParcelGrams: pickup.parcel_weight_grams, minimumKey, from, to: dropoff,
  });
  if (plan.kind === "unset") return { ok: true, kind: "unavailable" };
  if (plan.kind === "not_courier") return { ok: true, kind: "not_courier" };

  const meters = plan.kind === "vehicle" ? plan.meters : null;
  const table: DeliveryStep[] = steps(packing, catalog.vehicles, catalog.fillPct, minimumKey, Math.max(1, product.moq)).map((s) => {
    const rate = catalog.rates.get(s.vehicle.key);
    return {
      fromQty: s.fromQty, toQty: s.toQty, vehicle: s.vehicle.description,
      amountCentavos: rate && meters !== null ? rateCardCentavos(rate, meters) : null,
    };
  });
  if (plan.kind === "too_big") return { ok: true, kind: "too_big", steps: table };
  return {
    ok: true, kind: "estimate", amountCentavos: plan.estimateCentavos, vehicle: plan.vehicle.description,
    rough: plan.load.rough, city: address.city, steps: table,
  };
}
