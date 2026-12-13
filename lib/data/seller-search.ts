import "server-only";
import { orValue } from "@/lib/data/admin-money";
import { mySupplierId } from "@/lib/data/supplier";
import { createClient } from "@/lib/supabase/server";
import type { OrderStatus, RfqStatus } from "@/lib/types";

export const SELLER_SEARCH_LIMIT = 10;

export type SellerSearchResult = {
  products: { id: string; title: string; status: string }[];
  orders: { id: string; ref: string; status: OrderStatus }[];
  requests: { id: string; ref: string; product: string; status: RfqStatus }[];
};

/** `%` and `_` in the user's text are literal characters, not wildcards. */
export const likeTerm = (q: string) => `%${q.replace(/[\\%_]/g, "\\$&")}%`;

/**
 * Seller search: only this store's own records (RLS enforces the same), never the marketplace. Products by title,
 * sales orders by reference, quote requests the store was invited to or joined, by reference or product.
 * null when the account has no store.
 */
export async function searchMyStore(q: string): Promise<SellerSearchResult | null> {
  const supplierId = await mySupplierId();
  if (!supplierId) return null;
  const term = likeTerm(q);
  const supabase = await createClient();
  const [products, orders, invites] = await Promise.all([
    supabase
      .from("products")
      .select("id, title, status")
      .eq("supplier_id", supplierId)
      .neq("status", "archived")
      .ilike("title", term)
      .order("updated_at", { ascending: false })
      .limit(SELLER_SEARCH_LIMIT),
    supabase
      .from("orders")
      .select("id, ref, status")
      .eq("supplier_id", supplierId)
      .ilike("ref", term)
      .order("created_at", { ascending: false })
      .limit(SELLER_SEARCH_LIMIT),
    supabase
      .from("rfq_invites")
      .select("rfqs!inner(id, ref, product, status)")
      .eq("supplier_id", supplierId)
      .or(`ref.ilike.${orValue(term)},product.ilike.${orValue(term)}`, { referencedTable: "rfqs" })
      .order("created_at", { ascending: false })
      .limit(SELLER_SEARCH_LIMIT),
  ]);
  for (const r of [products, orders, invites]) if (r.error) throw r.error;
  return {
    products: products.data ?? [],
    orders: orders.data ?? [],
    requests: (invites.data ?? []).map((i) => i.rfqs),
  };
}
