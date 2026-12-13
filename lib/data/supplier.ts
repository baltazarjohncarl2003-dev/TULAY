import "server-only";
import { splitBalanceDue } from "@/lib/order-display";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { logoUrl } from "@/lib/data/catalog";
import { getCourier } from "@/lib/shipping";
import type { Vehicle } from "@/lib/shipping/types";
import type { Database } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";
import type { BusinessType, Order } from "@/lib/types";

export type SupplierStatus = Database["public"]["Enums"]["supplier_status"];
export type SupplierDocumentKind = Database["public"]["Enums"]["supplier_document_kind"];

export type SupplierApplication = {
  id: string;
  businessName: string;
  legalName: string;
  categorySlug: string;
  city: string;
  province: string;
  moq: number;
  leadDays: number;
  description: string;
  businessType: BusinessType;
  yearsOperating: number | null;
  status: SupplierStatus;
  submittedAt: string;
  reviewedAt: string | null;
  logoUrl: string | null;
  /** Newest first. */
  history: { toStatus: SupplierStatus; reason: string; createdAt: string }[];
  documents: { id: string; kind: SupplierDocumentKind; fileName: string; storagePath: string; createdAt: string }[];
};

/** The signed-in supplier's application, or null if they haven't applied yet. */
export async function getMyApplication(): Promise<SupplierApplication | null> {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (!user.supplier) return null;
  const supabase = await createClient();
  const { data: s, error } = await supabase
    .from("suppliers")
    .select(
      // Named columns: owner_id is not readable (audit 2026-12-01, D2), so "*" would be refused.
      "id, business_name, legal_name, city, province, moq, lead_days, description, business_type, years_operating, status, submitted_at, reviewed_at, logo_path, categories(slug), supplier_status_history(to_status, reason, created_at), supplier_documents(id, kind, file_name, storage_path, created_at)",
    )
    .eq("id", user.supplier.id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!s) return null;
  return {
    id: s.id,
    businessName: s.business_name,
    legalName: s.legal_name,
    categorySlug: s.categories?.slug ?? "",
    city: s.city,
    province: s.province,
    moq: s.moq,
    leadDays: s.lead_days,
    description: s.description,
    businessType: s.business_type,
    yearsOperating: s.years_operating,
    status: s.status,
    submittedAt: s.submitted_at,
    reviewedAt: s.reviewed_at,
    logoUrl: logoUrl(s.logo_path),
    history: s.supplier_status_history
      .map((h) => ({ toStatus: h.to_status, reason: h.reason, createdAt: h.created_at }))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    documents: s.supplier_documents
      .map((d) => ({ id: d.id, kind: d.kind, fileName: d.file_name, storagePath: d.storage_path, createdAt: d.created_at }))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
  };
}

/** The signed-in user's supplier id, or null when they have not applied (from the per-request identity read). */
export async function mySupplierId(): Promise<string | null> {
  return (await getSessionUser())?.supplier?.id ?? null;
}

/** Links to the supplier's own uploaded documents, valid for an hour (storage RLS: owner and verifiers only). */
export async function signedDocumentUrls(paths: string[]): Promise<Record<string, string>> {
  if (!paths.length) return {};
  const supabase = await createClient();
  const { data } = await supabase.storage.from("supplier-documents").createSignedUrls(paths, 3600);
  return Object.fromEntries((data ?? []).flatMap((d) => (d.path && d.signedUrl ? [[d.path, d.signedUrl]] : [])));
}

/**
 * What an order is waiting on, for the supplier's lists and work queue. `action` = the supplier must act now.
 * Mirrors the buttons in fulfilment-actions.tsx; the database still checks every step.
 */
export function nextStep(o: Order): { label: string; action: boolean } | null {
  const paid = o.status === "paid" || o.status === "confirmed";
  const ship = o.fulfilmentMode === "courier" ? "Book courier pickup" : o.fulfilmentMode === "buyer_pickup" ? "Mark ready for pickup" : "Mark as handed over";
  if (paid && o.custom && !o.proofApprovedAt) {
    const last = o.proofs.at(-1);
    if (!o.artwork.length) return { label: "Waiting for the buyer's artwork", action: false };
    if (last?.status === "sent") return { label: "Waiting for the buyer to review the proof", action: false };
    return { label: last ? "Send a revised proof" : "Send proof", action: true };
  }
  if (paid && o.custom) return { label: "Start production", action: true };
  if ((paid || o.status === "in_production") && !o.shipment) {
    if (o.courierBookingClaimedAt) return { label: "Booking under review. Do not book again.", action: false };
    if (splitBalanceDue(o)) return { label: "Waiting for the buyer to pay the balance", action: false };
    if (o.shippingDueCentavos > 0) return { label: "Waiting for the buyer to pay the delivery difference", action: false };
  }
  if (paid || o.status === "in_production") return o.shipment ? null : { label: ship, action: true };
  if (o.status === "shipped" && o.fulfilmentMode !== "courier") {
    return o.deliveryClaimedAt
      ? { label: "Waiting for the buyer to confirm", action: false }
      : { label: o.fulfilmentMode === "buyer_pickup" ? "Mark picked up" : "Mark delivered", action: true };
  }
  return null;
}

export type ShippingZone = Database["public"]["Enums"]["shipping_zone"];

/** The caller's own courier fee per zone in centavos; a missing zone uses the platform flat fee. */
export type PickupSettings = Database["public"]["Tables"]["supplier_pickup_settings"]["Row"];

/** Verified supplier: pickup settings for Ninja Van bookings. */
export async function getMyNinjaVan(): Promise<{ pickup: PickupSettings | null }> {
  const [supabase, sid] = await Promise.all([createClient(), mySupplierId()]);
  if (!sid) return { pickup: null };
  const { data: pickup } = await supabase.from("supplier_pickup_settings").select("*").eq("supplier_id", sid).maybeSingle();
  return { pickup };
}

/** Lalamove vehicle choices for the pickup card; empty when the courier has none or the call fails. */
export async function getCourierVehicles(): Promise<Vehicle[]> {
  try {
    return (await getCourier().vehicles?.()) ?? [];
  } catch (e) {
    console.error("getCourierVehicles failed", e);
    return [];
  }
}

export async function getMyShippingRates(): Promise<{ rates: Partial<Record<ShippingZone, number>>; flatFeeCentavos: number }> {
  const supabase = await createClient();
  const [sid, { data: flat }] = await Promise.all([
    mySupplierId(),
    supabase.from("platform_settings").select("value").eq("key", "shipping_flat_fee_centavos").maybeSingle(),
  ]);
  const { data, error } = sid
    ? await supabase.from("supplier_shipping_rates").select("zone, fee_centavos").eq("supplier_id", sid)
    : { data: [], error: null };
  if (error) throw new Error(error.message);
  return {
    rates: Object.fromEntries(data.map((r) => [r.zone, r.fee_centavos])),
    flatFeeCentavos: typeof flat?.value === "number" ? flat.value : 0,
  };
}
