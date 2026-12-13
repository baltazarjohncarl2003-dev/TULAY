import { connection } from "next/server";
import { Suspense } from "react";
import { GridSkeleton } from "@/components/page-skeleton";
import { CATEGORIES } from "@/lib/categories";
import { getCatalogOverview, listSuppliers } from "@/lib/data/catalog";
import { SuppliersClient } from "./suppliers-client";

export const metadata = { title: "Suppliers" };

export default async function SuppliersPage() {
  // When building without a local catalog, defer the real lookup to request time.
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL) await connection();
  const [suppliers, overview] = await Promise.all([listSuppliers(), getCatalogOverview()]);
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-7xl flex-1 flex-col gap-6 px-4 py-6">
      {/* useSearchParams renders the list in the browser; a full-height fallback keeps the footer from jumping. */}
      <Suspense fallback={<GridSkeleton />}>
        <SuppliersClient suppliers={suppliers} tiles={overview.tilesBySupplier} categories={CATEGORIES} />
      </Suspense>
    </main>
  );
}
