"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { EmptyState, Notice, PageHeader } from "@/components/common";
import { NativeSelect } from "@/components/form";
import { BUSINESS_TYPE_LABEL } from "@/components/supplier-card";
import { SupplierRow } from "@/components/supplier-row";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Pagination } from "../marketplace/marketplace-client";
import type { ListingTile } from "@/lib/data/catalog";
import type { Category, Supplier } from "@/lib/types";

const PAGE_SIZE = 12;

type Props = {
  suppliers: Supplier[];
  tiles: Record<string, ListingTile[]>;
  categories: Category[];
};

/** Keyed on ?q= so a new header search resets the list, like the marketplace. */
export function SuppliersClient(props: Props) {
  const q = useSearchParams().get("q") ?? "";
  return <SupplierList key={q} {...props} initialQuery={q} />;
}

function SupplierList({
  suppliers,
  tiles,
  categories,
  initialQuery,
}: Props & { initialQuery: string }) {
  const params = useSearchParams();
  const [query, setQuery] = useState(initialQuery);

  const catName = (slug: string) =>
    categories.find((c) => c.slug === slug)?.name ?? slug;
  const topOf = (slug: string) =>
    categories.find((c) => c.slug === slug)?.parentSlug ?? slug;
  const provinces = [
    ...new Set(suppliers.map((s) => s.province.trim()).filter(Boolean)),
  ].sort((a, b) => a.localeCompare(b));

  // Filters and page live in the URL, so Back and reload keep them. Unknown values read as "all".
  const pick = (key: string, ok: (v: string) => boolean) => {
    const v = params.get(key);
    return v !== null && ok(v) ? v : "all";
  };
  const category = pick("category", (v) =>
    categories.some((c) => c.parentSlug === null && c.slug === v),
  );
  const type = pick("type", (v) => Object.hasOwn(BUSINESS_TYPE_LABEL, v));
  const province = pick("province", (v) => provinces.includes(v));
  const requestedPage = Number(params.get("page"));

  /** Writes the patch to the URL without a server round trip; "all" or "" removes the key. */
  function setParams(patch: Record<string, string>) {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) {
      if (v === "all" || v === "") next.delete(k);
      else next.set(k, v);
    }
    const qs = next.toString();
    window.history.replaceState(null, "", qs ? `?${qs}` : window.location.pathname);
  }
  // Any filter change starts again at page 1.
  const setFilter = (key: string, value: string) =>
    setParams({ [key]: value, page: "" });
  const q = query.trim().toLowerCase();
  const titlesOf = (id: string) => (tiles[id] ?? []).map((t) => t.title).join(" ");
  const list = suppliers
    .filter((s) => category === "all" || topOf(s.categorySlug) === category)
    .filter((s) => type === "all" || s.businessType === type)
    .filter((s) => province === "all" || s.province === province)
    .filter(
      (s) =>
        !q ||
        [
          s.businessName,
          catName(s.categorySlug),
          s.city,
          s.province,
          s.description,
          s.keywords,
          titlesOf(s.id),
        ]
          .join(" ")
          .toLowerCase()
          .includes(q),
    )
    .sort((a, b) => a.businessName.localeCompare(b.businessName));
  const totalPages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
  const page = Math.min(
    Number.isSafeInteger(requestedPage) && requestedPage > 1 ? requestedPage : 1,
    totalPages,
  );
  const shown = list.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const filtered =
    q !== "" || category !== "all" || type !== "all" || province !== "all";

  function clearFilters() {
    setQuery("");
    setParams({ q: "", category: "", type: "", province: "", page: "" });
  }

  return (
    <>
      <PageHeader
        title="Supplier Directory"
        description="Approved businesses across the Philippines."
      />

      <div
        role="search"
        className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_repeat(3,12rem)]"
      >
        <Input
          name="q"
          type="search"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            if (params.has("page")) setParams({ page: "" });
          }}
          maxLength={140}
          aria-label="Search supplier directory"
          placeholder="Search a business, product, city, or capability..."
          className="sm:col-span-2 lg:col-span-1"
        />
        <NativeSelect
          aria-label="Category"
          value={category}
          onChange={(e) => setFilter("category", e.target.value)}
        >
          <option value="all">All categories</option>
          {categories
            .filter((c) => c.parentSlug === null)
            .map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.name}
              </option>
            ))}
        </NativeSelect>
        <NativeSelect
          aria-label="Business type"
          value={type}
          onChange={(e) => setFilter("type", e.target.value)}
        >
          <option value="all">All business types</option>
          {Object.entries(BUSINESS_TYPE_LABEL).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </NativeSelect>
        <NativeSelect
          aria-label="Province"
          value={province}
          onChange={(e) => setFilter("province", e.target.value)}
        >
          <option value="all">All provinces</option>
          {provinces.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </NativeSelect>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <p>
          <strong>
            {list.length} supplier{list.length === 1 ? "" : "s"} listed
          </strong>
          <span className="text-muted-foreground">
            {" "}
            · {suppliers.length} published total
          </span>
        </p>
        {filtered && (
          <Button variant="outline" size="sm" onClick={clearFilters}>
            Clear Filters
          </Button>
        )}
      </div>

      {list.length > 0 ? (
        <>
          <div className="flex flex-col gap-4">
            {shown.map((s) => (
              <SupplierRow
                key={s.id}
                supplier={s}
                products={tiles[s.id] ?? []}
              />
            ))}
          </div>
          <Pagination
            page={page}
            totalPages={totalPages}
            onPage={(n) => setParams({ page: n > 1 ? String(n) : "" })}
          />
        </>
      ) : suppliers.length ? (
        <EmptyState title="No suppliers match these filters.">
          <p>Try a broader search, another category or all provinces.</p>
          <Button size="sm" onClick={clearFilters}>
            Clear Filters
          </Button>
        </EmptyState>
      ) : (
        <EmptyState title="No suppliers yet.">
          <p>
            Suppliers appear here after BUYSON approves them. You can still
            post a quote request.
          </p>
          <Link
            href="/buyer/rfqs/new"
            className={buttonVariants({ size: "sm" })}
          >
            Request Quotations
          </Link>
        </EmptyState>
      )}

      <Notice>
        BUYSON staff reviewed each listed business&apos;s registration
        documents before approving it. Approval is not a guarantee of product
        quality, stock, delivery times or quoted terms. Confirm important
        details before you order.{" "}
        <Link href="/how-we-verify" className="underline">
          How we verify suppliers
        </Link>
      </Notice>
    </>
  );
}
