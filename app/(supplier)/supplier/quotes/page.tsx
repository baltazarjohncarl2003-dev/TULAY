import Link from "next/link";
import { ChatRfqList } from "@/components/chat-rfq-list";
import { EmptyState, PageHeader, StatusPill } from "@/components/common";
import { buttonVariants } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Pager } from "@/app/(admin)/admin/orders/list-controls";
import { parseListParams } from "@/lib/data/admin-money";
import { loadDealPage } from "@/lib/data/deals";
import { php, quoteKnownTotal } from "@/lib/format";
import { latestQuotesOf } from "@/lib/quotes";
import type { DealBundle } from "@/lib/data/deals";
import { sellerGate } from "@/lib/seller-status";
import type { Quote } from "@/lib/types";

export const metadata = { title: "Quotes Sent" };

const START = sellerGate("none")!;

/** One revision's state, from the rows this seller can see (RLS shows a selection only when it is theirs). */
function quoteState(q: Quote, deals: DealBundle, today: string): { status: string; label: string } {
  const rfq = deals.rfqs.find((r) => r.id === q.rfqId);
  if (deals.selections.some((s) => s.quoteId === q.id)) return { status: "supplier_selected", label: "Selected" };
  const current = latestQuotesOf(deals.quotes, q.rfqId).find((x) => x.supplierId === q.supplierId);
  if (current && current.id !== q.id) return { status: "draft", label: `Replaced by Revision ${current.revision}` };
  if (rfq?.status === "cancelled") return { status: "cancelled", label: "Request cancelled" };
  if (rfq?.status === "supplier_selected") return { status: "cancelled", label: "Not selected" };
  if (q.validUntil < today) return { status: "cancelled", label: "Expired" };
  return { status: "quoting", label: "Waiting for the buyer" };
}

export default async function SupplierQuotesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = parseListParams(await searchParams, []);
  const { deals, paged } = await loadDealPage("supplier_quotes", params);
  // After the request data is read (Cache Components): today in Philippine time.
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Manila" });
  const supplierId = deals.viewer.supplierId;
  // paged.rows holds quote ids, newest first.
  const quotes = paged.rows.flatMap((id) => deals.quotes.find((q) => q.id === id) ?? []);
  const anyPartial = quotes.some((q) => quoteKnownTotal(q).partial);

  return (
    <>
      <PageHeader
        eyebrow="Quotes"
        title="Quotes Sent"
        description="Every quote you sent on quote requests (RFQ). Earlier revisions are kept as a record."
      />

      {quotes.length ? (
        <div className="flex flex-col gap-3">
          <div className="overflow-x-auto rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Quote</TableHead>
                  <TableHead>Quote request</TableHead>
                  <TableHead>Revision</TableHead>
                  <TableHead>Unit price</TableHead>
                  <TableHead>Estimated total</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {quotes.map((q) => {
                  const total = quoteKnownTotal(q);
                  const rfq = deals.rfqs.find((r) => r.id === q.rfqId);
                  const state = quoteState(q, deals, today);
                  return (
                    <TableRow key={q.id}>
                      <TableCell className="font-medium">{q.ref}</TableCell>
                      <TableCell>
                        <Link href={`/supplier/rfqs/${q.rfqId}`} className="text-primary underline">
                          {rfq ? `${rfq.ref} · ${rfq.product}` : "Open quote request"}
                        </Link>
                      </TableCell>
                      <TableCell>{`Revision ${q.revision}`}</TableCell>
                      <TableCell>{php(q.unitPriceCentavos)}</TableCell>
                      <TableCell>{total.partial ? `${php(total.totalCentavos)}*` : php(total.totalCentavos)}</TableCell>
                      <TableCell>
                        <StatusPill status={state.status} label={state.label} />
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
          {anyPartial && <p className="text-xs text-muted-foreground">* Leaves out the fees you did not fill in.</p>}
        </div>
      ) : (
        <EmptyState title="No quotes sent yet">
          {supplierId ? (
            <p>
              Start a quote from{" "}
              <Link href="/supplier/invites" className="text-primary underline">
                Invitations
              </Link>{" "}
              or{" "}
              <Link href="/supplier/requests" className="text-primary underline">
                Buyer Requests
              </Link>
              .
            </p>
          ) : (
            <>
              <p>{START.text}</p>
              <Link href={START.action.href} className={buttonVariants({ size: "sm" })}>
                {START.action.label}
              </Link>
            </>
          )}
        </EmptyState>
      )}
      {paged.pages > 1 && <Pager data={paged} params={params} />}
      <ChatRfqList side="supplier" />
    </>
  );
}
