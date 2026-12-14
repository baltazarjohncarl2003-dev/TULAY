import Link from "next/link";
import { Notice, PageHeader } from "@/components/common";
import { buttonVariants } from "@/components/ui/button";
import { getSessionUser } from "@/lib/auth";
import { listMyListingHistory, listMyProducts } from "@/lib/data/catalog";
import { groupByStatus } from "@/lib/listing-history";
import { sellerGate } from "@/lib/seller-status";
import { ListingHistory } from "./listing-history";
import { ProductForm } from "./product-form";

export const metadata = { title: "Products" };

export default async function SupplierProductsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ supplierId, canList, products }, user, history, sp] = await Promise.all([
    listMyProducts(),
    getSessionUser(),
    listMyListingHistory(),
    searchParams,
  ]);
  const gate = sellerGate(user?.supplier?.status ?? "none");
  // A fresh key per render: a double submit reuses it (one draft); the refresh after a save brings a new one.
  const newProductKey = crypto.randomUUID();
  const groups = groupByStatus(history);
  const active = groups.find((g) => g.status === sp.history) ?? groups[0];
  const tabHref = (status: string) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(sp)) for (const one of [v ?? []].flat()) q.append(k, one);
    q.set("history", status);
    return `/supplier/products?${q}`;
  };
  return (
    <>
      <PageHeader eyebrow="Products" title="Products" description="Every listing is reviewed by BUYSON before it goes public." />
      {gate && (
        <div className="mb-6">
          <Notice tone="warn">
            <p className="font-medium">{gate.title}</p>
            <p>{gate.text}</p>
            <Link href={gate.action.href} className={buttonVariants({ size: "sm", className: "mt-2" })}>
              {gate.action.label}
            </Link>
          </Notice>
        </div>
      )}
      <ProductForm supplierId={supplierId} canList={canList} products={products} newProductKey={newProductKey} />
      {supplierId && (
        <ListingHistory
          tabs={groups.map((g) => ({ status: g.status, label: g.label, count: g.count, href: tabHref(g.status) }))}
          active={active.status}
          rows={active.rows}
        />
      )}
    </>
  );
}
