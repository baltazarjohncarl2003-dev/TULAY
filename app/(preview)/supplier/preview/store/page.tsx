import Image from "next/image";
import Link from "next/link";
import { requireVerifiedSeller } from "@/lib/auth";
import { getStorefront, STOREFRONT_PAGE_SIZE } from "@/lib/data/catalog";
import { php, qty } from "@/lib/format";
import { EmptyState, PageHeader } from "@/components/common";

export const metadata = { title: "Store preview" };

export default async function StorePreview({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const store = await requireVerifiedSeller();
  const raw = Number((await searchParams).page);
  const page = Number.isSafeInteger(raw) && raw > 0 ? raw : 1;
  const data = await getStorefront(store.id, page);
  if (!data) return <EmptyState title="Store preview unavailable">Check your store’s approval status in Business.</EmptyState>;
  const { supplier, products, total } = data;
  return (
    <>
      <PageHeader eyebrow="Store preview" title={supplier.businessName} description={`${supplier.city}, ${supplier.province}`} />
      <section className="mb-6 flex flex-wrap items-center gap-4 rounded-xl border bg-card p-5">
        {supplier.logoUrl && <Image src={supplier.logoUrl} alt="" width={80} height={80} className="rounded-xl" />}
        <p className="min-w-0 flex-1 whitespace-pre-wrap">{supplier.description}</p>
      </section>
      <h2 className="mb-3 text-heading">Published listings ({total})</h2>
      {products.length ? (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {products.map(p => <li key={p.id}>
            <Link className="flex h-full flex-col gap-2 overflow-hidden rounded-xl border bg-card p-4 hover:border-primary" href={`/supplier/preview/product/${p.id}`}>
              {p.imageUrl && <Image src={p.imageUrl} alt="" width={320} height={240} className="aspect-[4/3] w-full rounded-lg object-cover" />}
              <span className="font-semibold">{p.title}</span>
              <span className="price">{p.indicativePriceCentavos === null ? "Price on request" : php(p.indicativePriceCentavos)}</span>
              <span className="text-meta">MOQ {qty(p.moq)} {p.unit}</span>
            </Link>
          </li>)}
        </ul>
      ) : <EmptyState title={total ? "No listings on this page" : "No published listings yet"} />}
      <nav aria-label="Preview pages" className="mt-6 flex gap-6 text-primary underline">
        {page > 1 && <Link href={`?page=${page-1}`}>Previous</Link>}
        {page * STOREFRONT_PAGE_SIZE < total && <Link href={`?page=${page+1}`}>Next</Link>}
      </nav>
    </>
  );
}
