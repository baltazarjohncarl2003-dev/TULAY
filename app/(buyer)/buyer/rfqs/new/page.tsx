import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { EmptyState, PageHeader } from "@/components/common";
import { buttonVariants } from "@/components/ui/button";
import { CATEGORIES } from "@/lib/categories";
import { getMyProfile } from "@/lib/data/account";
import { getProduct } from "@/lib/data/catalog";
import { loadDeal, type DealBundle } from "@/lib/data/deals";
import { getNumberSettings } from "@/lib/data/settings";
import { RfqForm } from "./rfq-form";

type Search = { draft?: string | string[]; product?: string | string[]; need?: string | string[] };
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export async function generateMetadata({ searchParams }: { searchParams: Promise<Search> }) {
  return { title: first((await searchParams).draft) ? "Edit Quote Request" : "Request Quotations" };
}

export default async function NewRfqPage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const draftId = first(sp.draft);
  const [deals, { rfq_max_per_day: maxPerDay }, profile] = await Promise.all([
    draftId ? loadDeal(draftId) : Promise.resolve<DealBundle | null>(null),
    getNumberSettings(["rfq_max_per_day"]),
    getMyProfile(),
  ]);
  // Random values only after request data (cacheComponents), so this comes after the awaits.
  const idempotencyKey = crypto.randomUUID();
  const existing =
    deals?.rfqs.find(
      (r) =>
        r.id === draftId &&
        r.buyerId === deals.viewer.userId &&
        (r.status === "draft" || r.status === "needs_information"),
    ) ?? null;
  if (draftId && !existing) {
    // A stale or foreign link must not fall back to a blank form (the buyer could post a duplicate).
    const mine = deals?.rfqs.find((r) => r.id === draftId && r.buyerId === deals.viewer.userId);
    if (!mine) notFound();
    return (
      <>
        <PageHeader eyebrow="Quotes" title="Edit Quote Request" />
        <EmptyState title="This quote request can no longer be edited">
          <p>It was already posted, or it is closed.</p>
          <Link href={`/buyer/rfqs/${mine.id}`} className={buttonVariants()}>
            View Quote Request
          </Link>
        </EmptyState>
      </>
    );
  }
  const productId = first(sp.product);
  const picked = productId ? await getProduct(productId) : null;
  const need = first(sp.need)?.trim() || null;

  return (
    <Suspense fallback={null}>
      <RfqForm
        categories={CATEGORIES}
        idempotencyKey={idempotencyKey}
        existing={existing}
        product={picked ? { product: picked.product, supplierName: picked.supplier.businessName } : null}
        need={need}
        maxPerDay={maxPerDay}
        attachments={existing && deals ? deals.attachments : []}
        author={{
          name: profile.businessName || profile.name,
          firstName: profile.name.split(" ")[0],
          avatarUrl: profile.avatarUrl,
          city: profile.city,
          province: profile.province,
        }}
      />
    </Suspense>
  );
}
