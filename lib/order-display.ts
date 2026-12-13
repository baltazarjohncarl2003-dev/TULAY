import type { Order } from "@/lib/types";
import { php, sentence } from "@/lib/format";

type Payment = Pick<Order, "status" | "paymentOption" | "paidOnlineCentavos" | "totalCentavos" | "payment">;

/** Display only. Confirmed online receipts are separate from the production stage and refunds. */
export function paymentSummary(order: Payment) {
  const received = order.paidOnlineCentavos;
  if (order.status === "cancelled") return received ? "Payment received before cancellation" : "Cancelled before payment";
  if (order.status === "pending_payment") {
    return order.payment && order.payment.status !== "pending"
      ? sentence(order.payment.status) : order.paymentOption === "split" ? "Awaiting downpayment" : "Awaiting payment";
  }
  if (order.paymentOption === "cod") return "Cash on delivery";
  if (received >= order.totalCentavos && received > 0) return "Paid in full";
  if (order.paymentOption === "split") return php(order.totalCentavos - received) + " balance outstanding";
  return order.payment ? sentence(order.payment.status) : "Payment details unavailable";
}

export function splitBalanceDue(order: Payment) {
  return order.paymentOption === "split" && order.status !== "pending_payment" && order.status !== "cancelled"
    && order.totalCentavos > order.paidOnlineCentavos;
}
