import Link from "next/link";
import { requireVerifiedSeller } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { EmptyState, PageHeader } from "@/components/common";

export const metadata = { title: "Store search" };

export default async function StoreSearch({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const store = await requireVerifiedSeller();
  const raw = (await searchParams).q;
  const q = typeof raw === "string" ? raw.trim().slice(0, 100) : "";
  if (!q) return <EmptyState title="Search your store">Enter a product name, sales order number or quotation reference above.</EmptyState>;
  const client = await createClient();
  const term = `%${q.replace(/[\\%_]/g, "\\$&")}%`;
  const [products, orders, quotes] = await Promise.all([
    client.from("products").select("id,title").eq("supplier_id", store.id).neq("status", "archived").ilike("title", term).order("created_at", { ascending: false }).limit(20),
    client.from("orders").select("id,ref").eq("supplier_id", store.id).ilike("ref", term).order("created_at", { ascending: false }).limit(20),
    client.from("quotes").select("ref,rfq_id").eq("supplier_id", store.id).ilike("ref", term).order("created_at", { ascending: false }).limit(20),
  ]);
  if (products.error || orders.error || quotes.error) throw new Error("Store search failed");
  const hits = [
    ...products.data.map(p => ["Product", p.title, `/supplier/products?edit=${p.id}`]),
    ...orders.data.map(o => ["Sales order", o.ref, `/supplier/orders/${o.id}`]),
    ...quotes.data.map(c => ["Quotation", c.ref, `/supplier/rfqs/${c.rfq_id}`]),
  ];
  return (
    <>
      <PageHeader title={`Results for “${q}”`} description="Up to 20 recent matches per type in this store." />
      {hits.length ? (
        <ul className="divide-y rounded-xl border bg-card">
          {hits.map(([kind, title, href]) => (
            <li key={kind + href + title}>
              <Link href={href} className="block break-words p-4 hover:bg-muted">
                <span className="block text-meta text-muted-foreground">{kind}</span>{title}
              </Link>
            </li>
          ))}
        </ul>
      ) : <EmptyState title="No matching records">Try a shorter product name or check the order or quotation reference.</EmptyState>}
    </>
  );
}
