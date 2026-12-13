import { paymentSummary } from "@/lib/order-display";
import Link from "next/link";
import { EmptyState, PageHeader, StatusPill } from "@/components/common";
import { buttonVariants } from "@/components/ui/button";
import { Pager } from "@/app/(admin)/admin/orders/list-controls";
import { parseListParams } from "@/lib/data/admin-money";
import { listOrderPage, payUrlFor } from "@/lib/data/orders";
import { date, php, qty, sentence } from "@/lib/format";
import type { Order, OrderStatus } from "@/lib/types";

export const metadata = { title: "My Purchases" };

const STATUSES = ["pending_payment", "paid", "confirmed", "in_production", "shipped", "delivered", "completed", "cancelled"] as const satisfies readonly OrderStatus[];

export default async function BuyerOrdersPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = parseListParams(await searchParams, STATUSES);
  const status = STATUSES.find((value) => value === params.status);
  const orders = await listOrderPage("buyer", { page: params.page, status });

  return (
    <>
      <PageHeader eyebrow="Buyer workspace" title="My Purchases" description="Follow payments, production and delivery for each purchase." />

      <nav aria-label="Purchase status filters" className="mb-5 flex flex-wrap gap-2">
        {["", ...STATUSES].map((value) => (
          <Link
            key={value}
            href={value ? `/buyer/orders?status=${value}` : "/buyer/orders"}
            aria-current={params.status === value ? "page" : undefined}
            className={buttonVariants({ variant: params.status === value ? "default" : "outline", className: "min-h-11" })}
          >
            {value ? sentence(value) : "All"}
          </Link>
        ))}
      </nav>

      {orders.rows.length ? (
        <div className="grid min-w-0 gap-4 xl:grid-cols-2">
          {orders.rows.map((order) => <PurchaseCard key={order.id} order={order} />)}
        </div>
      ) : orders.total ? (
        <EmptyState title="No purchases on this page.">
          <Link href={status ? `/buyer/orders?status=${status}` : "/buyer/orders"} className={buttonVariants({ variant: "outline", className: "min-h-11" })}>Go to the first page</Link>
        </EmptyState>
      ) : status ? (
        <EmptyState title="No purchases with this status.">
          <Link href="/buyer/orders" className={buttonVariants({ variant: "outline", className: "min-h-11" })}>View all purchases</Link>
        </EmptyState>
      ) : (
        <EmptyState title="No purchases yet.">
          <Link href="/marketplace" className={buttonVariants({ className: "min-h-11" })}>
            Browse the marketplace
          </Link>
        </EmptyState>
      )}
      {orders.pages > 1 && <div className="[&_a]:min-h-11"><Pager data={orders} params={params} /></div>}
    </>
  );
}

function PurchaseCard({ order: o }: { order: Order }) {
  const payUrl = payUrlFor(o);
  return (
    <article className="flex min-w-0 flex-col gap-4 rounded-lg border bg-card p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-card-title break-words"><Link href={`/buyer/orders/${o.id}`} className="inline-flex min-h-11 items-center text-primary underline-offset-4 hover:underline">{o.ref}</Link></h2>
          <p className="text-sm break-words text-muted-foreground">{o.supplierName}</p>
        </div>
        <div className="flex flex-col gap-1"><span className="text-xs text-muted-foreground">Order status</span><StatusPill status={o.status} /></div>
      </div>
      <ul className="flex min-w-0 flex-col gap-2 text-sm">
        {o.items.map((item) => <li key={item.id} className="break-words"><span className="font-medium">{item.title}</span>{item.variantName && <span className="text-muted-foreground"> · {item.variantName}</span>}<span className="block text-muted-foreground">Quantity: {qty(item.quantity)} {item.unit}</span></li>)}
      </ul>
      <dl className="grid min-w-0 grid-cols-1 gap-3 border-t pt-4 min-[400px]:grid-cols-2">
        <div className="min-w-0"><dt className="text-xs text-muted-foreground">Order total</dt><dd className="price break-words">{php(o.totalCentavos)}</dd></div>
        <div className="min-w-0"><dt className="text-xs text-muted-foreground">Paid online</dt><dd className="price break-words">{php(o.paidOnlineCentavos)}</dd></div>
        <div className="min-w-0"><dt className="text-xs text-muted-foreground">Payment status</dt><dd className="text-sm break-words">{paymentSummary(o)}</dd></div>
        <div className="min-w-0"><dt className="text-xs text-muted-foreground">Placed</dt><dd className="text-sm">{date(o.createdAt)}</dd></div>
        {o.paymentOption === "split" && <div className="min-w-0"><dt className="text-xs text-muted-foreground">Split payment downpayment</dt><dd className="price break-words">{php(o.downpaymentCentavos)}</dd></div>}
      </dl>
      <div className="mt-auto flex flex-wrap gap-2 border-t pt-4">
        <Link href={`/buyer/orders/${o.id}`} className={buttonVariants({ variant: "outline", className: "min-h-11" })}>View purchase</Link>
        {payUrl && <Link href={payUrl} className={buttonVariants({ className: "min-h-11" })}>Pay now</Link>}
      </div>
    </article>
  );
}
