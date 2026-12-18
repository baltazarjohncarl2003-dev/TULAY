import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { cache } from "react";
import { z } from "zod";
import { getSessionUser } from "@/lib/auth";
import type { BusinessType, PriceTier, Product, Supplier } from "@/lib/types";
import type { Database } from "@/lib/supabase/database.types";
import { createPublicClient } from "@/lib/supabase/public";
import { createClient } from "@/lib/supabase/server";

// Reads for the public catalog, storefronts, the supplier's own listings and the admin queue.
// Public catalog reads run as an anonymous visitor and are cached for everyone (tag CATALOG_TAG,
// about a minute); the rest run as the caller, so RLS decides what each person sees.
// Rows map onto the existing Product / Supplier shapes so components keep their props.

/** Cache tag for every public catalog read; actions that change a live listing or supplier call updateTag(CATALOG_TAG). */
export const CATALOG_TAG = "catalog";

/**
 * Marks a "use cache" read as public catalog data: shared by all visitors, refreshed within a minute of a
 * visit. Kept up to 7 days so the first visitor after a quiet spell gets the old page while it refreshes,
 * instead of waiting for a rebuild (owner, 2026-12-01). In-app edits call updateTag(CATALOG_TAG) at once.
 */
function catalogCache() {
  cacheTag(CATALOG_TAG);
  cacheLife({ stale: 300, revalidate: 60, expire: 7 * 24 * 60 * 60 });
}

type DbSupplierStatus = Database["public"]["Enums"]["supplier_status"];

// owner_id is not readable by visitors, so ownerId is always "" here.
export const SUPPLIER_COLUMNS =
  "id, business_name, legal_name, city, province, moq, lead_days, description, status, business_type, years_operating, delivery_areas, keywords, max_quantity, auto_invites, restocking_fee_bps, logo_path, categories(slug)" as const;
const PRODUCT_COLUMNS =
  "id, supplier_id, title, description, moq, unit, indicative_price_centavos, lead_days, status, return_class, listing_type, created_at, stock, pack_units, pack_weight_grams, pack_length_cm, pack_width_cm, pack_height_cm, ships_by_courier, categories(slug), product_media(storage_path, sort_order)" as const;

export type CatalogSort = "relevance" | "newest" | "oldest" | "price_asc" | "price_desc" | "moq" | "name";
export type CatalogSearch = {
  q?: string;
  /** Category slug; a parent includes its children. */
  category?: string;
  listingType?: "product" | "service";
  businessType?: BusinessType;
  province?: string;
  minCentavos?: number | null;
  maxCentavos?: number | null;
  maxMoq?: number | null;
  sort?: CatalogSort;
  page?: number;
  pageSize?: number;
};
export type ProductHit = { product: Product; supplier: Supplier; score: number };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Public URL of a file in the public product-media bucket. */
export function mediaUrl(storagePath: string): string {
  return `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/product-media/${storagePath}`;
}

/** Public URL of a file in the public supplier-logos bucket, or null. */
export function logoUrl(storagePath: string | null): string | null {
  return storagePath ? `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/supplier-logos/${storagePath}` : null;
}

/** Public summary of the supplier status; "verified" is the admin approval (badge "Verified supplier"). */
function supplierStatus(s: DbSupplierStatus): Supplier["status"] {
  if (s === "verified") return "verified";
  if (s === "rejected") return "rejected";
  if (s === "suspended" || s === "restricted") return "suspended";
  return "pending";
}

type SupplierRow = {
  id: string; business_name: string; legal_name: string; city: string; province: string; moq: number; lead_days: number;
  description: string; status: DbSupplierStatus; business_type: BusinessType; years_operating: number | null;
  delivery_areas: string[]; keywords: string; max_quantity: number | null; auto_invites: boolean; restocking_fee_bps: number; logo_path: string | null; categories: { slug: string } | null;
};
export function toSupplier(s: SupplierRow): Supplier {
  return {
    id: s.id, ownerId: "", businessName: s.business_name, legalName: s.legal_name, categorySlug: s.categories?.slug ?? "",
    city: s.city, province: s.province, description: s.description, moq: s.moq, leadDays: s.lead_days,
    status: supplierStatus(s.status), deliveryAreas: s.delivery_areas, keywords: s.keywords,
    autoInvites: s.auto_invites,
    restockingFeeBps: s.restocking_fee_bps,
    maxQuantity: s.max_quantity, businessType: s.business_type, yearsOperating: s.years_operating,
    logoUrl: logoUrl(s.logo_path),
  };
}

type ProductRow = {
  id: string; supplier_id: string; title: string; description: string; moq: number; unit: Product["unit"];
  indicative_price_centavos: number | null; lead_days: number | null; status: Product["status"];
  return_class: Product["returnClass"]; listing_type: Product["listingType"]; created_at: string;
  stock: number | null; categories: { slug: string } | null; product_media: { storage_path: string; sort_order: number }[];
  pack_units: number; pack_weight_grams: number | null; pack_length_cm: number | null; pack_width_cm: number | null;
  pack_height_cm: number | null; ships_by_courier: boolean;
};
type VariantRow = { id: string; name: string; price_delta_centavos: number; stock: number | null; active: boolean; sort_order: number };
const VARIANT_COLUMNS = "product_variants(id, name, price_delta_centavos, stock, active, sort_order)" as const;

function toProduct(
  p: ProductRow,
  tiers?: { min_qty: number; unit_price_centavos: number }[],
  variants?: VariantRow[],
): Product {
  const imageUrls = [...p.product_media].sort((a, b) => a.sort_order - b.sort_order).map((m) => mediaUrl(m.storage_path));
  return {
    id: p.id, supplierId: p.supplier_id, categorySlug: p.categories?.slug ?? "", title: p.title, description: p.description,
    moq: p.moq, unit: p.unit, indicativePriceCentavos: p.indicative_price_centavos, leadDays: p.lead_days,
    imageUrl: imageUrls[0] ?? null, imageUrls, status: p.status, returnClass: p.return_class, createdAt: p.created_at,
    listingType: p.listing_type, stock: p.stock,
    packing: {
      units: p.pack_units, weightGrams: p.pack_weight_grams, byCourier: p.ships_by_courier,
      dimsCm: p.pack_length_cm !== null && p.pack_width_cm !== null && p.pack_height_cm !== null
        ? [p.pack_length_cm, p.pack_width_cm, p.pack_height_cm] : null,
    },
    variants: variants
      ?.filter((v) => v.active)
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((v) => ({ id: v.id, name: v.name, priceDeltaCentavos: v.price_delta_centavos, stock: v.stock })),
    priceTiers: tiers
      ?.map((t): PriceTier => ({ minQty: t.min_qty, unitPriceCentavos: t.unit_price_centavos }))
      .sort((a, b) => a.minQty - b.minQty),
  };
}

function fail(error: { message: string }): never {
  throw new Error(error.message);
}

// ---------------------------------------------------------------- public catalog

// Categories: use the static tree in lib/categories.ts (it mirrors the migration).

/** Live listings (approved, verified supplier) among the given ids, with price tiers and options; ids that are not live are simply absent. */
export async function listLiveProductsByIds(ids: string[]): Promise<{ products: Product[]; suppliers: Supplier[] }> {
  const valid = [...new Set(ids.filter((id) => UUID.test(id)))];
  if (valid.length === 0) return { products: [], suppliers: [] };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("products")
    .select(`${PRODUCT_COLUMNS}, price_tiers(min_qty, unit_price_centavos), ${VARIANT_COLUMNS}, suppliers!inner(${SUPPLIER_COLUMNS})`)
    .in("id", valid)
    .eq("status", "approved")
    .eq("suppliers.status", "verified");
  if (error) fail(error);
  const suppliers = new Map<string, Supplier>();
  for (const p of data) if (p.suppliers) suppliers.set(p.suppliers.id, toSupplier(p.suppliers));
  return { products: data.map((p) => toProduct(p, p.price_tiers, p.product_variants)), suppliers: [...suppliers.values()] };
}

/** A listing as a small tile (supplier rows and cards): enough to show and link it. */
export type ListingTile = Pick<Product, "id" | "title" | "imageUrl" | "categorySlug" | "indicativePriceCentavos" | "moq" | "unit">;
export type CatalogOverview = {
  /** Live listings per category slug (children counted under their own slug). */
  categoryCounts: Record<string, number>;
  hasServices: boolean;
  /** Each verified supplier's 4 newest live listings, newest first; suppliers without one are absent. */
  tilesBySupplier: Record<string, ListingTile[]>;
};

// The shape public.catalog_overview() builds; parsed so a change in the function shows as an error.
const overviewSchema = z.object({
  categories: z.record(z.string(), z.number().int()),
  has_services: z.boolean(),
  tiles: z.record(
    z.string(),
    z.array(
      z.object({
        id: z.string(),
        title: z.string(),
        category_slug: z.string(),
        price_centavos: z.number().int().nullable(),
        moq: z.number().int(),
        unit: z.enum(["pcs", "boxes", "packs", "sets", "kg"]),
        image_path: z.string().nullable(),
      }),
    ),
  ),
});

/** Catalog counts and supplier tiles in one small read, whatever the catalog size. Cached for all visitors. */
export async function getCatalogOverview(): Promise<CatalogOverview> {
  "use cache";
  catalogCache();
  const { data, error } = await createPublicClient().rpc("catalog_overview");
  if (error) fail(error);
  const o = overviewSchema.parse(data);
  const tilesBySupplier: Record<string, ListingTile[]> = {};
  for (const [supplierId, tiles] of Object.entries(o.tiles)) {
    tilesBySupplier[supplierId] = tiles.map((t) => ({
      id: t.id,
      title: t.title,
      categorySlug: t.category_slug,
      indicativePriceCentavos: t.price_centavos,
      moq: t.moq,
      unit: t.unit,
      imageUrl: t.image_path ? mediaUrl(t.image_path) : null,
    }));
  }
  return { categoryCounts: o.categories, hasServices: o.has_services, tilesBySupplier };
}

/** Live listing count per category slug (children counted under their own slug). */
export async function countLiveByCategory(): Promise<Record<string, number>> {
  return (await getCatalogOverview()).categoryCounts;
}

/** Ids of suppliers with a live listing matching a search (same match as searchProducts). Cached for all visitors. */
export async function searchSupplierIds(q: string): Promise<string[]> {
  "use cache";
  catalogCache();
  if (!q.trim()) return [];
  const { data, error } = await createPublicClient().rpc("search_catalog_supplier_ids", { p_query: q });
  if (error) fail(error);
  return data ?? [];
}

/** Id and date of every live listing, newest first, for the sitemap. Read in pages of 1,000 (the API row limit). */
export async function listLiveProductRefs(): Promise<{ id: string; createdAt: string }[]> {
  "use cache";
  catalogCache();
  const supabase = createPublicClient();
  const out: { id: string; createdAt: string }[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase
      .from("products")
      .select("id, created_at, suppliers!inner(status)")
      .eq("status", "approved")
      .eq("suppliers.status", "verified")
      .order("created_at", { ascending: false })
      .order("id")
      .range(from, from + 999);
    if (error) fail(error);
    out.push(...data.map((p) => ({ id: p.id, createdAt: p.created_at })));
    if (data.length < 1000) return out;
  }
}

/** One page of live listings, ranked or sorted by the database (search_catalog). */
export async function searchProducts(s: CatalogSearch = {}): Promise<{ hits: ProductHit[]; total: number }> {
  "use cache";
  catalogCache();
  const supabase = createPublicClient();
  const page = Math.max(1, s.page ?? 1);
  const { data: rows, error } = await supabase.rpc("search_catalog", {
    p_query: s.q ?? "",
    p_category_slug: s.category || undefined,
    p_listing_type: s.listingType,
    p_business_type: s.businessType,
    p_province: s.province || undefined,
    p_min_price_centavos: s.minCentavos ?? undefined,
    p_max_price_centavos: s.maxCentavos ?? undefined,
    p_max_moq: s.maxMoq ?? undefined,
    p_sort: s.sort ?? "relevance",
    p_page: page,
    p_page_size: s.pageSize ?? 12,
  });
  if (error) fail(error);
  if (rows.length === 0) return page > 1 ? searchProducts({ ...s, page: 1 }) : { hits: [], total: 0 };

  const { data, error: e2 } = await supabase
    .from("products")
    .select(`${PRODUCT_COLUMNS}, suppliers(${SUPPLIER_COLUMNS})`)
    .in("id", rows.map((r) => r.product_id));
  if (e2) fail(e2);
  const byId = new Map(data.map((p) => [p.id, p]));
  const hits = rows.flatMap((r) => {
    const p = byId.get(r.product_id);
    return p?.suppliers ? [{ product: toProduct(p), supplier: toSupplier(p.suppliers), score: r.score }] : [];
  });
  return { hits, total: Number(rows[0].total_count) };
}

/** A live listing with its tiers and supplier, or null if it is not public (owners and admins also see their own). */
export const getProduct = cache(async (id: string): Promise<{ product: Product; supplier: Supplier } | null> => {
  if (!UUID.test(id)) return null;
  // Not public: owners and admins may still see it through their own RLS.
  return (await getLiveProduct(id)) ?? readProduct(await createClient(), id);
});

async function getLiveProduct(id: string): Promise<{ product: Product; supplier: Supplier } | null> {
  "use cache";
  catalogCache();
  return readProduct(createPublicClient(), id);
}

async function readProduct(
  supabase: ReturnType<typeof createPublicClient>,
  id: string,
): Promise<{ product: Product; supplier: Supplier } | null> {
  const { data: p, error } = await supabase
    .from("products")
    .select(`${PRODUCT_COLUMNS}, price_tiers(min_qty, unit_price_centavos), ${VARIANT_COLUMNS}, suppliers(${SUPPLIER_COLUMNS})`)
    .eq("id", id)
    .maybeSingle();
  if (error) fail(error);
  if (!p?.suppliers) return null;
  return { product: toProduct(p, p.price_tiers, p.product_variants), supplier: toSupplier(p.suppliers) };
}

/** Approved suppliers for the directory and filters, by name. */
export async function listSuppliers(): Promise<Supplier[]> {
  "use cache";
  catalogCache();
  const supabase = createPublicClient();
  // shortcut: loads every approved supplier for client-side filtering; page it in the database past a few hundred.
  const { data, error } = await supabase.from("suppliers").select(SUPPLIER_COLUMNS).eq("status", "verified").order("business_name");
  if (error) fail(error);
  return data.map(toSupplier);
}

/** Listings per storefront page. */
export const STOREFRONT_PAGE_SIZE = 20;

/** Live listings of a supplier, newest first, `from` to `to` inclusive, with the total count. */
function liveListingsOf(supabase: ReturnType<typeof createPublicClient>, supplierId: string, from: number, to: number) {
  return supabase
    .from("products")
    .select(PRODUCT_COLUMNS, { count: "exact" })
    .eq("supplier_id", supplierId)
    .eq("status", "approved")
    .order("created_at", { ascending: false })
    .order("id")
    .range(from, to);
}

/**
 * An approved supplier's storefront with one page of its live listings, newest first; null if not public.
 * A page past the end comes back with no products (the total still says how many there are).
 */
export async function getStorefront(
  id: string,
  page = 1,
): Promise<{ supplier: Supplier; products: Product[]; total: number } | null> {
  "use cache";
  catalogCache();
  if (!UUID.test(id)) return null;
  const supabase = createPublicClient();
  const from = (Math.max(1, page) - 1) * STOREFRONT_PAGE_SIZE;
  const [{ data: s, error }, listings] = await Promise.all([
    supabase.from("suppliers").select(SUPPLIER_COLUMNS).eq("id", id).eq("status", "verified").maybeSingle(),
    liveListingsOf(supabase, id, from, from + STOREFRONT_PAGE_SIZE - 1),
  ]);
  if (error) fail(error);
  if (!s) return null;
  // PostgREST answers a range past the end with 416; that is just an empty page.
  if (listings.error && listings.status !== 416) fail(listings.error);
  return { supplier: toSupplier(s), products: (listings.data ?? []).map((p) => toProduct(p)), total: listings.count ?? 0 };
}

/** A supplier's `limit` newest live listings (product page "more from this seller"). Cached for all visitors. */
export async function newestListings(supplierId: string, limit: number): Promise<Product[]> {
  "use cache";
  catalogCache();
  if (!UUID.test(supplierId)) return [];
  const { data, error } = await liveListingsOf(createPublicClient(), supplierId, 0, limit - 1);
  if (error) fail(error);
  return data.map((p) => toProduct(p));
}

// ---------------------------------------------------------------- supplier workspace

/** The signed-in supplier's current listings (with review notes), newest first. */
export async function listMyProducts(): Promise<{ supplierId: string | null; canList: boolean; products: Product[] }> {
  const [user, supabase] = await Promise.all([getSessionUser(), createClient()]);
  const s = user?.supplier;
  if (!s) return { supplierId: null, canList: false, products: [] };
  const { data, error: e2 } = await supabase
    .from("products")
    .select(`${PRODUCT_COLUMNS}, price_tiers(min_qty, unit_price_centavos), ${VARIANT_COLUMNS}`)
    .eq("supplier_id", s.id)
    .neq("status", "archived")
    .order("created_at", { ascending: false });
  if (e2) fail(e2);
  const { data: notes, error: e3 } = await supabase.rpc("product_review_notes", { p_ids: data.map((p) => p.id) });
  if (e3) fail(e3);
  const noteFor = new Map((notes ?? []).map((n) => [n.product_id, n.note]));
  return {
    supplierId: s.id,
    canList: s.status === "verified",
    products: data.map((p) => ({ ...toProduct(p, p.price_tiers, p.product_variants), reviewNote: noteFor.get(p.id) ?? "" })),
  };
}

type DbProductStatus = Database["public"]["Enums"]["product_status"];
export type ListingHistoryRow = {
  id: string;
  title: string;
  status: DbProductStatus;
  updatedAt: string;
  history: { from: DbProductStatus | null; to: DbProductStatus; reason: string; at: string }[];
};

/** The signed-in seller's listings of every status (archived too), newest first, each with its status changes oldest first. */
export async function listMyListingHistory(): Promise<ListingHistoryRow[]> {
  const [user, supabase] = await Promise.all([getSessionUser(), createClient()]);
  const s = user?.supplier;
  if (!s) return [];
  const { data, error } = await supabase
    .from("products")
    .select("id, title, status, updated_at, product_status_history(id, from_status, to_status, reason, created_at)")
    .eq("supplier_id", s.id)
    .order("created_at", { ascending: false })
    .order("created_at", { referencedTable: "product_status_history", ascending: true })
    .order("id", { referencedTable: "product_status_history", ascending: true });
  if (error) fail(error);
  return data.map((p) => ({
    id: p.id,
    title: p.title,
    status: p.status,
    updatedAt: p.updated_at,
    history: p.product_status_history.map((h) => ({ from: h.from_status, to: h.to_status, reason: h.reason, at: h.created_at })),
  }));
}

// ---------------------------------------------------------------- admin

// ---------------------------------------------------------------- saved items

/** Saved product and supplier ids for the signed-in user; null for visitors (they use browser storage). */
export async function listMySaved(): Promise<{ products: string[]; suppliers: string[] } | null> {
  const user = await getSessionUser();
  if (!user) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.from("saved_items").select("kind, target_id").order("created_at", { ascending: false });
  if (error) fail(error);
  return {
    products: data.filter((r) => r.kind === "product").map((r) => r.target_id),
    suppliers: data.filter((r) => r.kind === "supplier").map((r) => r.target_id),
  };
}
