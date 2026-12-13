"use client";

import { useState } from "react";
import { ConfirmButton } from "@/components/confirm-button";
import { useServerAction } from "@/components/form";
import { adminRefundUnmatched } from "@/lib/actions/orders";
import { php } from "@/lib/format";

/** Finance: refund a payment that matches no order. Names the payment and amount before sending. */
export function UnmatchedRefund({
  paymentId,
  idempotencyKey,
  amountCentavos,
  providerRef,
}: {
  paymentId: string;
  idempotencyKey: string;
  amountCentavos: number;
  providerRef: string | null;
}) {
  const { run, pending } = useServerAction();
  // The payment stays "needs_review" after its refund, so block a second click on this page view.
  const [sent, setSent] = useState(false);

  return (
    <ConfirmButton
      label={sent ? "Refund Sent" : "Refund in Full"}
      title="Refund this payment in full?"
      confirmLabel="Refund in Full"
      cancelLabel="Not Yet"
      variant="outline"
      size="sm"
      pending={pending}
      disabled={sent}
      onConfirm={() => run(() => adminRefundUnmatched(paymentId, idempotencyKey), "Refund sent", () => setSent(true))}
    >
      Everything the gateway received for this payment{providerRef ? ` (${providerRef})` : ""} goes back to the payer. That can differ
      from the {php(amountCentavos)} the checkout expected, which is why the payment is under review. This cannot be undone.
    </ConfirmButton>
  );
}
