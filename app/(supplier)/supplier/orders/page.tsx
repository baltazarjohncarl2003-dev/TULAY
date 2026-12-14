import Link from "next/link";
import { EmptyState, PageHeader } from "@/components/common";
import { SellerGateNotice } from "@/components/seller-gate-notice";
import { OrderPills } from "@/components/order-status";
import { buttonVariants } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { manualRefundsByOrder } from "@/lib/data/claims";
import { Pager } from "@/app/(admin)/admin/orders/list-controls";
import { parseListParams } from "@/lib/data/admin-money";
import { listOpenOrders, listOrderPage } from "@/lib/data/orders";
import { orderPayableNets, youReceive } from "@/lib/data/payouts";
import { mySupplierId, nextStep } from "@/lib/data/supplier";
import { date, php, qty } from "@/lib/format";
import { getCourier } from "@/lib/shipping";
import { carrierLabel } from "@/lib/shipping/couriers";
import type { Order } from "@/lib/types";
import { cn } from "@/lib/utils";
import { BulkBook } from "./bulk-book";

export const metadata = { title: "Sales Orders" };

// Courier orders BUYSON can book now: no tracking yet, and paid stock orders or custom orders in production.
// Leaves out orders already being booked and orders waiting for the buyer to pay a delivery difference.
const readyToBook = (o: Order) =>
  o.fulfilmentMode === "courier" &&
  !o.shipment &&
  o.courierBookingClaimedAt === null &&
  o.shippingDueCentavos === 0 &&
  (o.status === "in_production" || ((o.status === "paid" || o.status === "confirmed") && !o.custom));

// The courier that can book from BUYSON. The fake one throws in production; the page must still render there.
function bookableCourier() {
  try {
    return getCourier().name;
  } catch {
    return null;
  }
}

const TABS = [
  { key: "action", label: "Needs Action" },
  { key: "open", label: "In Progress" },
  { key: "closed", label: "Closed" },
  { key: "all", label: "All" },
] as const;

export default async function SupplierOrdersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const tab = TABS.find((t) => t.key === sp.view)?.key ?? "all";
  const params = parseListParams(sp, []);
  const supplierId = await mySupplierId();
  const [open, paged, manual, nets] = await Promise.all([
    listOpenOrders("supplier"),
    tab === "closed" || tab === "all"
      ? listOrderPage("supplier", {
          page: params.page,
          closed: tab === "closed",
        })
      : null,
    manualRefundsByOrder(),
    supplierId ? orderPayableNets(supplierId) : ({} as Record<string, number>),
  ]);
  const shown = paged ? paged.rows : tab === "action" ? open.filter((o) => nextStep(o)?.action) : open;

  const courier = bookableCourier();

  return (
    <>
      <PageHeader
        eyebrow="Sales Orders"
        title="Sales Orders"
        description="Orders to your business. Buyer contact details appear on each order once it is paid or confirmed."
      />

      <nav aria-label="Order filters" className="mb-4 flex flex-wrap gap-2">
        {TABS.map((t) => (
          <Link
            key={t.key}
            href={`/supplier/orders?view=${t.key}`}
            aria-current={t.key === tab ? "page" : undefined}
            className={cn(
              buttonVariants({
                variant: t.key === tab ? "default" : "outline",
                size: "sm",
              }),
            )}
          >
            {t.label}
          </Link>
        ))}
      </nav>

      <SellerGateNotice />
      {/* Only a store can have orders to book; an account that never applied sees no booking panel. */}
      {courier && supplierId && (
        <BulkBook courierLabel={carrierLabel(courier)} orders={open.filter(readyToBook).map((o) => ({ id: o.id, ref: o.ref }))} />
      )}

      {shown.length ? (
        <>
          <div className="overflow-x-auto rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Order</TableHead>
                  <TableHead>Items</TableHead>
                  <TableHead>Total</TableHead>
                  <TableHead>You receive (estimate)</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Next step</TableHead>
                  <TableHead>Tracking</TableHead>
                  <TableHead>Date</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {shown.map((o) => {
                  const receive = youReceive(o, manual[o.id] ?? 0, nets[o.id]);
                  const step = nextStep(o);
                  return (
                    <TableRow key={o.id}>
                      <TableCell className="font-medium">
                        <Link href={`/supplier/orders/${o.id}`} className="text-primary underline">
                          {o.ref}
                        </Link>
                        {o.paymentOption === "cod" && <span className="ml-2 rounded bg-muted px-1.5 py-0.5 text-xs">COD</span>}
                      </TableCell>
                      <TableCell>{o.items.map((i) => `${i.title} × ${qty(i.quantity)}`).join(", ")}</TableCell>
                      <TableCell>{php(o.totalCentavos)}</TableCell>
                      <TableCell>{receive === null ? "—" : php(receive)}</TableCell>
                      <TableCell>
                        <OrderPills order={o} />
                      </TableCell>
                      <TableCell className={step?.action ? "font-medium" : "text-muted-foreground"}>{step?.label ?? "—"}</TableCell>
                      <TableCell className="font-mono text-xs">{o.shipment?.trackingRef ?? "—"}</TableCell>
                      <TableCell>
                        <span className="sr-only">{o.paymentOption === "cod" ? "Confirmed (COD) " : "Paid "}</span>
                        {date(o.paidAt)}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
          {paged && paged.pages > 1 && <Pager data={paged} params={params} extra={{ view: tab }} />}
        </>
      ) : (
        <EmptyState
          title={tab === "all" ? "No sales orders yet" : tab === "action" ? "Nothing needs your action" : "No sales orders match this filter"}
        >
          <p>Orders appear here once a buyer pays.</p>
        </EmptyState>
      )}
    </>
  );
}
