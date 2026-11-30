import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { CategorySidebar } from "./category-sidebar";
import { ProductFeed } from "./product-feed";
import { SwipeRow } from "./swipe-row";
import { ProductCard } from "@/components/product-card";
import { SupplierCard } from "@/components/supplier-card";
import { buttonVariants } from "@/components/ui/button";
import { getSessionUser } from "@/lib/auth";
import { getCatalogOverview, listSuppliers, searchProducts } from "@/lib/data/catalog";
import { titleCase } from "@/lib/format";
import { isSet, SITE } from "@/lib/site";
import type { Product } from "@/lib/types";
import { cn } from "@/lib/utils";

export const metadata = { title: "The Bridge to Better Business" };

// shortcut: curated popular searches with stock photos (Unsplash License) in public/home/popular; move to an
// admin-managed table with search analytics once BUYSON records what buyers search for. Each term has a category;
// HomePage shows only the ones with live listings.
const POPULAR = [
  { term: "custom shirts", category: "custom-shirts", image: "/home/popular/custom-shirts.jpg" },
  { term: "mailer box", category: "mailers", image: "/home/popular/mailer-box.jpg" },
  { term: "coffee beans", category: "coffee-beverages", image: "/home/popular/coffee-beans.jpg" },
  { term: "POS terminal", category: "pos-systems", image: "/home/popular/pos-terminal.jpg" },
  { term: "office desk", category: "office-furniture", image: "/home/popular/office-desk.jpg" },
  { term: "hotel amenities", category: "toiletries", image: "/home/popular/hotel-amenities.jpg" },
  { term: "trucking", category: "trucking", image: "/home/popular/trucking.jpg" },
];

const GRID = "grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5";

function SectionHead({ title, href, note }: { title: string; href: string; note?: string }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-3">
      <div className="flex flex-wrap items-baseline gap-x-3">
        <h2 className="text-heading">{title}</h2>
        {note && <span className="text-xs text-muted-foreground">{note}</span>}
      </div>
      <Link href={href} className="text-sm font-medium text-primary hover:underline">
        View All
      </Link>
    </div>
  );
}

// shortcut: static ad slots, no ads table yet; serve real campaigns once admin promotions save (see admin/promotions).
function AdSlot({ className }: { className?: string }) {
  return (
    <Link
      href="/contact"
      className={cn(
        "flex min-h-28 flex-col items-center justify-center gap-1 rounded-lg border border-dashed bg-card p-5 text-center hover:border-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
        className,
      )}
    >
      <span className="text-meta font-medium tracking-wide text-muted-foreground uppercase">Ad</span>
      <span className="text-card-title">Your Ad Here</span>
      <span className="text-sm text-muted-foreground">Advertise to businesses actively sourcing. Contact us.</span>
    </Link>
  );
}

function TwoAds() {
  return (
    <section aria-label="Ads" className="grid gap-3 sm:grid-cols-2">
      <AdSlot />
      <AdSlot />
    </section>
  );
}

async function JoinOrAds() {
  if (await getSessionUser()) return <TwoAds />;
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <section className="flex flex-col items-start gap-3 rounded-lg border bg-card p-5">
        <h2 className="text-heading">For Buyers</h2>
        <p className="text-sm text-muted-foreground">Source from approved suppliers, compare quotes and pay securely.</p>
        <Link href="/buyers" className={buttonVariants({ size: "sm" })}>
          Start Sourcing
        </Link>
      </section>
      <section className="flex flex-col items-start gap-3 rounded-lg border bg-card p-5">
        <h2 className="text-heading">Sell on BUYSON</h2>
        <p className="text-sm text-muted-foreground">Reach business buyers across the Philippines. Free during testing.</p>
        <Link href="/sell" className={buttonVariants({ size: "sm" })}>
          Start Selling
        </Link>
      </section>
    </div>
  );
}

/**
 * schema.org data for search engines: the business and the site search. Business facts still holding a
 * [placeholder] in lib/site.ts are left out until the owner fills them in.
 */
function structuredData(): string {
  const url = (process.env.NEXT_PUBLIC_SITE_URL ?? "http://127.0.0.1:3000").replace(/\/$/, "");
  const organization: Record<string, unknown> = {
    "@type": "Organization",
    "@id": `${url}/#organization`,
    name: SITE.name,
    url,
    description: "Philippine B2B marketplace connecting businesses with verified suppliers, manufacturers, wholesalers and service providers.",
    areaServed: { "@type": "Country", name: "Philippines" },
  };
  if (isSet(SITE.legalName)) organization.legalName = SITE.legalName;
  if (isSet(SITE.supportEmail)) organization.email = SITE.supportEmail;
  if (isSet(SITE.phone)) organization.telephone = SITE.phone;
  if (isSet(SITE.address)) organization.address = { "@type": "PostalAddress", streetAddress: SITE.address, addressCountry: "PH" };
  const website = {
    "@type": "WebSite",
    "@id": `${url}/#website`,
    name: SITE.name,
    url,
    publisher: { "@id": `${url}/#organization` },
    potentialAction: { "@type": "SearchAction", target: `${url}/marketplace?q={search_term_string}`, "query-input": "required name=search_term_string" },
  };
  // Escape "<" so no value can close the script tag early.
  return JSON.stringify({ "@context": "https://schema.org", "@graph": [organization, website] }).replace(/</g, "\\u003c");
}

export default async function HomePage() {
  const [productResult, serviceResult, allSuppliers, overview] = await Promise.all([
    searchProducts({ listingType: "product", sort: "newest", pageSize: 60 }),
    searchProducts({ listingType: "service", sort: "newest", pageSize: 10 }),
    listSuppliers(),
    getCatalogOverview(),
  ]);
  const products = productResult.hits.map((h) => h.product);
  const services = serviceResult.hits.map((h) => h.product);
  const productSuppliers = [...new Map(productResult.hits.map((h) => [h.supplier.id, h.supplier] as const)).values()];
  // Newest listing first across products and services, so suppliers appear in order of their newest listing.
  const byId = new Map(
    [...productResult.hits, ...serviceResult.hits]
      .sort((a, b) => b.product.createdAt.localeCompare(a.product.createdAt))
      .map((h) => [h.supplier.id, h.supplier] as const),
  );
  const card = (p: Product) => <ProductCard key={p.id} product={p} supplier={byId.get(p.supplierId)} />;
  const counts = overview.categoryCounts;
  // Suppliers of the shown listings first, then every other supplier that has live listings.
  const approved = [
    ...byId.values(),
    ...allSuppliers.filter((s) => !byId.has(s.id) && overview.tilesBySupplier[s.id]),
  ];
  const popular = POPULAR.filter((s) => (counts[s.category] ?? 0) > 0);

  // Prefer one supplier per business type, then fill up to 4.
  const seen = new Set<string>();
  const distinct = approved.filter((s) => !seen.has(s.businessType) && seen.add(s.businessType));
  const suppliers = [...distinct, ...approved.filter((s) => !distinct.includes(s))].slice(0, 4);

  return (
    <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-10 px-4 py-6">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: structuredData() }} />
      <div className="grid gap-4 lg:grid-cols-[15rem_1fr]">
        <div className="hidden lg:block">
          <CategorySidebar />
        </div>
        <div className="flex min-w-0 flex-col gap-3">
          <h1 className="sr-only">BUYSON: the bridge to better business</h1>
          {popular.length === 0 ? (
            <AdSlot />
          ) : (
          <div className="grid items-start gap-3 md:grid-cols-[1fr_15rem] lg:grid-cols-[1fr_17rem]">
            <SwipeRow label="Popular searches">
              {popular.map(({ term, image }) => (
                <li key={term} className="flex w-[38%] shrink-0 snap-start p-0.5 sm:w-[24%]">
                  <Link
                    href={`/marketplace?q=${encodeURIComponent(term)}`}
                    className="group flex w-full flex-col gap-2 rounded-xl border bg-card p-2.5 shadow-xs transition motion-safe:hover:-translate-y-0.5 hover:shadow-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                  >
                    <span className="flex min-h-11 flex-col justify-center gap-0.5 px-0.5">
                      <span className="text-meta font-medium tracking-wide text-muted-foreground uppercase">Popular search</span>
                      <span className="line-clamp-2 text-sm leading-tight font-bold">{titleCase(term)}</span>
                    </span>
                    <span className="relative aspect-square overflow-hidden rounded-lg bg-muted">
                      <Image
                        src={image}
                        alt=""
                        fill
                        sizes="(min-width: 1024px) 150px, (min-width: 640px) 24vw, 38vw"
                        className="object-cover transition-transform duration-300 motion-safe:group-hover:scale-105"
                      />
                    </span>
                  </Link>
                </li>
              ))}
            </SwipeRow>
            <AdSlot className="self-stretch" />
          </div>
          )}
          {/* Fills the space down to the bottom of the category sidebar. */}
          <AdSlot className="flex-1" />
        </div>
      </div>

      {/* Signed-in visitors already joined: show ads instead (the session read streams in behind Suspense). */}
      <Suspense fallback={<TwoAds />}>
        <JoinOrAds />
      </Suspense>

      {suppliers.length > 0 && (
      <section className="flex flex-col gap-3">
        <SectionHead title="Featured Suppliers" href="/suppliers" />
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {suppliers.map((s) => (
            <li key={s.id} className="flex">
              <div className="min-w-0 flex-1">
                <SupplierCard
                  supplier={s}
                  mainProducts={(overview.tilesBySupplier[s.id] ?? []).slice(0, 3).map((t) => t.title)}
                />
              </div>
            </li>
          ))}
        </ul>
      </section>
      )}

      {services.length > 0 && (
        <section className="flex flex-col gap-3">
          <SectionHead title="Business Services" href="/marketplace?type=service" />
          <div className={GRID}>{services.map(card)}</div>
        </section>
      )}

      <TwoAds />

      {products.length > 0 && (
      <section className="flex flex-col gap-3">
        <SectionHead title="Recommended for Your Business" href="/marketplace" note="Prices are indicative." />
        <ProductFeed products={products} suppliers={productSuppliers} total={productResult.total} />
      </section>
      )}
    </main>
  );
}
