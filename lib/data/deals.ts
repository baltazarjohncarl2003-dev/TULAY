import "server-only";
import { cache } from "react";
import { getSessionUser, type UserRole } from "@/lib/auth";
import { PAGE_SIZE, orValue, type ListParams, type Paged } from "@/lib/data/admin-money";
import { SUPPLIER_COLUMNS, toSupplier } from "@/lib/data/catalog";
import { createClient } from "@/lib/supabase/server";
import type { Message, Offer, PriceTier, Quote, Rfq, RfqInvite, Selection, Supplier } from "@/lib/types";

// RFQ deals for the signed-in user, mapped onto the UI types, a bounded set at a time: one RFQ (detail pages),
// the open RFQs (dashboards) or one page of a list. RLS does the scoping: buyers get their own requests,
// suppliers the ones they are invited to (never a competitor's quotes), support admins everything. Buyer
// contact details come back only for the buyer themselves, admins, and the supplier the buyer selected.

export type BuyerContact = { name: string; businessName: string; email: string; phone: string };
/** A file on a request. Open it at `/rfq-files/<id>`. */
/** `path` is set only for the request's own buyer (to keep the file when editing a draft); others get null. */
export type RfqAttachment = { id: string; fileName: string; mimeType: string; sizeBytes: number; path: string | null };
/** rfq_attachments_for returns rows already in display order. */
export const toAttachment = (a: {
  id: string; file_name: string; mime_type: string; size_bytes: number; storage_path: string | null;
}): RfqAttachment => ({
  id: a.id, fileName: a.file_name, mimeType: a.mime_type, sizeBytes: a.size_bytes, path: a.storage_path,
});
export type DealBundle = {
  viewer: { userId: string; role: UserRole; supplierId: string | null };
  rfqs: Rfq[];
  /** `createdAt` = when the invitation was sent (the waiting time counts from here). */
  invites: (RfqInvite & { createdAt?: string })[];
  quotes: Quote[];
  offers: Offer[];
  /** RFQ thread messages; only loadDeal (one RFQ) fills them. */
  messages: Message[];
  /** The RFQ's files in display order; only loadDeal (one RFQ) fills them. */
  attachments: RfqAttachment[];
  selections: Selection[];
  /** Suppliers named in the visible invites. */
  suppliers: Supplier[];
  /** Keyed by buyer id; missing = not revealed to this viewer. */
  buyers: Record<string, BuyerContact>;
};

// Every rfqs column the API may read (review_note is withheld; see rfq_review_notes).
// One literal so the typed client can parse it.
const RFQ_COLUMNS =
  "id, ref, buyer_id, product, category_id, description, specs, quantity, unit, city, province, required_by, budget_centavos, sharing_consent, delivery_preference, needs_bir_invoice, status, idempotency_key, submitted_at, created_at, updated_at, public_board, categories(slug)" as const;

/** Statuses before a supplier is selected (pipelineStage maps the rest to "closed"). */
const OPEN_RFQ_STATUSES = ["draft", "under_review", "needs_information", "matching", "invited", "quoting"] as const;
/** Closed RFQs a dashboard shows besides the open ones; the RFQ list pages the rest. */
const RECENT_CLOSED = 10;

function fail(error: { message: string }): never {
  throw new Error(error.message);
}

// An RFQ with everything about it, in one request: invites (with the invited supplier), quotes, offers,
// selections and the buyer's contact. RLS applies to every embedded table, so each viewer gets exactly what
// separate reads would give them (a hidden buyer profile comes back null).
const RFQ_DEEP =
  `${RFQ_COLUMNS}, rfq_invites(rfq_id, supplier_id, status, created_at, suppliers(${SUPPLIER_COLUMNS})), quotes(*), offers(*), selections(*), profiles(id, full_name, business_name, email, phone)` as const;
/** RFQ_DEEP plus the message threads (one RFQ only). */
const RFQ_DEEP_MESSAGES = `${RFQ_DEEP}, rfq_messages(*)` as const;

type Supabase = Awaited<ReturnType<typeof createClient>>;
type Viewer = DealBundle["viewer"];
type DeepRow = NonNullable<Awaited<ReturnType<typeof deepRfqs>>["data"]>[number];
type MessageRow = NonNullable<Awaited<ReturnType<typeof deepRfqsWithMessages>>["data"]>[number]["rfq_messages"][number];
type RfqRow = DeepRow & { rfq_messages?: MessageRow[] };

const deepRfqs = (supabase: Supabase) => supabase.from("rfqs").select(RFQ_DEEP);
const deepRfqsWithMessages = (supabase: Supabase) => supabase.from("rfqs").select(RFQ_DEEP_MESSAGES);

const empty = (viewer: Viewer): DealBundle => ({
  viewer, rfqs: [], invites: [], quotes: [], offers: [], messages: [], attachments: [], selections: [], suppliers: [], buyers: {},
});

/** The viewer's ids, from the per-request identity read; null when signed out. */
async function viewerOf(): Promise<Viewer | null> {
  const user = await getSessionUser();
  return user ? { userId: user.id, role: user.role, supplierId: user.supplier?.id ?? null } : null;
}

const SIGNED_OUT: Viewer = { userId: "", role: "buyer", supplierId: null };

/** Unique RFQs in first-seen order (list pages reach the same RFQ through several quotes or selections). */
function uniqueRfqs(rows: (RfqRow | null)[]): RfqRow[] {
  const byId = new Map<string, RfqRow>();
  for (const r of rows) if (r && !byId.has(r.id)) byId.set(r.id, r);
  return [...byId.values()];
}

/**
 * The bundle for RFQ rows already read with RFQ_DEEP and in display order. The review note is not readable from
 * the table: rfq_review_notes returns it only for the buyer's own RFQs (or support admins), so it is asked only
 * when the viewer could get one. Pass `notes` when they were read alongside the rows.
 */
async function bundleFor(
  supabase: Supabase,
  viewer: Viewer,
  rfqRows: RfqRow[],
  notes?: { rfq_id: string; note: string }[],
): Promise<DealBundle> {
  if (rfqRows.length === 0) return empty(viewer);
  if (!notes) {
    const ids = rfqRows.filter((r) => viewer.role === "admin" || r.buyer_id === viewer.userId).map((r) => r.id);
    const res = ids.length ? await supabase.rpc("rfq_review_notes", { p_ids: ids }) : { data: [], error: null };
    if (res.error) fail(res.error);
    notes = res.data ?? [];
  }
  const noteFor = new Map(notes.map((n) => [n.rfq_id, n.note]));
  const invites = rfqRows.flatMap((r) => r.rfq_invites);
  const quotes = rfqRows.flatMap((r) => r.quotes).sort((a, b) => a.created_at.localeCompare(b.created_at));
  const offers = rfqRows.flatMap((r) => r.offers).sort((a, b) => a.seq - b.seq);
  const messages = rfqRows.flatMap((r) => r.rfq_messages ?? []).sort((a, b) => a.id - b.id);
  const sups = new Map(invites.flatMap((i) => (i.suppliers ? [[i.suppliers.id, i.suppliers] as const] : [])));
  const profiles = rfqRows.flatMap((r) => (r.profiles ? [r.profiles] : []));

  return {
    viewer,
    rfqs: rfqRows.map((r) => ({
      id: r.id, ref: r.ref, buyerId: r.buyer_id, product: r.product, categorySlug: r.categories?.slug ?? "",
      description: r.description, specs: r.specs,
      quantity: r.quantity ?? 0, // 0 = not filled in yet (drafts only)
      unit: r.unit, city: r.city, province: r.province, requiredBy: r.required_by ?? "",
      budgetCentavos: r.budget_centavos, sharingConsent: r.sharing_consent, publicBoard: r.public_board, deliveryPreference: r.delivery_preference,
      needsBirInvoice: r.needs_bir_invoice, status: r.status, reviewNote: noteFor.get(r.id) ?? "", createdAt: r.created_at,
    })),
    invites: invites.map((i) => ({ rfqId: i.rfq_id, supplierId: i.supplier_id, status: i.status, createdAt: i.created_at })),
    quotes: quotes.map((q) => ({
      id: q.id, ref: q.ref, rfqId: q.rfq_id, supplierId: q.supplier_id, revision: q.revision, quantity: q.quantity,
      unitPriceCentavos: q.unit_price_centavos, setupFeeCentavos: q.setup_fee_centavos, shippingFeeCentavos: q.shipping_fee_centavos,
      taxCentavos: q.tax_centavos, leadDays: q.lead_days, validUntil: q.valid_until, paymentTerms: q.payment_terms, notes: q.notes,
      createdAt: q.created_at, priceTiers: q.price_tiers as PriceTier[], deliveryTerms: q.delivery_terms, birInvoice: q.bir_invoice,
    })),
    offers: offers.map((o) => ({
      id: o.id, rfqId: o.rfq_id, supplierId: o.supplier_id, quoteId: o.quote_id, actorId: o.actor_id, action: o.action,
      quantity: o.quantity, unitPriceCentavos: o.unit_price_centavos, leadDays: o.lead_days, paymentTerms: o.payment_terms,
      message: o.message, relatedOfferId: o.related_offer_id, createdAt: o.created_at,
    })),
    messages: messages.map((m) => ({
      id: String(m.id), rfqId: m.rfq_id, supplierId: m.supplier_id, senderId: m.sender_id, body: m.body, createdAt: m.created_at,
    })),
    attachments: [],
    // selections.rfq_id is unique, so each RFQ embeds one selection or null.
    selections: rfqRows.flatMap((r) => (r.selections ? [r.selections] : [])).map((s) => ({
      id: s.id, ref: s.ref, rfqId: s.rfq_id, buyerId: s.buyer_id, supplierId: s.supplier_id, quoteId: s.quote_id,
      amountCentavos: s.amount_centavos, amountIsEstimate: s.amount_is_estimate, status: "recorded" as const,
    })),
    suppliers: [...sups.values()].map(toSupplier),
    buyers: Object.fromEntries(
      profiles.map((p) => [p.id, { name: p.full_name, businessName: p.business_name, email: p.email, phone: p.phone }]),
    ),
  };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** One RFQ with everything about it, including its message threads. Empty when it is not visible. Once per request. */
export const loadDeal = cache(async (rfqId: string): Promise<DealBundle> => {
  if (!UUID.test(rfqId)) return empty((await viewerOf()) ?? SIGNED_OUT);
  const supabase = await createClient();
  // All at once: RLS scopes the RFQ, and the two functions the notes and files, to the caller, whoever they turn out to be.
  const [viewer, rows, notes, files] = await Promise.all([
    viewerOf(),
    deepRfqsWithMessages(supabase).eq("id", rfqId),
    supabase.rpc("rfq_review_notes", { p_ids: [rfqId] }),
    supabase.rpc("rfq_attachments_for", { p_rfq_ids: [rfqId] }),
  ]);
  if (!viewer) return empty(SIGNED_OUT);
  if (rows.error) fail(rows.error);
  if (notes.error) fail(notes.error);
  if (files.error) fail(files.error);
  const bundle = await bundleFor(supabase, viewer, rows.data, notes.data);
  // A board request's files are public, but this bundle is empty for an RFQ the viewer cannot open: keep it so.
  return bundle.rfqs.length ? { ...bundle, attachments: files.data.map(toAttachment) } : bundle;
});

/** Dashboards: every open RFQ the viewer can see, newest first, then the most recent closed ones. No messages. */
export const loadDashboardDeals = cache(async (): Promise<DealBundle> => {
  const supabase = await createClient();
  const open = `(${OPEN_RFQ_STATUSES.join(",")})`;
  // RLS scopes the RFQs to the caller, so they need not wait for the identity read.
  const [viewer, openRows, closedRows] = await Promise.all([
    viewerOf(),
    deepRfqs(supabase).filter("status", "in", open).order("created_at", { ascending: false }),
    deepRfqs(supabase).not("status", "in", open).order("created_at", { ascending: false }).limit(RECENT_CLOSED),
  ]);
  if (!viewer) return empty(SIGNED_OUT);
  if (openRows.error) fail(openRows.error);
  if (closedRows.error) fail(closedRows.error);
  return bundleFor(supabase, viewer, [...openRows.data, ...closedRows.data]);
});

export type DealListView = "buyer_rfqs" | "supplier_invites" | "supplier_quotes" | "admin_rfqs" | "admin_selections";

const range = (page: number) => [(page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1] as const;
const paged = (rows: string[], total: number | null, page: number, perPage = total): Paged<string> => ({
  rows,
  total: total ?? 0,
  page,
  pages: Math.max(1, Math.ceil((perPage ?? 0) / PAGE_SIZE)),
});

/**
 * One page (PAGE_SIZE rows) of a deal list, newest first, with the deals behind it (no messages).
 * `paged.rows` are the page's row ids in display order: RFQ ids for buyer_rfqs, supplier_invites and admin_rfqs,
 * quote ids for supplier_quotes, selection ids for admin_selections. admin_rfqs filters on params.status and
 * params.q (ref or product); without a status filter, page 1 starts with every RFQ waiting for review.
 */
export async function loadDealPage(view: DealListView, params: ListParams): Promise<{ deals: DealBundle; paged: Paged<string> }> {
  const [viewer, supabase] = await Promise.all([viewerOf(), createClient()]);
  if (!viewer) return { deals: empty(SIGNED_OUT), paged: paged([], 0, 1) };
  const [from, to] = range(params.page);

  if (view === "buyer_rfqs" || view === "admin_rfqs") {
    let q = supabase.from("rfqs").select(RFQ_DEEP, { count: "exact" });
    let review: RfqRow[] = [];
    let reviewCount = 0;
    if (view === "buyer_rfqs") {
      q = q.eq("buyer_id", viewer.userId);
    } else {
      // Drafts stay with the buyer until they submit.
      q = q.neq("status", "draft");
      const like = params.q ? orValue(`%${params.q}%`) : null;
      if (like) q = q.or(`ref.ilike.${like},product.ilike.${like}`);
      if (params.status) {
        q = q.eq("status", params.status as Rfq["status"]);
      } else {
        // The review queue first: unpaged, it is bounded by the review workload.
        q = q.neq("status", "under_review");
        if (params.page === 1) {
          let r = deepRfqs(supabase).eq("status", "under_review");
          if (like) r = r.or(`ref.ilike.${like},product.ilike.${like}`);
          const res = await r.order("created_at", { ascending: false });
          if (res.error) fail(res.error);
          review = res.data;
          reviewCount = review.length;
        } else {
          // Later pages still count the review queue, so "N results" is the same on every page (F-ADM-034).
          let r = supabase.from("rfqs").select("id", { count: "exact", head: true }).eq("status", "under_review");
          if (like) r = r.or(`ref.ilike.${like},product.ilike.${like}`);
          const res = await r;
          if (res.error) fail(res.error);
          reviewCount = res.count ?? 0;
        }
      }
    }
    const { data, count, error } = await q.order("created_at", { ascending: false }).range(from, to);
    if (error) fail(error);
    const rows = [...review, ...data];
    return {
      deals: await bundleFor(supabase, viewer, rows),
      paged: paged(rows.map((r) => r.id), (count ?? 0) + reviewCount, params.page, count),
    };
  }

  if (view === "supplier_invites") {
    if (!viewer.supplierId) return { deals: empty(viewer), paged: paged([], 0, 1) };
    const { data, count, error } = await supabase
      .from("rfq_invites")
      .select(`rfq_id, rfqs(${RFQ_DEEP})`, { count: "exact" })
      .eq("supplier_id", viewer.supplierId)
      .order("created_at", { ascending: false })
      .range(from, to);
    if (error) fail(error);
    const ids = data.map((i) => i.rfq_id);
    return { deals: await bundleFor(supabase, viewer, uniqueRfqs(data.map((i) => i.rfqs))), paged: paged(ids, count, params.page) };
  }

  if (view === "supplier_quotes") {
    if (!viewer.supplierId) return { deals: empty(viewer), paged: paged([], 0, 1) };
    const { data, count, error } = await supabase
      .from("quotes")
      .select(`id, rfqs(${RFQ_DEEP})`, { count: "exact" })
      .eq("supplier_id", viewer.supplierId)
      .order("created_at", { ascending: false })
      .range(from, to);
    if (error) fail(error);
    const deals = await bundleFor(supabase, viewer, uniqueRfqs(data.map((q) => q.rfqs)));
    return { deals, paged: paged(data.map((q) => q.id), count, params.page) };
  }

  // admin_selections; q searches the request's ref or product (F-ADM-030). Every selection has an RFQ, so !inner keeps all rows.
  let s = supabase.from("selections").select(`id, rfqs!inner(${RFQ_DEEP})`, { count: "exact" });
  const like = params.q ? orValue(`%${params.q}%`) : null;
  if (like) s = s.or(`ref.ilike.${like},product.ilike.${like}`, { referencedTable: "rfqs" });
  const { data, count, error } = await s.order("created_at", { ascending: false }).range(from, to);
  if (error) fail(error);
  const deals = await bundleFor(supabase, viewer, uniqueRfqs(data.map((s) => s.rfqs)));
  return { deals, paged: paged(data.map((s) => s.id), count, params.page) };
}

/** All-time counts for the dashboard tiles (public.deal_counts), on the viewer's buying and selling side. */
export type DealCounts = {
  buyerRfqs: number;
  buyerOpenRfqs: number;
  /** Every quote revision on the buyer's RFQs. */
  buyerQuotes: number;
  /** One per RFQ and supplier (the latest revision). */
  buyerLatestQuotes: number;
  buyerSelections: number;
  supplierInvites: number;
  supplierQuotes: number;
  supplierSelections: number;
};

const ZERO: DealCounts = {
  buyerRfqs: 0, buyerOpenRfqs: 0, buyerQuotes: 0, buyerLatestQuotes: 0, buyerSelections: 0,
  supplierInvites: 0, supplierQuotes: 0, supplierSelections: 0,
};

/** Once per request; zeros when signed out. */
export const getDealCounts = cache(async (): Promise<DealCounts> => {
  const supabase = await createClient();
  const [viewer, { data, error }] = await Promise.all([viewerOf(), supabase.rpc("deal_counts")]);
  if (!viewer) return ZERO;
  if (error) fail(error);
  const n = (data ?? {}) as Record<string, number>;
  return {
    buyerRfqs: n.buyer_rfqs ?? 0,
    buyerOpenRfqs: n.buyer_open_rfqs ?? 0,
    buyerQuotes: n.buyer_quotes ?? 0,
    buyerLatestQuotes: n.buyer_latest_quotes ?? 0,
    buyerSelections: n.buyer_selections ?? 0,
    supplierInvites: n.supplier_invites ?? 0,
    supplierQuotes: n.supplier_quotes ?? 0,
    supplierSelections: n.supplier_selections ?? 0,
  };
});

/** Admin: verified suppliers matching an RFQ, best first. Empty without a support MFA session. */
export async function suggestSuppliers(rfqId: string): Promise<{ supplier: Supplier; score: number }[]> {
  const supabase = await createClient();
  const { data: ranked, error } = await supabase.rpc("admin_suggest_suppliers", { p_rfq_id: rfqId });
  if (error) return [];
  if (!ranked.length) return [];
  const { data, error: e2 } = await supabase.from("suppliers").select(SUPPLIER_COLUMNS).in("id", ranked.map((r) => r.supplier_id));
  if (e2) fail(e2);
  const byId = new Map(data.map((s) => [s.id, toSupplier(s)]));
  return ranked.flatMap((r) => (byId.has(r.supplier_id) ? [{ supplier: byId.get(r.supplier_id)!, score: r.score }] : []));
}
