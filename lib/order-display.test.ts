import { describe, expect, it } from "vitest";
import { php } from "./format";
import { ORDER_STATUS_LABEL, paymentSummary } from "./order-display";

const order = (o: Partial<Parameters<typeof paymentSummary>[0]> = {}): Parameters<typeof paymentSummary>[0] => ({
  status: "paid",
  paymentOption: "online",
  totalCentavos: 100_000,
  paidOnlineCentavos: 100_000,
  downpaymentCentavos: 0,
  shippingDueCentavos: 0,
  refunds: [],
  ...o,
});

describe("order status labels", () => {
  it("never says cash on delivery and names pending payment one way", () => {
    expect(ORDER_STATUS_LABEL.confirmed).toBe("Confirmed");
    expect(ORDER_STATUS_LABEL.pending_payment).toBe("Awaiting payment");
  });
});

describe("paymentSummary", () => {
  it("split order awaiting payment asks for the downpayment, not the total (F-BUY-002)", () => {
    const s = paymentSummary(order({ status: "pending_payment", paymentOption: "split", downpaymentCentavos: 30_000, paidOnlineCentavos: 0 }), php);
    expect(s).toMatchObject({ label: "Unpaid", dueNowCentavos: 30_000, laterCentavos: 70_000 });
    expect(s.detail).toContain("₱300.00 downpayment");
  });
  it("split order after the downpayment shows the balance due (F-SHR-001)", () => {
    const s = paymentSummary(order({ status: "confirmed", paymentOption: "split", downpaymentCentavos: 30_000, paidOnlineCentavos: 30_000 }), php);
    expect(s).toMatchObject({ label: "Balance due", tone: "due", dueNowCentavos: 70_000 });
  });
  it("adds a delivery difference to what is due now", () => {
    const s = paymentSummary(order({ status: "confirmed", paymentOption: "split", paidOnlineCentavos: 30_000, shippingDueCentavos: 5_000 }), php);
    expect(s.dueNowCentavos).toBe(75_000);
    expect(paymentSummary(order({ shippingDueCentavos: 5_000 }), php)).toMatchObject({ label: "Delivery difference due", dueNowCentavos: 5_000 });
  });
  it("fully paid order owes nothing", () => {
    expect(paymentSummary(order(), php)).toMatchObject({ label: "Fully paid", tone: "done", dueNowCentavos: 0 });
  });
  const refund = (status: "pending" | "succeeded" | "failed", amountCentavos = 100_000) => ({ id: status, amountCentavos, status, reason: "", createdAt: "" });
  it("cancelled order: pending refund is not called refunded; failed refunds count for nothing", () => {
    expect(paymentSummary(order({ status: "cancelled", refunds: [refund("failed"), refund("pending")] }), php)).toMatchObject({
      label: "Refund pending",
      refundedCentavos: 0,
      pendingRefundCentavos: 100_000,
    });
    expect(paymentSummary(order({ status: "cancelled", refunds: [refund("succeeded")] }), php).label).toBe("Refunded");
    expect(paymentSummary(order({ status: "cancelled", paidOnlineCentavos: 0 }), php).label).toBe("Not charged");
  });
  it("cancelled but paid and not refunded never reads as not charged", () => {
    const s = paymentSummary(order({ status: "cancelled", refunds: [refund("failed")] }), php);
    expect(s.label).toBe("Paid, not refunded");
    expect(s.detail).not.toMatch(/refund (is )?coming|not yet recorded/);
  });
  it("a delivered order refunded in full says Refunded, partly says so", () => {
    expect(paymentSummary(order({ status: "delivered", refunds: [refund("succeeded")] }), php).label).toBe("Refunded");
    expect(paymentSummary(order({ status: "delivered", refunds: [refund("succeeded", 20_000)] }), php).label).toBe("Paid, partly refunded");
  });
  it("COD downpayment says the balance is due on delivery", () => {
    const s = paymentSummary(order({ status: "pending_payment", paymentOption: "cod", downpaymentCentavos: 30_000, paidOnlineCentavos: 0 }), php);
    expect(s.detail).toContain("due on delivery");
  });
});
