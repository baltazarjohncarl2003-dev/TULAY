import { paymentSummary, splitBalanceDue } from "@/lib/order-display";
import { requireVerifiedSeller } from "@/lib/auth";
import Link from "next/link";
import { EmptyState, PageHeader, StatusPill } from "@/components/common";
import { buttonVariants } from "@/components/ui/button";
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
const readyToBook = (o: Order) =>
  o.fulfilmentMode === "courier" &&
  !o.shipment && !o.courierBookingClaimedAt && !splitBalanceDue(o) && o.shippingDueCentavos === 0 &&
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
  { key: "action", label: "Needs action" },
  { key: "open", label: "In progress" },
  { key: "closed", label: "Closed" },
  { key: "all", label: "All" },
] as const;

export default async function SupplierOrdersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireVerifiedSeller();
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
        eyebrow="Seller workspace"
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
                className: "min-h-11",
              }),
            )}
          >
            {t.label}
          </Link>
        ))}
      </nav>

      {courier && (
        <BulkBook courierLabel={carrierLabel(courier)} orders={open.filter(readyToBook).map((o) => ({ id: o.id, ref: o.ref }))} />
      )}

      {shown.length ? (
        <>
          <div className="grid min-w-0 gap-4 xl:grid-cols-2">
            {shown.map((o) => {
              const receive = youReceive(o, manual[o.id] ?? 0, nets[o.id]);
              const step = nextStep(o);
              return (
                <article key={o.id} className="flex min-w-0 flex-col gap-4 rounded-lg border bg-card p-4 sm:p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h2 className="text-card-title break-words"><Link href={`/supplier/orders/${o.id}`} className="inline-flex min-h-11 items-center text-primary underline-offset-4 hover:underline">{o.ref}</Link></h2>
                      {o.paymentOption === "cod" && <span className="rounded bg-muted px-1.5 py-0.5 text-xs">COD</span>}
                    </div>
                    <div className="flex flex-col gap-1"><span className="text-xs text-muted-foreground">Order status</span><StatusPill status={o.status} /></div>
                  </div>
                  <ul className="flex min-w-0 flex-col gap-2 text-sm">
                    {o.items.map((item) => <li key={item.id} className="break-words"><span className="font-medium">{item.title}</span>{item.variantName && <span className="text-muted-foreground"> · {item.variantName}</span>}<span className="block text-muted-foreground">Quantity: {qty(item.quantity)} {item.unit}</span></li>)}
                  </ul>
                  <dl className="grid min-w-0 grid-cols-1 gap-3 border-t pt-4 min-[400px]:grid-cols-2">
                    <div className="min-w-0"><dt className="text-xs text-muted-foreground">Order total</dt><dd className="price break-words">{php(o.totalCentavos)}</dd></div>
                    <div className="min-w-0"><dt className="text-xs text-muted-foreground">You receive</dt><dd className="price break-words">{receive === null ? "—" : php(receive)}</dd></div>
                    <div className="min-w-0"><dt className="text-xs text-muted-foreground">Paid online</dt><dd className="price break-words">{php(o.paidOnlineCentavos)}</dd></div>
                    <div className="min-w-0"><dt className="text-xs text-muted-foreground">Payment status</dt><dd className="text-sm break-words">{paymentSummary(o)}</dd></div>
                    {o.paymentOption === "split" && <div className="min-w-0"><dt className="text-xs text-muted-foreground">Split payment downpayment</dt><dd className="price break-words">{php(o.downpaymentCentavos)}</dd></div>}
                    <div className="min-w-0"><dt className="text-xs text-muted-foreground">Payment date</dt><dd className="text-sm">{o.paidAt ? date(o.paidAt) : "No payment date recorded"}</dd></div>
                    <div className="min-w-0"><dt className="text-xs text-muted-foreground">Tracking</dt><dd className="font-mono text-sm break-all">{o.shipment?.trackingRef || "Not available yet"}</dd></div>
                  </dl>
                  <div className="rounded-lg bg-surface p-3">
                    <p className="mb-1 text-xs text-muted-foreground">Next step</p>
                    <p className={cn("text-sm break-words", step?.action ? "font-medium" : "text-muted-foreground")}>{step?.label ?? "No action needed"}</p>
                  </div>
                  <div className="mt-auto border-t pt-4"><Link href={`/supplier/orders/${o.id}`} className={buttonVariants({ variant: step?.action ? "default" : "outline", className: "min-h-11" })}>View order</Link></div>
                </article>
              );
            })}
          </div>
          {paged && paged.pages > 1 && <div className="[&_a]:min-h-11"><Pager data={paged} params={params} extra={{ view: tab }} /></div>}
        </>
      ) : (
        <EmptyState title={paged?.total ? "No sales orders on this page." : tab === "action" ? "Nothing needs your action." : tab === "all" ? "No sales orders yet." : "No sales orders match this view."}>
          <p>{paged?.total ? "Choose the first page to see sales orders in this view." : tab === "all" ? "Buyer purchases will appear here so you can follow payment and fulfilment." : "Choose All to see orders across every stage."}</p>
          {(paged?.total || tab !== "all") && <Link href={paged?.total ? `/supplier/orders?view=${tab}` : "/supplier/orders?view=all"} className={buttonVariants({ variant: "outline", className: "min-h-11" })}>{paged?.total ? "Go to the first page" : "View all orders"}</Link>}
        </EmptyState>
      )}
    </>
  );
}
