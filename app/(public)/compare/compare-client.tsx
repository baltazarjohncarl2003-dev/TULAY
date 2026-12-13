"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { fetchCompareProducts } from "@/lib/actions/catalog";
import { RETURN_CLASS_LABEL } from "@/lib/agreements";
import { EmptyState, PageHeader } from "@/components/common";
import { BUSINESS_TYPE_LABEL } from "@/components/supplier-card";
import { Button, buttonVariants } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { COMPARE_KEY, COMPARE_MAX, useIdList } from "@/lib/saved";
import type { Product, Supplier } from "@/lib/types";
import { sentence, php, qty, unitWord } from "@/lib/format";

export function CompareClient({
  initial,
  categories,
}: {
  initial: { ids: string[]; products: Product[]; suppliers: Supplier[] };
  categories: { slug: string; name: string }[];
}) {
  const router = useRouter();
  const param = useSearchParams().get("ids");
  const stored = useIdList(COMPARE_KEY);
  const { ids: storedIds, toggle: toggleStored } = stored;
  const [{ products, suppliers }, setData] = useState({ products: initial.products, suppliers: initial.suppliers });
  // The ids last asked for, and whether that load worked.
  const [loaded, setLoaded] = useState({ key: initial.ids.join(","), ok: true });

  const wanted = [...new Set((param !== null ? param.split(",") : stored.ids).filter(Boolean))].slice(0, COMPARE_MAX);
  const key = wanted.join(",");

  // Load only the wanted products; keep the last good result if a load fails.
  useEffect(() => {
    if (key === "" || key === loaded.key) return;
    let stale = false;
    fetchCompareProducts(key.split(","))
      .then((r) => {
        if (stale) return;
        setData(r);
        setLoaded({ key, ok: true });
      })
      .catch(() => {
        if (!stale) setLoaded({ key, ok: false });
      });
    return () => {
      stale = true;
    };
  }, [key, loaded.key]);

  // Drop stored ids that are no longer live, so they stop counting toward the limit.
  // Only after a successful load for exactly the stored ids.
  useEffect(() => {
    if (param !== null || !loaded.ok || loaded.key === "" || loaded.key !== key) return;
    for (const id of storedIds) if (!products.some((p) => p.id === id)) toggleStored(id);
  }, [param, loaded, key, storedIds, toggleStored, products]);

  const picked = wanted
    .map((id) => products.find((p) => p.id === id))
    .filter((p): p is Product => p !== undefined);
  const pending = picked.length === 0 && key !== "" && key !== loaded.key;
  const failed = !loaded.ok && loaded.key === key;

  const remove = (id: string) => {
    if (stored.has(id)) stored.toggle(id);
    const rest = picked.filter((p) => p.id !== id).map((p) => p.id);
    router.replace(rest.length ? `/compare?ids=${rest.join(",")}` : "/compare");
  };

  const supplierOf = (p: Product) => suppliers.find((s) => s.id === p.supplierId);
  const rows: { name: string; cell: (p: Product, s: Supplier | undefined) => React.ReactNode }[] = [
    {
      name: "Price",
      cell: (p) =>
        p.indicativePriceCentavos === null ? "Price on request" : `${php(p.indicativePriceCentavos)} / ${p.unit}`,
    },
    { name: "Minimum order (MOQ)", cell: (p) => `${qty(p.moq)} ${unitWord(p.moq, p.unit)}` },
    { name: "Lead time", cell: (p) => (p.leadDays === null ? "To confirm" : `${p.leadDays} ${p.leadDays === 1 ? "day" : "days"}`) },
    { name: "Category", cell: (p) => categories.find((c) => c.slug === p.categorySlug)?.name ?? p.categorySlug },
    { name: "Listing type", cell: (p) => sentence(p.listingType) },
    { name: "Returns", cell: (p) => RETURN_CLASS_LABEL[p.returnClass] },
    {
      name: "Supplier",
      cell: (_, s) =>
        s ? (
          <Link href={`/suppliers/${s.id}`} className="text-primary hover:underline">
            {s.businessName}
          </Link>
        ) : (
          "Unavailable"
        ),
    },
    { name: "Location", cell: (_, s) => (s ? `${s.city}, ${s.province}` : "") },
    { name: "Business type", cell: (_, s) => (s ? BUSINESS_TYPE_LABEL[s.businessType] : "") },
    {
      name: "Ask for a quote",
      cell: (p) => (
        <Link href={`/messages?supplier=${p.supplierId}&product=${p.id}`} className={buttonVariants({ size: "sm" })}>
          Ask for a Quote
        </Link>
      ),
    },
  ];

  return (
    <>
      <PageHeader title="Compare Products" description={`Up to ${COMPARE_MAX} products side by side.`} />
      {pending ? (
        <p className="text-sm text-muted-foreground">Loading products…</p>
      ) : failed ? (
        <EmptyState title="Could not load these products.">
          <p>Check your connection and try again.</p>
          {/* Clearing the loaded key makes the load effect run again for the same ids. */}
          <Button variant="outline" onClick={() => setLoaded({ key: "", ok: true })}>
            Try Again
          </Button>
        </EmptyState>
      ) : picked.length < 2 ? (
        <EmptyState title="Pick at least 2 products to compare.">
          <Link href="/marketplace" className={buttonVariants({ variant: "outline" })}>
            Browse the marketplace
          </Link>
        </EmptyState>
      ) : (
        <div className="overflow-x-auto rounded-lg border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>
                  <span className="sr-only">Attribute</span>
                </TableHead>
                {picked.map((p) => (
                  <TableHead key={p.id} scope="col" className="min-w-48 align-top whitespace-normal">
                    <Link href={`/products/${p.id}`} className="block font-semibold text-foreground hover:underline">
                      {p.title}
                    </Link>
                    <button
                      type="button"
                      onClick={() => remove(p.id)}
                      className="mt-1 text-xs font-normal text-muted-foreground hover:underline"
                    >
                      Remove<span className="sr-only"> {p.title}</span>
                    </button>
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.name}>
                  <TableHead scope="row" className="font-medium">
                    {r.name}
                  </TableHead>
                  {picked.map((p) => (
                    <TableCell key={p.id} className="whitespace-normal">
                      {r.cell(p, supplierOf(p))}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </>
  );
}
