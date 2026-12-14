"use server";

import { updateTag } from "next/cache";
import { z } from "zod";
import { type ActionResult, dbError, parseInput } from "@/lib/action-result";
import { CATALOG_TAG } from "@/lib/data/catalog";
import { unreadNotificationIds } from "@/lib/data/notifications";
import { moderateRequest } from "@/lib/ai/moderate";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import {
  counterOfferSchema,
  discoverySchema,
  messageSchema,
  quoteSchema,
  rfqAttachmentsSchema,
  rfqDraftSchema,
  rfqSchema,
  selectSupplierSchema,
} from "@/lib/validation/forms";

// RFQ workflow. The database decides who may act and which status moves are allowed
// (see supabase/migrations/*_deals.sql); these actions validate input and pass it on.

type Fail = Exclude<ActionResult, { ok: true }>;
const uuid = z.string().uuid();
const notFound: Fail = { ok: false, error: "That record was not found. Reload the page and try again." };

/**
 * Saves a request. `submit` = false keeps it a draft (only the product name is required);
 * true checks every field and sends it to BUYSON review. New requests need `idempotencyKey`.
 * `attachments` (staged uploads in the caller's `rfq-files` folder) replaces the request's files; leave it out to
 * keep them. A failure after the request itself was saved still returns its `id`.
 */
export async function saveRfq(
  rfqId: string | null,
  raw: Record<string, unknown>,
  submit: boolean,
  attachments?: unknown,
): Promise<{ ok: true; id: string; posted?: boolean; reason?: string } | (Fail & { id?: string })> {
  if (rfqId !== null && !uuid.safeParse(rfqId).success) return notFound;
  const input = submit ? parseInput(rfqSchema, raw) : parseInput(rfqDraftSchema, raw);
  if (!input.ok) return input;
  const d = input.data;
  if (rfqId === null && !d.idempotencyKey) return { ok: false, error: "Reload the page and try again." };
  let files: z.output<typeof rfqAttachmentsSchema> | undefined;
  if (attachments !== undefined) {
    const parsed = rfqAttachmentsSchema.safeParse(attachments);
    if (!parsed.success) return { ok: false, error: "Those files cannot be attached. Please upload them again." };
    files = parsed.data; // set_rfq_attachments checks the caller uploaded each one
  }
  const supabase = await createClient();
  const save = (id: string | null, sendForReview: boolean) =>
    supabase.rpc("save_rfq", {
      p_rfq_id: id as string, // null creates; the generated types do not mark it nullable
      p_idempotency_key: (d.idempotencyKey ?? null) as string, // undefined would drop the argument and miss the function
      p_product: d.product,
      p_category_slug: d.categorySlug ?? "",
      p_description: d.description,
      p_specs: d.specs,
      p_quantity: d.quantity as number,
      p_unit: d.unit,
      p_city: d.city,
      p_province: d.province,
      p_required_by: (d.requiredBy ?? null) as string,
      p_budget_centavos: d.budget as number,
      p_sharing_consent: d.sharingConsent,
      p_delivery_preference: d.deliveryPreference,
      p_needs_bir_invoice: d.needsBirInvoice,
      p_submit: sendForReview,
    });
  // With files, save as a draft first and send for review last: files are locked once a request is in review,
  // so any failure on the way leaves an editable draft (a retry with the same idempotency key finds it).
  const { data, error } = await save(rfqId, submit && !files);
  if (error) return dbError(error) as Fail;
  if (files) {
    const set = await supabase.rpc("set_rfq_attachments", { p_rfq_id: data, p_files: files });
    if (set.error) {
      return { ok: false, error: `Your request was saved, but its files were not: ${(dbError(set.error) as Fail).error}`, id: data };
    }
    // shortcut: staged uploads that were never posted are not cleaned up (capped per buyer); add a sweep if buyers hit the cap.
    if (set.data.length) {
      const gone = await supabase.storage.from("rfq-files").remove(set.data);
      if (gone.error) console.error("rfq-files cleanup failed", gone.error.message);
    }
  }
  const board = await supabase.rpc("set_rfq_board", { p_rfq_id: data, p_on: d.publicBoard });
  if (board.error) return { ...(dbError(board.error) as Fail), id: data };
  if (files && submit) {
    const sent = await save(data, true);
    if (sent.error) return { ...(dbError(sent.error) as Fail), id: data };
  }
  if (!submit) return { ok: true, id: data };
  return { ok: true, id: data, ...(await autoReview(data)) };
}

/**
 * No manual review (owner, 2026-12-14). The banned-words list already blocked the save if it matched (database
 * trigger); BUYSON AI then checks for items or purposes that are not allowed. Clean: the request goes live and
 * opted-in matching suppliers are invited. Flagged: it goes back to the buyer with the reason. The decision runs
 * with the service role, so nobody can post a request without this check. The AI being unavailable lets the
 * request through on the words list alone (support can still take it down).
 */
async function autoReview(rfqId: string): Promise<{ posted: boolean; reason: string }> {
  const notYet = { posted: false, reason: "Your request was saved but not posted yet. Open it and choose Check Again." };
  try {
    const admin = createAdminClient();
    // Check the text as stored, not as sent: the row is what suppliers will see.
    const { data: row, error: readError } = await admin.rpc("system_rfq_text", { p_rfq_id: rfqId }).single();
    if (readError) throw new Error(readError.message);
    if (row.status !== "under_review") return { posted: row.status !== "needs_information" && row.status !== "draft", reason: "" };
    const verdict = await moderateRequest({ product: row.product, description: row.description, specs: row.specs });
    const flagged = verdict?.flagged === true;
    const { data, error } = await admin.rpc("system_review_rfq", { p_rfq_id: rfqId, p_flagged: flagged, p_reason: verdict?.reason ?? "" });
    if (error) throw new Error(error.message);
    return { posted: data !== "needs_information", reason: flagged ? (verdict?.reason ?? "") : "" };
  } catch (e) {
    console.error("automatic request check failed", e);
    return notYet;
  }
}

/** Buyer: run the automatic check again on a request it did not finish (still "Being checked"). */
export async function recheckRfq(rfqId: string): Promise<ActionResult> {
  if (!uuid.safeParse(rfqId).success) return notFound;
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return notFound;
  const { data } = await supabase.from("rfqs").select("id, status").eq("id", rfqId).eq("buyer_id", auth.user.id).maybeSingle();
  if (!data) return notFound;
  if (data.status !== "under_review") return { ok: true };
  const result = await autoReview(rfqId);
  if (result.posted) return { ok: true };
  return result.reason === "" ? { ok: true } : { ok: true, notice: `Not posted: ${result.reason}` };
}

export async function cancelRfq(rfqId: string, reason = ""): Promise<ActionResult> {
  if (!uuid.safeParse(rfqId).success) return notFound;
  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_rfq", { p_rfq_id: rfqId, p_reason: String(reason).slice(0, 500) });
  return error ? dbError(error) : { ok: true };
}

const takeDownSchema = z.object({ rfqId: uuid, reason: z.string().trim().min(3, "Give the buyer a reason").max(500) });

/** Admin (support): take down a live request that should not be on BUYSON; the buyer is told why. */
export async function takeDownRfq(raw: Record<string, unknown>): Promise<ActionResult> {
  const input = parseInput(takeDownSchema, raw);
  if (!input.ok) return input;
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_take_down_rfq", { p_rfq_id: input.data.rfqId, p_reason: input.data.reason });
  return error ? dbError(error) : { ok: true };
}

/** Supplier: accept or decline an invitation. */
export async function respondInvite(rfqId: string, accept: boolean): Promise<ActionResult> {
  if (!uuid.safeParse(rfqId).success) return notFound;
  const supabase = await createClient();
  const { error } = await supabase.rpc("respond_rfq_invite", { p_rfq_id: rfqId, p_accept: accept === true });
  return error ? dbError(error) : { ok: true };
}

/** Supplier: a new quote or revision. Needs `idempotencyKey`; a retry returns the same quote. */
export async function submitQuote(rfqId: string, raw: Record<string, unknown>): Promise<ActionResult> {
  if (!uuid.safeParse(rfqId).success) return notFound;
  const input = parseInput(quoteSchema, raw);
  if (!input.ok) return input;
  const q = input.data;
  if (!q.idempotencyKey) return { ok: false, error: "Reload the page and try again." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("submit_quote", {
    p_rfq_id: rfqId,
    p_idempotency_key: q.idempotencyKey,
    p_quantity: q.quantity,
    p_unit_price_centavos: q.unitPrice as number,
    // null = the supplier left the fee blank (not zero); the generated types do not mark these nullable.
    p_setup_fee_centavos: q.setupFee as number,
    p_shipping_fee_centavos: q.shippingFee as number,
    p_tax_centavos: q.tax as number,
    p_lead_days: q.leadDays,
    p_valid_until: q.validUntil,
    p_payment_terms: q.paymentTerms,
    p_notes: q.notes,
    p_delivery_terms: q.deliveryTerms,
    p_bir_invoice: q.birInvoice,
    p_price_tiers: q.priceTiers,
    p_downpayment_percent: q.downpaymentPercent,
  });
  return error ? dbError(error) : { ok: true };
}

/** Either side: counteroffer on the supplier's latest quote. Needs `idempotencyKey`. */
export async function sendCounter(rfqId: string, supplierId: string, raw: Record<string, unknown>): Promise<ActionResult> {
  if (!uuid.safeParse(rfqId).success || !uuid.safeParse(supplierId).success) return notFound;
  const input = parseInput(counterOfferSchema, raw);
  if (!input.ok) return input;
  const c = input.data;
  if (!c.idempotencyKey) return { ok: false, error: "Reload the page and try again." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("make_offer", {
    p_rfq_id: rfqId,
    p_supplier_id: supplierId,
    p_idempotency_key: c.idempotencyKey,
    p_action: "counter",
    p_related_offer_id: null as unknown as string, // the database links the open counter it answers
    p_quantity: c.quantity,
    p_unit_price_centavos: c.unitPrice as number,
    p_lead_days: c.leadDays,
    p_payment_terms: c.paymentTerms,
    p_message: c.message,
  });
  return error ? dbError(error) : { ok: true };
}

const answerSchema = z.object({
  rfqId: uuid,
  supplierId: uuid,
  offerId: uuid,
  accept: z.boolean(),
  idempotencyKey: uuid,
  message: z.string().trim().max(1000).optional().default(""),
});

/** Either side: accept or decline the other party's open counteroffer (its terms are copied). */
export async function answerCounter(raw: Record<string, unknown>): Promise<ActionResult> {
  const input = parseInput(answerSchema, raw);
  if (!input.ok) return input;
  const a = input.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("make_offer", {
    p_rfq_id: a.rfqId,
    p_supplier_id: a.supplierId,
    p_idempotency_key: a.idempotencyKey,
    p_action: a.accept ? "accept" : "decline",
    p_related_offer_id: a.offerId,
    p_quantity: null as unknown as number,
    p_unit_price_centavos: null as unknown as number,
    p_lead_days: null as unknown as number,
    p_payment_terms: null as unknown as string,
    p_message: a.message,
  });
  return error ? dbError(error) : { ok: true };
}

/** Buyer: record the deal on a supplier's latest valid quote (optionally on an accepted counteroffer). */
export async function selectSupplier(rfqId: string, quoteId: string, raw: Record<string, unknown>): Promise<ActionResult> {
  if (!uuid.safeParse(rfqId).success || !uuid.safeParse(quoteId).success) return notFound;
  const input = parseInput(selectSupplierSchema, raw);
  if (!input.ok) return input;
  const offerId = input.data.acceptedOfferId;
  if (offerId && !uuid.safeParse(offerId).success) return { ok: false, error: "That counteroffer was not found. Reload the page and try again." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("select_supplier", {
    p_rfq_id: rfqId,
    p_quote_id: quoteId,
    p_offer_id: (offerId || null) as string,
  });
  return error ? dbError(error) : { ok: true };
}

/** Buyer or invited supplier: a message in the RFQ thread with that supplier. */
export async function sendRfqMessage(rfqId: string, supplierId: string, raw: Record<string, unknown>, idempotencyKey: string): Promise<ActionResult> {
  if (!uuid.safeParse(rfqId).success || !uuid.safeParse(supplierId).success) return notFound;
  if (!uuid.safeParse(idempotencyKey).success) return { ok: false, error: "Reload the page and try again." };
  const input = parseInput(messageSchema, raw);
  if (!input.ok) return input;
  const supabase = await createClient();
  const { error } = await supabase.rpc("send_rfq_message", { p_rfq_id: rfqId, p_supplier_id: supplierId, p_body: input.data.body, p_idempotency_key: idempotencyKey });
  return error ? dbError(error) : { ok: true };
}

/** Marks one workspace's unread notifications read ("buyer" or "supplier"); anything else (the admin list) marks all. */
export async function markNotificationsRead(side?: unknown): Promise<ActionResult> {
  const supabase = await createClient();
  let ids: number[] | undefined;
  if (side === "buyer" || side === "supplier") {
    ids = await unreadNotificationIds(side);
    if (!ids.length) return { ok: true };
  }
  const { error } = await supabase.rpc("mark_notifications_read", ids ? { p_ids: ids } : {});
  return error ? dbError(error) : { ok: true };
}

/** Supplier: matching preferences (auto-invites, delivery areas, keywords, max quantity). RLS: own row only. */
export async function saveDiscovery(raw: Record<string, unknown>): Promise<ActionResult> {
  const input = parseInput(discoverySchema, raw);
  if (!input.ok) return input;
  const d = input.data;
  const areas = [...new Set(d.deliveryAreas.split(",").map((a) => a.trim()).filter(Boolean))];
  if (areas.length > 30 || areas.some((a) => a.length > 100)) return { ok: false, error: "Up to 30 areas, 100 characters each." };
  const supabase = await createClient();
  const { data: sid } = await supabase.rpc("my_supplier_id"); // owner_id is not readable (D2)
  if (!sid) return { ok: false, error: "Start Selling first to set up your store." };
  const { data, error } = await supabase
    .from("suppliers")
    .update({ auto_invites: d.autoInvites, delivery_areas: areas, keywords: d.keywords, max_quantity: d.maxQuantity })
    .eq("id", sid)
    .select("id");
  if (error) return dbError(error);
  if (!data.length) return { ok: false, error: "Start Selling first to set up your store." };
  updateTag(CATALOG_TAG);
  return { ok: true };
}
