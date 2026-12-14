import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { EmptyState, Notice, Row } from "@/components/common";
import { ProductCard } from "@/components/product-card";
import { ApprovedBadge, BUSINESS_TYPE_LABEL, SupplierLogo } from "@/components/supplier-card";
import { buttonVariants } from "@/components/ui/button";
import { categoryName } from "@/lib/categories";
import { getSessionUser } from "@/lib/auth";
import { getStorefront, STOREFRONT_PAGE_SIZE } from "@/lib/data/catalog";
import { supplierReviews } from "@/lib/data/claims";
import { date, qty } from "@/lib/format";
import { DEFAULT_OG_IMAGE } from "@/lib/site";
import { cn } from "@/lib/utils";

function ratingText(r: { average: number; count: number }) {
  return `★ ${r.average.toFixed(1)} · ${r.count} ${r.count === 1 ? "review" : "reviews"} from verified buyers`;
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const found = await getStorefront(id);
  if (!found) notFound();
  const title = found.supplier.businessName;
  const description = found.supplier.description.slice(0, 160);
  return { title, description, openGraph: { title, description, images: [DEFAULT_OG_IMAGE] } };
}

export default async function SupplierPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ page?: string | string[]; preview?: string }>;
}) {
  const [{ id }, { page: raw, preview: previewParam }] = await Promise.all([params, searchParams]);
  const n = Number(Array.isArray(raw) ? raw[0] : raw);
  const page = Number.isSafeInteger(n) && n > 1 ? n : 1;
  const found = await getStorefront(id, page);
  if (!found) notFound();
  const s = found.supplier;
  const products = found.products;
  const totalPages = Math.ceil(found.total / STOREFRONT_PAGE_SIZE);
  const pageHref = (to: number) => (to > 1 ? `/suppliers/${s.id}?page=${to}#products` : `/suppliers/${s.id}#products`);
  const reviews = await supplierReviews(s.id);
  const location = [s.city, s.province].filter(Boolean).join(", ");
  // "Preview Store" from the seller workspace: only the store's own account sees the preview banner.
  const viewer = await getSessionUser();
  const own = viewer?.supplier?.id === s.id;
  const preview = previewParam === "1" && own;

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-7xl flex-1 flex-col gap-6 px-4 py-6">
      {preview && (
        <Notice tone="info">
          <strong>Preview of your store.</strong> This is your public store page as buyers see it. Close this tab to go back to your
          Seller workspace.
        </Notice>
      )}
      <header className="flex flex-col gap-4 rounded-lg bg-ink p-6 text-ink-foreground sm:flex-row sm:items-center">
        <SupplierLogo supplier={s} className="size-20 rounded-lg" iconClassName="size-10" />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h1 className="text-title tracking-tight">{s.businessName}</h1>
          <p className="text-sm">
            {BUSINESS_TYPE_LABEL[s.businessType]} · {categoryName(s.categorySlug)}
          </p>
          <ApprovedBadge className="text-ink-foreground" />
          {reviews.rating !== null && <p className="text-sm">{ratingText(reviews.rating)}</p>}
          <p className="text-sm">{location}</p>
        </div>
        <div className="flex flex-col gap-2 sm:w-44">
          {own ? (
            <p className="text-sm">Buyers see an Ask for a Quote button here.</p>
          ) : viewer?.role === "admin" ? (
            <p className="text-sm">Staff view: admin accounts cannot ask for quotes.</p>
          ) : (
            <Link href={`/messages?supplier=${s.id}&rfq=1`} className={cn(buttonVariants(), "bg-white text-ink hover:bg-white/90")}>
              Ask for a Quote
            </Link>
          )}
        </div>
      </header>

      <nav aria-label="Sections" className="flex gap-4 border-b pb-2 text-sm font-medium">
        <a href="#overview" className="hover:underline">Overview</a>
        <a href="#products" className="hover:underline">Products &amp; Services</a>
        <a href="#info" className="hover:underline">Business Info</a>
      </nav>

      <section id="overview" className="flex scroll-mt-[var(--header-h)] flex-col gap-2">
        <h2 className="text-heading">Overview</h2>
        <p className="text-sm">{s.description}</p>
        <Row k="Registered name" v={s.legalName} />
      </section>

      <section id="products" className="flex scroll-mt-[var(--header-h)] flex-col gap-3">
        <h2 className="text-heading">Products &amp; Services</h2>
        {products.length > 0 ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {products.map((p) => (
              <ProductCard key={p.id} product={p} supplier={s} />
            ))}
          </div>
        ) : (
          <EmptyState title={found.total > 0 ? "No listings on this page." : "No listings published yet."} />
        )}
        {totalPages > 1 && (
          <nav aria-label="Listing pages" className="flex items-center justify-between gap-2 text-sm">
            {page > 1 ? (
              <Link href={pageHref(page - 1)} className={buttonVariants({ variant: "outline", size: "sm" })}>
                Previous
              </Link>
            ) : (
              <span />
            )}
            <span className="text-muted-foreground">
              Page {page} of {totalPages}
            </span>
            {page < totalPages ? (
              <Link href={pageHref(page + 1)} className={buttonVariants({ variant: "outline", size: "sm" })}>
                Next
              </Link>
            ) : (
              <span />
            )}
          </nav>
        )}
      </section>

      {reviews.rating !== null && (
        <section id="reviews" className="flex scroll-mt-32 flex-col gap-3">
          <h2 className="text-heading">Reviews</h2>
          <p className="text-sm text-muted-foreground">From verified buyers on BUYSON</p>
          <ul className="flex flex-col gap-3">
            {reviews.reviews.slice(0, 10).map((r) => (
              <li key={r.id} className="flex flex-col gap-1 rounded-lg border p-3 text-sm">
                <p>
                  <span role="img" aria-label={`${r.rating} out of 5 stars`}>
                    {"★".repeat(r.rating)}
                  </span>{" "}
                  <span className="text-muted-foreground">{date(r.createdAt)}</span>
                </p>
                <p>{r.body}</p>
                {r.supplierReply && <p className="text-muted-foreground">Reply from the supplier: {r.supplierReply}</p>}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section id="info" className="flex scroll-mt-32 flex-col gap-3">
        <h2 className="text-heading">Business Info</h2>
        <dl className="divide-y rounded-lg border px-3 [&_div]:py-2">
          <Row k="Business type" v={BUSINESS_TYPE_LABEL[s.businessType]} />
          <Row k="Main category" v={categoryName(s.categorySlug)} />
          <Row k="Location" v={location} />
          <Row k="Areas served" v={s.deliveryAreas.join(", ")} />
          <Row k="Typical MOQ" v={qty(s.moq)} />
          <Row k="Typical lead time" v={`${s.leadDays} days`} />
          <Row k="Max order capacity" v={s.maxQuantity === null ? "Not stated" : qty(s.maxQuantity)} />
          <Row k="Years in business" v={s.yearsOperating === null ? "Not stated" : `${s.yearsOperating} (self-reported)`} />
        </dl>
        <Notice>
          BUYSON staff reviewed this business&apos;s registration documents before approving it. Approval is not a
          guarantee of product quality, stock, delivery times or quoted terms. Confirm important details before you order.
        </Notice>
      </section>
    </main>
  );
}
