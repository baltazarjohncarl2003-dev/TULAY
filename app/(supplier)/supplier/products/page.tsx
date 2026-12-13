import { Suspense } from "react";
import { requireVerifiedSeller } from "@/lib/auth";
import { listMyProducts } from "@/lib/data/catalog";
import { ProductForm } from "./product-form";

export const metadata = { title: "My Products" };

export default async function SupplierProductsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireVerifiedSeller();
  const { supplierId, canList, products } = await listMyProducts();
  // A fresh key per render: a double submit reuses it (one draft); the refresh after a save brings a new one.
  const newProductKey = crypto.randomUUID();
  return (
    <Suspense fallback={<p role="status" className="text-sm text-muted-foreground">Loading your listings...</p>}>
      <ProductsContent searchParams={searchParams} supplierId={supplierId} canList={canList} products={products} newProductKey={newProductKey} />
    </Suspense>
  );
}

async function ProductsContent({
  searchParams,
  ...props
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
} & Omit<React.ComponentProps<typeof ProductForm>, "initialQuery" | "initialEdit">) {
  const params = await searchParams;
  const query = Array.isArray(params.q) ? params.q[0] : params.q;
  const edit = Array.isArray(params.edit) ? params.edit[0] : params.edit;
  return <ProductForm key={`${query ?? ""}:${edit ?? ""}`} {...props} initialQuery={query ?? ""} initialEdit={edit ?? null} />;
}
