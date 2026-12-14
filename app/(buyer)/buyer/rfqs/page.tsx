import Link from "next/link";
import { ChatRfqList } from "@/components/chat-rfq-list";
import { EmptyState, PageHeader, StatusPill } from "@/components/common";
import { buttonVariants } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Pager } from "@/app/(admin)/admin/orders/list-controls";
import { parseListParams } from "@/lib/data/admin-money";
import { loadDealPage } from "@/lib/data/deals";
import { qty } from "@/lib/format";
import { RFQ_STATUS_LABEL } from "@/lib/rfq-display";

export const metadata = { title: "My Quote Requests" };

export default async function BuyerRfqsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = parseListParams(await searchParams, []);
  const { deals, paged } = await loadDealPage("buyer_rfqs", params);
  // paged.rows holds this page's RFQ ids, newest first.
  const rfqs = paged.rows.flatMap((id) => deals.rfqs.find((r) => r.id === id) ?? []);

  return (
    <>
      <PageHeader
        eyebrow="Quotes"
        title="My Quote Requests"
        description="Every quote request (RFQ) you posted and the quotes suppliers sent back."
        actions={
          <Link href="/buyer/rfqs/new" className={buttonVariants()}>
            Request Quotations
          </Link>
        }
      />

      {rfqs.length ? (
        <div className="overflow-x-auto rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Ref</TableHead>
                <TableHead>Product</TableHead>
                <TableHead>Quantity</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rfqs.map((r) => {
                const isDraft = r.status === "draft";
                return (
                  <TableRow key={r.id}>
                    <TableCell className="font-semibold">{r.ref}</TableCell>
                    <TableCell>{r.product}</TableCell>
                    <TableCell>
                      {qty(r.quantity)} {r.unit}
                    </TableCell>
                    <TableCell>
                      <StatusPill status={r.status} label={RFQ_STATUS_LABEL[r.status]} />
                    </TableCell>
                    <TableCell className="text-right">
                      <Link
                        href={isDraft ? `/buyer/rfqs/new?draft=${r.id}` : `/buyer/rfqs/${r.id}`}
                        className={buttonVariants({ variant: "outline", size: "sm" })}
                      >
                        {isDraft ? "Edit Draft" : "View"}
                      </Link>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      ) : paged.total ? (
        // ?page= past the last page: the account has requests, just none on this page.
        <EmptyState title="No quote requests on this page">
          <Link href="/buyer/rfqs" className={buttonVariants({ variant: "outline" })}>
            Go to First Page
          </Link>
        </EmptyState>
      ) : (
        <EmptyState title="No quote requests yet">
          <p>Tell suppliers what you need and compare the quotes they send.</p>
          <Link href="/buyer/rfqs/new" className={buttonVariants()}>
            Request Quotations
          </Link>
        </EmptyState>
      )}
      {paged.pages > 1 && <Pager data={paged} params={params} />}
      <ChatRfqList side="buyer" />
    </>
  );
}
