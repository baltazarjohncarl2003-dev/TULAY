import Link from "next/link";
import { EmptyState, Notice, PageHeader } from "@/components/common";
import { listReviews } from "@/lib/data/claims";
import { date } from "@/lib/format";
import { ReviewReply } from "./review-reply";

export const metadata = { title: "Reviews" };

function stars(rating: number) {
  const n = Math.max(0, Math.min(5, Math.round(rating)));
  return "★".repeat(n) + "☆".repeat(5 - n);
}

/** Star glyphs with a text alternative for screen readers (F-SEL-020). */
function Stars({ rating }: { rating: number }) {
  return (
    <span role="img" aria-label={`${rating} out of 5 stars`} className="text-amber-500">
      {stars(rating)}
    </span>
  );
}

export default async function SupplierReviewsPage() {
  const reviews = await listReviews("supplier");
  const visible = reviews.filter((r) => !r.hidden);
  const sum = visible.reduce((total, r) => total + r.rating, 0);
  // Display rounding only, not money.
  const average = visible.length ? (Math.round((sum * 10) / visible.length) / 10).toFixed(1) : null;

  return (
    <>
      <PageHeader
        eyebrow="Business"
        title="Reviews"
        description="Buyer reviews of your business. You can reply once to each review."
      />

      <section className="mb-8 flex flex-col gap-1 rounded-lg border bg-card p-4">
        <h2 className="text-sm text-muted-foreground">Average rating</h2>
        {average ? (
          <p className="text-2xl font-semibold">
            <span aria-hidden="true" className="text-amber-500">
              {stars(Number(average))}
            </span>{" "}
            {average} out of 5 ({visible.length}{" "}
            {visible.length === 1 ? "review" : "reviews"})
          </p>
        ) : (
          <p className="text-sm text-muted-foreground">No visible reviews yet.</p>
        )}
      </section>

      {reviews.length ? (
        <ul className="flex flex-col gap-3">
          {reviews.map((r) => (
            <li key={r.id} className="flex flex-col gap-3 rounded-lg border bg-card p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <Stars rating={r.rating} />
                <span className="flex flex-wrap items-center gap-3 text-muted-foreground">
                  {date(r.createdAt)}
                  <Link href={`/supplier/orders/${r.orderId}`} className="text-primary underline">
                    {r.orderRef ? `Sales Order ${r.orderRef}` : "View Sales Order"}
                  </Link>
                </span>
              </div>
              {r.hidden && <Notice tone="warn">Hidden by BUYSON: {r.hiddenReason}</Notice>}
              <p className="text-sm whitespace-pre-line">{r.body}</p>
              {r.repliedAt ? (
                <div className="rounded-md bg-muted/50 p-3 text-sm">
                  <p className="text-xs text-muted-foreground">Your reply · {date(r.repliedAt)}</p>
                  <p className="whitespace-pre-line">{r.supplierReply}</p>
                </div>
              ) : (
                <ReviewReply reviewId={r.id} />
              )}
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState title="No reviews yet." />
      )}
    </>
  );
}
