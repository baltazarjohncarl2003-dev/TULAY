import Link from "next/link";
import { EmptyState, PageHeader } from "@/components/common";
import { OrderPills } from "@/components/order-status";
import { buttonVariants } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Pager } from "@/app/(admin)/admin/orders/list-controls";
import { parseListParams } from "@/lib/data/admin-money";
import { listOrderPage, payUrlFor } from "@/lib/data/orders";
import { date, php } from "@/lib/format";

export const metadata = { title: "My Purchases" };

export default async function BuyerOrdersPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = parseListParams(await searchParams, []);
  const orders = await listOrderPage("buyer", { page: params.page });

  return (
    <>
      <PageHeader eyebrow="Purchases" title="My Purchases" description="Payments, production and deliveries for everything you bought." />

      {orders.rows.length ? (
        <>
          <div className="overflow-x-auto rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Ref</TableHead>
                  <TableHead>Supplier</TableHead>
                  <TableHead>Items</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                  <TableHead>Status and payment</TableHead>
                  <TableHead>Date</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {orders.rows.map((o) => {
                  const [first] = o.items;
                  const payUrl = payUrlFor(o);
                  return (
                    <TableRow key={o.id}>
                      <TableCell className="font-semibold">
                        <Link href={`/buyer/orders/${o.id}`} className="underline-offset-4 hover:underline">
                          {o.ref}
                        </Link>
                      </TableCell>
                      <TableCell>{o.supplierName}</TableCell>
                      <TableCell>
                        {first ? first.title : "—"}
                        {o.items.length > 1 && <span className="text-muted-foreground"> +{o.items.length - 1} more</span>}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{php(o.totalCentavos)}</TableCell>
                      <TableCell>
                        <div className="flex flex-col items-start gap-1">
                          <OrderPills order={o} />
                          {payUrl ? (
                            <Link href={payUrl} className="text-xs font-medium text-primary underline underline-offset-4">
                              Pay Now
                            </Link>
                          ) : (
                            o.status !== "pending_payment" &&
                            o.status !== "cancelled" &&
                            o.totalCentavos + o.shippingDueCentavos > o.paidOnlineCentavos && (
                              <Link href={`/buyer/orders/${o.id}`} className="text-xs font-medium text-primary underline underline-offset-4">
                                Pay on the purchase page
                              </Link>
                            )
                          )}
                        </div>
                      </TableCell>
                      <TableCell>{date(o.createdAt)}</TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
          {orders.pages > 1 && <Pager data={orders} params={params} />}
        </>
      ) : orders.total ? (
        // ?page= past the last page: the account has purchases, just none on this page (F-BUY-029).
        <EmptyState title="No purchases on this page">
          <Link href="/buyer/orders" className={buttonVariants({ variant: "outline" })}>
            Go to First Page
          </Link>
        </EmptyState>
      ) : (
        <EmptyState title="No purchases yet">
          <p>Orders you place from your cart or from an accepted quote show up here.</p>
          <Link href="/marketplace" className={buttonVariants()}>
            Browse Products
          </Link>
        </EmptyState>
      )}
    </>
  );
}
