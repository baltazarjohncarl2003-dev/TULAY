import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AddToCart } from "@/components/add-to-cart";
import { CategoryIcon } from "@/components/category-icon";
import { Notice, Row } from "@/components/common";
import { ProductCard } from "@/components/product-card";
import { ProductActions } from "./product-actions";
import { ApprovedBadge, BUSINESS_TYPE_LABEL } from "@/components/supplier-card";
import { buttonVariants } from "@/components/ui/button";
import { CATEGORIES, categoryName } from "@/lib/categories";
import { getProduct, newestListings, searchProducts } from "@/lib/data/catalog";
import { claimSettings, supplierReviews } from "@/lib/data/claims";
import type { Product, Supplier } from "@/lib/types";
import { label, php, qty, unitWord } from "@/lib/format";
import { DEFAULT_OG_IMAGE } from "@/lib/site";
import { cn } from "@/lib/utils";

const days = (n: number) => `${n} ${n === 1 ? "day" : "days"}`;

function ratingText(r: { average: number; count: number }) {
  return `★ ${r.average.toFixed(1)} · ${r.count} ${r.count === 1 ? "review" : "reviews"} from verified buyers`;
}

/**
 * One return line per class, worded as on /returns, with the report windows from platform settings.
 * The restocking fee is the supplier's ask, capped by the platform (basis points).
 */
function returnTerms(p: Product, s: Supplier, c: Awaited<ReturnType<typeof claimSettings>>) {
  if (p.returnClass === "custom")
    return `Custom-made: no change-of-mind returns once you approve the proof. Report print defects within ${days(c.defectDays)}.`;
  if (p.returnClass === "final_sale")
    return `Final sale: not returnable, except where the law gives you a remedy for defective goods. Report transit damage within ${days(c.damageDays)}.`;
  const bps = Math.min(s.restockingFeeBps ?? 0, c.restockingFeeMaxBps);
  if (bps <= 0) return `Standard: change-of-mind returns within ${days(c.returnDays)}.`;
  const pct = `${Math.trunc(bps / 100)}${bps % 100 ? `.${String(bps % 100).padStart(2, "0")}` : ""}`;
  return `Standard: change-of-mind returns within ${days(c.returnDays)}; restocking fee ${pct}%.`;
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const found = await getProduct(id);
  if (!found) notFound();
  const { title, description, imageUrl } = found.product;
  const summary = description.slice(0, 160);
  return {
    title,
    description: summary,
    // A data: URL (inline placeholder) cannot be fetched by link previews, so use the site image instead.
    openGraph: { title, description: summary, images: [imageUrl && !imageUrl.startsWith("data:") ? imageUrl : DEFAULT_OG_IMAGE] },
  };
}

function Grid({ title, items }: { title: string; items: { product: Product; supplier: Supplier | undefined }[] }) {
  if (items.length === 0) return null;
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-heading">{title}</h2>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {items.map(({ product, supplier }) => (
          <ProductCard key={product.id} product={product} supplier={supplier} />
        ))}
      </div>
    </section>
  );
}

export default async function ProductPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const found = await getProduct(id);
  if (!found) notFound();
  const p = found.product;
  const s = found.supplier;
  const cat = CATEGORIES.find((c) => c.slug === p.categorySlug);
  const topSlug = cat?.parentSlug ?? p.categorySlug;
  const [newest, related, reviews, claims] = await Promise.all([
    // One extra in case this listing is among them.
    newestListings(p.supplierId, 6),
    searchProducts({ category: topSlug, sort: "newest", pageSize: 12 }),
    supplierReviews(s.id),
    claimSettings(),
  ]);
  const moreFromSupplier = newest
    .filter((x) => x.id !== p.id)
    .slice(0, 5)
    .map((product) => ({ product, supplier: s }));
  const shown = new Set([p.id, ...moreFromSupplier.map((m) => m.product.id)]);
  const similar = related.hits.filter((h) => !shown.has(h.product.id)).slice(0, 4);
  const extraImages = p.imageUrls?.slice(1) ?? [];
  const rfqHref = `/messages?supplier=${p.supplierId}&product=${p.id}`;
  // Same rule as AddToCart: it shows only for a live listing with a listed or volume price.
  const buyable = p.status === "approved" && (p.indicativePriceCentavos !== null || (p.priceTiers?.length ?? 0) > 0);
  const crumbs = [...new Set([topSlug, p.categorySlug])];

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-7xl flex-1 flex-col gap-8 px-4 py-6">
      {p.status !== "approved" && (
        <Notice tone="warn">Preview: this listing is {p.status} and is not public yet.</Notice>
      )}
      <nav aria-label="Breadcrumb" className="text-sm text-muted-foreground">
        <ol className="flex flex-wrap items-center gap-1">
          <li>
            <Link href="/" className="hover:underline">
              Home
            </Link>
          </li>
          {crumbs.map((slug) => (
            <li key={slug} className="flex items-center gap-1">
              <span aria-hidden="true">/</span>
              <Link href={`/marketplace?category=${slug}`} className="hover:underline">
                {categoryName(slug)}
              </Link>
            </li>
          ))}
        </ol>
      </nav>

      <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
        <div className="flex min-w-0 flex-col gap-4">
          <div className="relative flex aspect-[4/3] items-center justify-center overflow-hidden rounded-lg bg-accent text-primary/70">
            {p.imageUrl ? (
              <Image src={p.imageUrl} alt={p.title} fill preload unoptimized={p.imageUrl.startsWith("data:")} sizes="(min-width: 1024px) 40rem, 100vw" className="object-cover" />
            ) : (
              <CategoryIcon slug={p.categorySlug} className="size-24" />
            )}
          </div>
          {extraImages.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {extraImages.map((url, i) => (
                <div key={url} className="relative size-16 overflow-hidden rounded-md bg-accent">
                  <Image src={url} alt={`${p.title} photo ${i + 2}`} fill unoptimized={url.startsWith("data:")} sizes="4rem" className="object-cover" />
                </div>
              ))}
            </div>
          )}
          <h1 className="text-title tracking-tight">{p.title}</h1>
          <ProductActions id={p.id} title={p.title} />
          {p.listingType === "service" && (
            <span className="w-fit rounded bg-ink px-1.5 py-0.5 text-meta font-semibold text-ink-foreground uppercase">
              Service
            </span>
          )}
          <p className="text-sm">{p.description}</p>
          <section aria-labelledby="specs">
            <h2 id="specs" className="mb-1 text-heading">
              Specifications
            </h2>
            <dl className="divide-y rounded-lg border px-3 [&_div]:py-2">
              <Row k="Category" v={categoryName(p.categorySlug)} />
              <Row k="Listing type" v={label(p.listingType)} />
              <Row k="Minimum order (MOQ)" v={`${qty(p.moq)} ${unitWord(p.moq, p.unit)}`} />
              <Row k="Lead time" v={p.leadDays === null ? "To confirm" : days(p.leadDays)} />
              <Row k="Returns" v={returnTerms(p, s, claims)} />
            </dl>
          </section>
        </div>

        <aside className="flex flex-col gap-4 self-start rounded-lg border bg-card p-4 lg:sticky lg:top-[var(--header-h)]">
          <div>
            <p className="price text-2xl">
              {p.indicativePriceCentavos === null ? (
                "Price on request"
              ) : (
                <>
                  {php(p.indicativePriceCentavos)}
                  <span className="text-sm font-normal text-muted-foreground"> / {unitWord(1, p.unit)}</span>
                </>
              )}
            </p>
            <p className="text-xs text-muted-foreground">
              {buyable ? "Buy at the listed price, or ask for a quote for custom terms." : "Ask the supplier for a quote."}
            </p>
            <p className="mt-1 text-sm">
              MOQ: {qty(p.moq)} {unitWord(p.moq, p.unit)}
            </p>
            {p.priceTiers?.length ? (
              <div className="mt-3 flex flex-col gap-1">
                <p className="text-card-title">Volume Pricing</p>
                <dl className="divide-y rounded-lg border px-3 [&_div]:py-1">
                  <Row k={`${qty(p.moq)}+ ${p.unit}`} v={p.indicativePriceCentavos === null ? "Price on request" : php(p.indicativePriceCentavos)} />
                  {p.priceTiers.map((t) => (
                    <Row key={t.minQty} k={`${qty(t.minQty)}+ ${p.unit}`} v={php(t.unitPriceCentavos)} />
                  ))}
                </dl>
              </div>
            ) : null}
          </div>
          <AddToCart product={p} />
          <div className="flex flex-col gap-2">
            <Link href={rfqHref} className={buttonVariants()}>
              Ask for a Quote
            </Link>
          </div>
          {s && (
            <div className="flex flex-col gap-1 border-t pt-3 text-sm">
              <Link href={`/suppliers/${s.id}`} className="font-semibold hover:underline">
                {s.businessName}
              </Link>
              {s.status === "approved" && <ApprovedBadge />}
              {reviews.rating !== null && <span className="text-muted-foreground">{ratingText(reviews.rating)}</span>}
              <span className="text-muted-foreground">{BUSINESS_TYPE_LABEL[s.businessType]}</span>
              <span className="text-muted-foreground">
                {s.city}, {s.province}
              </span>
              {s.yearsOperating !== null && (
                <span className="text-muted-foreground">
                  {s.yearsOperating} {s.yearsOperating === 1 ? "year" : "years"} in business (self-reported)
                </span>
              )}
            </div>
          )}
          <Link href={`/contact?topic=general&reference=${encodeURIComponent(`Listing ${p.id}`)}`} className={cn("text-xs text-muted-foreground hover:underline")}>
            Report this listing
          </Link>
        </aside>
      </div>

      <Grid title={`More From ${s?.businessName ?? "This Supplier"}`} items={moreFromSupplier} />
      <Grid title="Similar Listings" items={similar} />
    </main>
  );
}
