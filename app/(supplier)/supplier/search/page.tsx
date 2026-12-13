import Link from "next/link";
import { Suspense } from "react";
import { EmptyState, PageHeader, StatusPill } from "@/components/common";
import { OrderStatusPill } from "@/components/order-status";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { searchMyStore, SELLER_SEARCH_LIMIT } from "@/lib/data/seller-search";
import { RFQ_STATUS_LABEL } from "@/lib/rfq-display";

export const metadata = { title: "Search Your Store" };

type Search = { searchParams: Promise<{ q?: string }> };

const MAX_Q = 80;

export default function SellerSearchPage({ searchParams }: Search) {
  return (
    <>
      <PageHeader eyebrow="Overview" title="Search Your Store" description="Your products, sales orders and quote requests. Not the marketplace." />
      <Suspense fallback={<SearchForm q="" />}>
        <Results searchParams={searchParams} />
      </Suspense>
    </>
  );
}

function SearchForm({ q }: { q: string }) {
  return (
    <form action="/supplier/search" method="get" role="search" aria-label="Your store" className="mb-6 flex gap-2">
      <label htmlFor="seller-search" className="sr-only">
        Search your products, sales orders and quote requests
      </label>
      <Input
        id="seller-search"
        name="q"
        type="search"
        defaultValue={q}
        maxLength={MAX_Q}
        placeholder="Product name, order or request reference"
        className="h-11"
      />
      <Button type="submit" className="h-11">
        Search
      </Button>
    </form>
  );
}

async function Results({ searchParams }: Search) {
  const q = ((await searchParams).q ?? "").trim().slice(0, MAX_Q);
  if (q.length < 2) {
    return (
      <>
        <SearchForm q={q} />
        <p className="text-sm text-muted-foreground">Type at least 2 characters.</p>
      </>
    );
  }
  const found = await searchMyStore(q);
  if (!found) {
    return (
      <>
        <SearchForm q={q} />
        <EmptyState title="No store yet">
          <p>Start selling to have products, sales orders and quote requests to search.</p>
        </EmptyState>
      </>
    );
  }
  const total = found.products.length + found.orders.length + found.requests.length;
  const more = (n: number) => (n === SELLER_SEARCH_LIMIT ? ` (first ${SELLER_SEARCH_LIMIT})` : "");
  return (
    <>
      <SearchForm q={q} />
      {total === 0 ? (
        <EmptyState title={`No results for “${q}”`}>
          <p>Search looks at product names, sales order references and quote request references or products.</p>
        </EmptyState>
      ) : (
        <div className="flex flex-col gap-6">
          {found.orders.length > 0 && (
            <section aria-labelledby="r-orders">
              <h2 id="r-orders" className="mb-2 font-semibold">
                Sales Orders{more(found.orders.length)}
              </h2>
              <ul className="flex flex-col divide-y rounded-lg border">
                {found.orders.map((o) => (
                  <li key={o.id} className="flex items-center justify-between gap-3 p-3 text-sm">
                    <Link href={`/supplier/orders/${o.id}`} className="font-medium text-primary underline underline-offset-4">
                      Sales Order {o.ref}
                    </Link>
                    <OrderStatusPill status={o.status} />
                  </li>
                ))}
              </ul>
            </section>
          )}
          {found.requests.length > 0 && (
            <section aria-labelledby="r-requests">
              <h2 id="r-requests" className="mb-2 font-semibold">
                Quote Requests{more(found.requests.length)}
              </h2>
              <ul className="flex flex-col divide-y rounded-lg border">
                {found.requests.map((r) => (
                  <li key={r.id} className="flex items-center justify-between gap-3 p-3 text-sm">
                    <Link href={`/supplier/rfqs/${r.id}`} className="min-w-0 truncate font-medium text-primary underline underline-offset-4">
                      {r.ref} · {r.product}
                    </Link>
                    <StatusPill status={r.status} label={RFQ_STATUS_LABEL[r.status]} />
                  </li>
                ))}
              </ul>
            </section>
          )}
          {found.products.length > 0 && (
            <section aria-labelledby="r-products">
              <h2 id="r-products" className="mb-2 font-semibold">
                Products{more(found.products.length)}
              </h2>
              {/* shortcut: products have no page of their own yet, so results open the Products list; link each row when one exists. */}
              <ul className="flex flex-col divide-y rounded-lg border">
                {found.products.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-3 p-3 text-sm">
                    <Link href="/supplier/products" className="min-w-0 truncate font-medium text-primary underline underline-offset-4">
                      {p.title}
                    </Link>
                    <StatusPill status={p.status} />
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
    </>
  );
}
