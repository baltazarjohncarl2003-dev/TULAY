import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireVerifiedSeller } from "@/lib/auth";
import { listMyProducts } from "@/lib/data/catalog";
import { php, qty } from "@/lib/format";
import { PageHeader, StatusPill } from "@/components/common";

export const metadata = { title: "Product preview" };

export default async function ProductPreview({ params }: { params: Promise<{ id: string }> }) {
  const store = await requireVerifiedSeller();
  const { id } = await params;
  const { products } = await listMyProducts();
  const item = products.find(p => p.id === id && p.supplierId === store.id);
  if (!item) notFound();
  return (
    <>
      <PageHeader eyebrow="Product preview · Saved version" title={item.title} actions={<StatusPill status={item.status} />} />
      <div className="grid items-start gap-6 md:grid-cols-2">
        <div className="grid gap-3">
          {item.imageUrls?.length ? item.imageUrls.map(src => <Image key={src} src={src} alt={item.title} width={640} height={480} className="w-full rounded-xl object-contain" />)
            : <p className="rounded-xl border bg-card p-6">No product photos yet.</p>}
        </div>
        <section className="flex flex-col gap-3 rounded-xl border bg-card p-5">
          <p className="price text-title">{item.indicativePriceCentavos === null ? "Price on request" : php(item.indicativePriceCentavos) + " / " + item.unit}</p>
          <p>Minimum order {qty(item.moq)} {item.unit}</p>
          {item.leadDays !== null && <p>Lead time {item.leadDays} days</p>}
          {!item.variants?.length && item.stock != null && <p>{qty(item.stock)} {item.unit} in stock</p>}
          {item.priceTiers?.map(t => <p key={t.minQty}>{qty(t.minQty)}+ {item.unit} · {php(t.unitPriceCentavos)} each</p>)}
          {item.variants?.map(v => <p key={v.id}>{v.name} · Price adjustment {php(v.priceDeltaCentavos)}{v.stock != null && ` · ${qty(v.stock)} in stock`}</p>)}
          <p className="whitespace-pre-wrap border-t pt-4">{item.description}</p>
          <Link className="font-medium text-primary underline" href="/supplier/preview/store">Preview store</Link>
        </section>
      </div>
    </>
  );
}
