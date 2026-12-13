import { cn } from "@/lib/utils";
import { StatusPill, TONE } from "@/components/common";
import { php } from "@/lib/format";
import { ORDER_STATUS_LABEL, paymentSummary } from "@/lib/order-display";
import type { Order, OrderStatus } from "@/lib/types";

/** Fulfilment status in the shared wording (never "cash on delivery" while COD is off). */
export function OrderStatusPill({ status }: { status: OrderStatus }) {
  return <StatusPill status={status} label={ORDER_STATUS_LABEL[status]} />;
}

const PAY_TONE = { due: TONE.warn, done: TONE.good, neutral: TONE.neutral } as const;

/** Where the payment stands, shown beside the order status: "Balance due", "Fully paid", "Unpaid"… */
export function PaymentPill({ order, className }: { order: Parameters<typeof paymentSummary>[0]; className?: string }) {
  const s = paymentSummary(order, php);
  return (
    <span className={cn("inline-flex w-fit items-center rounded-full px-2 py-0.5 text-xs font-medium", PAY_TONE[s.tone], className)}>
      {s.label}
      {s.dueNowCentavos > 0 && order.status !== "pending_payment" && ` · ${php(s.dueNowCentavos)}`}
    </span>
  );
}

/** Both pills, for list rows and page headers. */
export function OrderPills({ order }: { order: Pick<Order, "status"> & Parameters<typeof paymentSummary>[0] }) {
  return (
    <span className="flex flex-wrap items-center gap-1">
      <OrderStatusPill status={order.status} />
      <PaymentPill order={order} />
    </span>
  );
}
