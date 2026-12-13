import Link from "next/link";
import { ArrowRight, FilePlus2, Inbox, MapPin } from "lucide-react";
import { EmptyState, PageHeader, StatusPill } from "@/components/common";
import { buttonVariants } from "@/components/ui/button";
import { Pager } from "@/app/(admin)/admin/orders/list-controls";
import { parseListParams } from "@/lib/data/admin-money";
import { loadDealPage } from "@/lib/data/deals";
import { date, qty } from "@/lib/format";
import { latestQuotesOf } from "@/lib/quotes";

export const metadata = { title: "Quotes Received" };

export default async function BuyerRfqsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = parseListParams(await searchParams, []);
  const { deals, paged } = await loadDealPage("buyer_rfqs", params);
  // The page contains requests, including drafts, rather than individual quote revisions.
  const rfqs = paged.rows.flatMap((id) => deals.rfqs.find((request) => request.id === id) ?? []);
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Manila" });

  return (
    <>
      <PageHeader
        eyebrow="Buying Workspace"
        title="Quotes Received"
        description="Review supplier quotations by request, or continue a request you have saved as a draft."
        actions={
          <Link href="/buyer/rfqs/new" className={buttonVariants({ className: "min-h-11 gap-2 px-4" })}>
            <FilePlus2 aria-hidden className="size-4" />
            Request quotations
          </Link>
        }
      />

      {rfqs.length ? (
        <section aria-label="Your requests and quotations" className="overflow-hidden rounded-xl border bg-card">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-muted/30 px-4 py-4 sm:px-5">
            <h2 className="text-card-title">Your Requests</h2>
            <p className="text-meta text-muted-foreground">{qty(paged.total)} request{paged.total === 1 ? "" : "s"}</p>
          </div>
          <div role="table" aria-label="Quotation requests" className="divide-y">
            <div role="row" className="sr-only">
              <span role="columnheader">Product</span>
              <span role="columnheader">Request and quotations</span>
              <span role="columnheader">Action</span>
            </div>
            {rfqs.map((request) => {
              const isDraft = request.status === "draft";
              const quotes = latestQuotesOf(deals.quotes, request.id);
              const valid = quotes.filter((quote) => quote.validUntil >= today);
              const nextExpiry = valid.map((quote) => quote.validUntil).sort()[0];
              return (
                <div key={request.id} role="row" className="grid min-w-0 gap-x-4 gap-y-3 p-4 sm:p-5 lg:grid-cols-[minmax(0,1fr)_auto]">
                  <div role="cell" className="min-w-0">
                    <h3 className="break-words text-card-title">{request.product}</h3>
                  </div>
                  <div role="cell" className="min-w-0 lg:col-start-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-meta font-medium text-muted-foreground">{request.ref}</span>
                      <StatusPill status={request.status} />
                    </div>
                    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
                      <span>{qty(request.quantity)} {request.unit}</span>
                      <span className="inline-flex items-center gap-1.5"><MapPin aria-hidden className="size-4 shrink-0" />{request.city}, {request.province}</span>
                      <span>Created {date(request.createdAt)}</span>
                    </div>
                    <p className="mt-3 flex items-start gap-2 text-sm">
                      <Inbox aria-hidden className="mt-0.5 size-4 shrink-0 text-primary" />
                      <span>
                        {isDraft ? "Draft saved. Send your request when it is ready." : <>{quotes.length} quote{quotes.length === 1 ? "" : "s"} received</>}
                        {!isDraft && quotes.length > 0 && (
                          <span className="mt-1 block text-meta text-muted-foreground">
                            {valid.length ? `${valid.length} currently valid · Next expiry ${date(nextExpiry)}` : "These quotations have expired. Open the request to review the conversation."}
                          </span>
                        )}
                      </span>
                    </p>
                  </div>
                  <div role="cell" className="lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:self-center">
                    <Link
                    href={isDraft ? `/buyer/rfqs/new?draft=${request.id}` : `/buyer/rfqs/${request.id}`}
                    className={buttonVariants({ variant: "outline", className: "min-h-11 w-full gap-2 px-4 sm:w-auto" })}
                  >
                    {isDraft ? "Edit draft" : "View request"}
                    <ArrowRight aria-hidden className="size-4" />
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ) : (
        <EmptyState title="Start with what your business needs">
          <p>Request quotations from suppliers, then compare their responses here.</p>
          <Link href="/buyer/rfqs/new" className={buttonVariants({ className: "min-h-11 gap-2 px-4" })}>
            <FilePlus2 aria-hidden className="size-4" />Request quotations
          </Link>
        </EmptyState>
      )}
      {paged.pages > 1 && <Pager data={paged} params={params} />}
    </>
  );
}
