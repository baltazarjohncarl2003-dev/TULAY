"use server";

import { updateTag } from "next/cache";
import { z } from "zod";
import { type ActionResult, dbError, parseInput } from "@/lib/action-result";
import { CATALOG_TAG, listLiveProductsByIds, listMySaved } from "@/lib/data/catalog";
import { COMPARE_MAX } from "@/lib/compare";
import { createClient } from "@/lib/supabase/server";
import type { Product, Supplier } from "@/lib/types";
import { packingSchema, productMediaSchema, productReviewSchema, productSchema } from "@/lib/validation/forms";

// Listing workflow. The database checks who may do what (verified owner, verifier admin with MFA),
// the allowed status moves and the tier rules; these actions only validate input and pass it on.

const uuid = z.string().uuid();

function productArgs(d: z.output<typeof productSchema>) {
  return {
    p_category_slug: d.categorySlug,
    p_title: d.title,
    p_description: d.description,
    p_moq: d.moq,
    p_unit: d.unit,
    // The generated types say number; the column is bigint centavos.
    p_indicative_price_centavos: d.indicativePrice as number,
    p_lead_days: d.leadDays as number,
    p_return_class: d.returnClass,
    p_listing_type: d.listingType,
    p_price_tiers: d.priceTiers,
  };
}

/** Creates a draft listing. Retrying with the same idempotencyKey returns the same product. */
export async function createProduct(raw: Record<string, unknown>): Promise<{ ok: true; id: string } | Exclude<ActionResult, { ok: true }>> {
  const input = parseInput(productSchema, raw);
  if (!input.ok) return input;
  if (!input.data.idempotencyKey) return { ok: false, error: "Reload the page and try again." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_product", { p_idempotency_key: input.data.idempotencyKey, ...productArgs(input.data) });
  return error ? (dbError(error) as Exclude<ActionResult, { ok: true }>) : { ok: true, id: data };
}

/** Saves edits. An approved listing stays live and shows the edit at once (owner decision 2026-12-08). */
export async function updateProduct(productId: string, raw: Record<string, unknown>): Promise<ActionResult> {
  if (!uuid.safeParse(productId).success) return { ok: false, error: "Product not found. Reload the page and try again." };
  const input = parseInput(productSchema, raw);
  if (!input.ok) return input;
  const supabase = await createClient();
  const { error } = await supabase.rpc("update_product", { p_product_id: productId, ...productArgs(input.data) });
  if (error) return dbError(error);
  updateTag(CATALOG_TAG);
  return { ok: true };
}

/**
 * Saves a listing's packing profile (docs/delivery/estimates.md): units per carton, carton weight and size, and whether
 * it ships by courier. Logistics data, so it applies at once without review. Verified owner only (database checks).
 */
export async function saveProductPacking(productId: string, raw: Record<string, unknown>): Promise<ActionResult> {
  if (!uuid.safeParse(productId).success) return { ok: false, error: "Product not found. Reload the page and try again." };
  const input = parseInput(packingSchema, raw);
  if (!input.ok) return input;
  const d = input.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_product_packing", {
    p_product_id: productId,
    p_pack_units: d.packUnits,
    // The generated types say number; null clears the profile.
    p_pack_weight_grams: d.packWeightGrams as number,
    p_length_cm: (d.dimsCm?.[0] ?? null) as number,
    p_width_cm: (d.dimsCm?.[1] ?? null) as number,
    p_height_cm: (d.dimsCm?.[2] ?? null) as number,
    p_ships_by_courier: d.shipsByCourier,
  });
  if (error) return dbError(error);
  updateTag(CATALOG_TAG);
  return { ok: true };
}

/** Sends a draft or rejected listing for review. */
export async function submitProduct(productId: string): Promise<ActionResult> {
  if (!uuid.safeParse(productId).success) return { ok: false, error: "Product not found. Reload the page and try again." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("submit_product", { p_product_id: productId });
  return error ? dbError(error) : { ok: true };
}

export async function deleteProduct(productId: string): Promise<ActionResult> {
  if (!uuid.safeParse(productId).success) return { ok: false, error: "Product not found. Reload the page and try again." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("archive_product", { p_product_id: productId });
  if (error) return dbError(error);
  updateTag(CATALOG_TAG);
  return { ok: true };
}

/** Brings back an archived listing as it was before it was deleted; the database decides which status it returns to. */
export async function restoreProduct(productId: string): Promise<ActionResult> {
  if (!uuid.safeParse(productId).success) return { ok: false, error: "Product not found. Reload the page and try again." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("restore_product", { p_product_id: productId });
  if (error) return dbError(error);
  updateTag(CATALOG_TAG);
  return { ok: true };
}

/** Admin: approve or reject a pending listing (or take a live one down by rejecting it). */
export async function reviewProduct(raw: Record<string, unknown>): Promise<ActionResult> {
  const input = parseInput(productReviewSchema, raw);
  if (!input.ok) return input;
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_review_product", {
    p_product_id: input.data.productId,
    p_status: input.data.status,
    p_reason: input.data.reason,
  });
  if (error) return dbError(error);
  updateTag(CATALOG_TAG);
  return { ok: true };
}

/**
 * Records an image the browser already uploaded to product-media/<supplierId>/<productId>/<file>.
 * RLS only allows the verified owner; on a live listing the change shows at once.
 */
export async function addProductMedia(raw: Record<string, unknown>): Promise<ActionResult> {
  const input = parseInput(productMediaSchema, raw);
  if (!input.ok) return input;
  const { productId, storagePath } = input.data;
  if (storagePath.split("/")[1] !== productId) return { ok: false, error: "That file could not be used. Upload it again." };
  const supabase = await createClient();
  const { count } = await supabase.from("product_media").select("id", { count: "exact", head: true }).eq("product_id", productId);
  const { error } = await supabase.from("product_media").insert({ product_id: productId, storage_path: storagePath, sort_order: count ?? 0 });
  if (error && error.code !== "23505") return dbError(error); // 23505: same file recorded twice (retry)
  updateTag(CATALOG_TAG);
  return { ok: true };
}

/** Removes an image row and its file. RLS limits both to the owner. */
export async function removeProductMedia(storagePath: string): Promise<ActionResult> {
  if (!productMediaSchema.shape.storagePath.safeParse(storagePath).success) return { ok: false, error: "That file could not be used. Upload it again." };
  const supabase = await createClient();
  const { data, error } = await supabase.from("product_media").delete().eq("storage_path", storagePath).select("id");
  if (error) return dbError(error);
  if (data.length === 0) return { ok: false, error: "Image not found. Reload the page and try again." };
  await supabase.storage.from("product-media").remove([storagePath]);
  updateTag(CATALOG_TAG);
  return { ok: true };
}

/** Header search suggestions: up to 6 live listing titles for a query of 2+ characters. */
export async function suggestListings(q: string): Promise<string[]> {
  const query = typeof q === "string" ? q.trim().slice(0, 100) : "";
  if (query.length < 2) return [];
  const supabase = await createClient();
  const { data: rows } = await supabase.rpc("search_catalog", { p_query: query, p_page_size: 6 });
  if (!rows?.length) return [];
  const { data } = await supabase.from("products").select("id, title").in("id", rows.map((r) => r.product_id));
  const title = new Map((data ?? []).map((p) => [p.id, p.title]));
  return rows.flatMap((r) => (title.has(r.product_id) ? [title.get(r.product_id)!] : []));
}

/** The signed-in user's saved ids, or null for visitors. Lets static pages load saves after mount. */
export async function getMySaved(): Promise<{ products: string[]; suppliers: string[] } | null> {
  return listMySaved();
}

const compareIdsSchema = z.array(uuid).max(COMPARE_MAX);

/** The live products among the given ids (compare page). Ids that are not live are left out. */
export async function fetchCompareProducts(ids: string[]): Promise<{ products: Product[]; suppliers: Supplier[] }> {
  const parsed = compareIdsSchema.safeParse(ids);
  if (!parsed.success) return { products: [], suppliers: [] };
  return listLiveProductsByIds(parsed.data);
}

const savedSchema = z.object({ kind: z.enum(["product", "supplier"]), targetId: uuid, saved: z.boolean() });

/** Signed-in save / unsave. Saving twice is harmless (primary key). */
export async function setSaved(raw: Record<string, unknown>): Promise<ActionResult> {
  const input = parseInput(savedSchema, raw);
  if (!input.ok) return input;
  const { kind, targetId, saved } = input.data;
  const supabase = await createClient();
  const { error } = saved
    ? await supabase.from("saved_items").upsert({ kind, target_id: targetId }, { onConflict: "user_id,kind,target_id", ignoreDuplicates: true })
    : await supabase.from("saved_items").delete().eq("kind", kind).eq("target_id", targetId);
  return error ? dbError(error) : { ok: true };
}
