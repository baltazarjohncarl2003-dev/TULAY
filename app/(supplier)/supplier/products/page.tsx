import Link from "next/link";
import { Notice, PageHeader } from "@/components/common";
import { buttonVariants } from "@/components/ui/button";
import { getSessionUser } from "@/lib/auth";
import { listMyProducts } from "@/lib/data/catalog";
import { sellerGate } from "@/lib/seller-status";
import { ProductForm } from "./product-form";

export const metadata = { title: "Products" };

export default async function SupplierProductsPage() {
  const [{ supplierId, canList, products }, user] = await Promise.all([listMyProducts(), getSessionUser()]);
  const gate = sellerGate(user?.supplier?.status ?? "none");
  // A fresh key per render: a double submit reuses it (one draft); the refresh after a save brings a new one.
  const newProductKey = crypto.randomUUID();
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
    </>
  );
}
