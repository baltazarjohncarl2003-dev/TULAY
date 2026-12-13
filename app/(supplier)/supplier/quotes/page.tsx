import { requireVerifiedSeller } from "@/lib/auth";
import Link from "next/link";
import { ArrowRight, FileCheck2 } from "lucide-react";
import { EmptyState, PageHeader, StatusPill } from "@/components/common";
import { buttonVariants } from "@/components/ui/button";
import { Pager } from "@/app/(admin)/admin/orders/list-controls";
import { parseListParams } from "@/lib/data/admin-money";
import { loadDealPage } from "@/lib/data/deals";
import { date, php, qty, quoteKnownTotal } from "@/lib/format";
import { latestQuotesOf } from "@/lib/quotes";

export const metadata = { title: "Quotes Sent" };

export default async function SupplierQuotesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireVerifiedSeller();
  const params = parseListParams(await searchParams, []);
  const { deals, paged } = await loadDealPage("supplier_quotes", params);
  const supplierId = deals.viewer.supplierId;
  const quotes = paged.rows.flatMap((id) => deals.quotes.find((quote) => quote.id === id) ?? []);
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Manila" });

  return (
    <>
      <PageHeader
        eyebrow="Seller workspace"
        title="Quotes Sent"
        description="Review the quotations you have sent to buyers. Previous versions stay in your history."
      />

      {quotes.length ? (
        <section aria-label="Sent quotations" className="overflow-hidden rounded-xl border bg-card">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-muted/30 px-4 py-4 sm:px-5">
            <h2 className="text-card-title">Quotation History</h2>
            <p className="text-meta text-muted-foreground">{qty(paged.total)} sent version{paged.total === 1 ? "" : "s"}</p>
          </div>
          <ul className="divide-y">
            {quotes.map((quote) => {
              const total = quoteKnownTotal(quote);
              const request = deals.rfqs.find((rfq) => rfq.id === quote.rfqId);
              const latest = latestQuotesOf(deals.quotes, quote.rfqId).find((row) => row.supplierId === quote.supplierId);
              const previousVersion = latest?.id !== quote.id;
              const expired = quote.validUntil < today;
              return (
                <li key={quote.id} className="min-w-0 p-4 sm:p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-meta text-muted-foreground">
                        <span>{quote.ref}</span><span>Version {quote.revision}</span>
                        {previousVersion && <span className="rounded-full bg-muted px-2 py-0.5">Previous version</span>}
                        {expired && <StatusPill status="expired" />}
                      </div>
                      <h3 className="mt-2 break-words text-card-title">{request?.product ?? `Request ${quote.rfqId}`}</h3>
                      <p className="mt-1 text-sm text-muted-foreground">For buyer request {request?.ref ?? quote.rfqId}</p>
                    </div>
                    {request && <StatusPill status={request.status} />}
                  </div>
                  <dl className="mt-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
                    <div><dt className="text-meta text-muted-foreground">Quoted quantity</dt><dd className="mt-1 text-sm font-medium">{qty(quote.quantity)} {request?.unit ?? "units"}</dd></div>
                    <div><dt className="text-meta text-muted-foreground">Unit price</dt><dd className="price mt-1 break-words text-sm">{php(quote.unitPriceCentavos)}</dd></div>
                    <div><dt className="text-meta text-muted-foreground">Known total</dt><dd className="price mt-1 break-words text-sm">{php(total.totalCentavos)}</dd></div>
                    <div><dt className="text-meta text-muted-foreground">{expired ? "Expired on" : "Valid until"}</dt><dd className="mt-1 text-sm font-medium">{date(quote.validUntil)}</dd></div>
                  </dl>
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t pt-3">
                    <p className="text-sm text-muted-foreground">{total.partial ? "Fees not provided are excluded from this total." : "Total includes the fees provided in this version."}</p>
                    <Link href={`/supplier/rfqs/${quote.rfqId}`} className={buttonVariants({ variant: "outline", className: "min-h-11 w-full gap-2 px-4 sm:w-auto" })}>
                      View request<ArrowRight aria-hidden className="size-4" />
                    </Link>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ) : (
        <EmptyState title="No quotations sent yet">
          <FileCheck2 aria-hidden className="size-8 text-primary" />
          <p>Review buyer invitations to find a request you can quote.</p>
          <Link href={supplierId ? "/supplier/invites" : "/supplier/profile"} className={buttonVariants({ className: "min-h-11 px-4" })}>
            {supplierId ? "View Invitations" : "Complete Business Setup"}
          </Link>
        </EmptyState>
      )}
      {paged.pages > 1 && <Pager data={paged} params={params} />}
    </>
  );
}
