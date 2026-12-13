"use client";

import { ConfirmButton } from "@/components/confirm-button";
import { useServerAction } from "@/components/form";
import { reissueRefund, retryRefund } from "@/lib/actions/orders";
import { php } from "@/lib/format";

/**
 * Finance: re-send a pending refund ("retry", same key, so the gateway cannot pay it twice) or issue a NEW refund
 * for a failed one ("again", a new key). Both name the amount and the order first.
 */
export function RefundActions({
  refundId,
  mode,
  amountCentavos,
  orderRef,
}: {
  refundId: string;
  mode: "retry" | "again";
  amountCentavos: number;
  orderRef: string | null;
}) {
  const { run, pending } = useServerAction();
  const what = orderRef ? `order ${orderRef}` : "this unmatched payment";
  return mode === "retry" ? (
    <ConfirmButton
      label="Retry"
      title={`Send the ${php(amountCentavos)} refund for ${what} again?`}
      confirmLabel="Retry Refund"
      cancelLabel="Not Yet"
      variant="outline"
      size="sm"
      pending={pending}
      onConfirm={() => run(() => retryRefund(refundId), "Refund sent again")}
    >
      The same pending refund is sent to the gateway again. If the gateway already paid it, it is not paid twice.
    </ConfirmButton>
  ) : (
    <ConfirmButton
      label="Send Again"
      title={`Issue a new ${php(amountCentavos)} refund for ${what}?`}
      confirmLabel="Issue New Refund"
      cancelLabel="Not Yet"
      variant="outline"
      size="sm"
      pending={pending}
      // One key per confirmed click: the server treats a reused key as the same refund.
      onConfirm={() => run(() => reissueRefund(refundId, crypto.randomUUID()), "New refund sent")}
    >
      The earlier refund failed. This creates a new refund and sends it to the payment gateway. Check first that the buyer has not
      been paid another way. This cannot be undone.
    </ConfirmButton>
  );
}
