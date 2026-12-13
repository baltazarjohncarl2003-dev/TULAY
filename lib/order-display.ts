import type { Order, OrderStatus } from "@/lib/types";

/**
 * What the buyer sees for an order: the fulfilment status and, separately, where the payment stands. One map, so
 * the list, the order page, the chat card and the dashboard never disagree (docs/ui-audit/terminology.md).
 * The database uses `confirmed` both for COD orders and for split orders after the downpayment, and `paid` for
 * orders paid in full up front; neither word says what the buyer still owes, so payment is its own line.
 */
export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  pending_payment: "Awaiting payment",
  paid: "Confirmed",
  confirmed: "Confirmed",
  in_production: "In production",
  shipped: "Shipped",
  delivered: "Delivered",
  completed: "Completed",
  cancelled: "Cancelled",
};

type PaymentFields = Pick<
  Order,
  "status" | "paymentOption" | "totalCentavos" | "paidOnlineCentavos" | "downpaymentCentavos" | "shippingDueCentavos" | "refunds"
>;

export type PaymentSummary = {
  /** Short label for a pill, e.g. "Balance due". */
  label: string;
  tone: "due" | "done" | "neutral";
  /** Amount the buyer owes right now (0 when nothing is due). */
  dueNowCentavos: number;
  /** One line explaining the state, for the order page and the list. */
  detail: string;
  paidCentavos: number;
  /** Still to pay after what is due now (split balance after the downpayment), else 0. */
  laterCentavos: number;
  /** Refunds that went through, and refunds sent but not confirmed yet. Failed refunds count in neither. */
  refundedCentavos: number;
  pendingRefundCentavos: number;
};

/** The first online payment: the downpayment for split (and COD) orders, else the whole total. Mirrors checkout. */
export function firstPaymentCentavos(o: Pick<Order, "paymentOption" | "downpaymentCentavos" | "totalCentavos">): number {
  return o.paymentOption === "split" || o.paymentOption === "cod" ? o.downpaymentCentavos : o.totalCentavos;
}

/** Where the buyer's payment stands. Pure; amounts are integer centavos. */
export function paymentSummary(o: PaymentFields, php: (c: number) => string): PaymentSummary {
  const sum = (status: string) => o.refunds.filter((r) => r.status === status).reduce((s, r) => s + r.amountCentavos, 0);
  const refundedCentavos = sum("succeeded");
  const pendingRefundCentavos = sum("pending");
  const paid = o.paidOnlineCentavos;
  const base = { paidCentavos: paid, refundedCentavos, pendingRefundCentavos, laterCentavos: 0 };
  const refundState = (): Pick<PaymentSummary, "label" | "detail"> | null => {
    if (paid > 0 && refundedCentavos >= paid) return { label: "Refunded", detail: `${php(refundedCentavos)} refunded.` };
    if (pendingRefundCentavos > 0) {
      return { label: "Refund pending", detail: `A ${php(pendingRefundCentavos)} refund is being processed. It shows here once it goes through.` };
    }
    return null;
  };

  if (o.status === "cancelled") {
    if (paid === 0) return { ...base, label: "Not charged", tone: "neutral", dueNowCentavos: 0, detail: "Nothing was paid." };
    const refund = refundState();
    if (refund) return { ...base, ...refund, tone: "neutral", dueNowCentavos: 0 };
    // e.g. a refused refund, or a returned custom parcel (payment kept by design): never claim a refund is coming.
    return {
      ...base,
      label: "Paid, not refunded",
      tone: "neutral",
      dueNowCentavos: 0,
      detail: `${php(paid)} was paid and has not been refunded. If you expected a refund, contact BUYSON support.`,
    };
  }
  if (o.status === "pending_payment") {
    const first = firstPaymentCentavos(o);
    const later = o.totalCentavos - first;
    return {
      ...base,
      label: "Unpaid",
      tone: "due",
      dueNowCentavos: first,
      laterCentavos: later,
      detail:
        later > 0
          ? `Pay the ${php(first)} downpayment now. The ${php(later)} balance is due ${o.paymentOption === "cod" ? "on delivery" : "before the order ships"}.`
          : "Finish the payment to confirm this order. If you checked out several suppliers together, one payment covers all of them.",
    };
  }
  const balance = o.totalCentavos - paid;
  if (balance > 0 && o.paymentOption === "cod") {
    return { ...base, label: "Due on delivery", tone: "neutral", dueNowCentavos: 0, detail: `${php(paid)} paid online; ${php(balance)} due on delivery.` };
  }
  if (balance > 0) {
    return {
      ...base,
      label: "Balance due",
      tone: "due",
      dueNowCentavos: balance + o.shippingDueCentavos,
      detail: `${php(paid)} paid. Pay the ${php(balance)} balance so the order can ship.`,
    };
  }
  if (o.shippingDueCentavos > 0) {
    return {
      ...base,
      label: "Delivery difference due",
      tone: "due",
      dueNowCentavos: o.shippingDueCentavos,
      detail: `The delivery price changed. Pay ${php(o.shippingDueCentavos)} more so the supplier can book the pickup.`,
    };
  }
  const refund = refundState();
  if (refund) return { ...base, ...refund, tone: "neutral", dueNowCentavos: 0 };
  return {
    ...base,
    label: refundedCentavos > 0 ? "Paid, partly refunded" : "Fully paid",
    tone: "done",
    dueNowCentavos: 0,
    detail: refundedCentavos > 0 ? `${php(paid)} paid; ${php(refundedCentavos)} refunded.` : `${php(paid)} paid online.`,
  };
}
