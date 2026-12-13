"use client";

import { ConfirmButton } from "@/components/confirm-button";
import { useServerAction } from "@/components/form";
import { respondInvite } from "@/lib/actions/deals";

/**
 * Decline while the invitation is open. There is no separate Accept: sending a quote accepts the invitation
 * (submit_quote), so the page offers "Start a Quote" instead (F-SEL-003).
 */
export function InviteActions({
  rfqId,
  status,
  closed,
  canRespond = true,
}: {
  rfqId: string;
  status: "invited" | "accepted" | "declined";
  closed: boolean;
  /** False for suspended or unverified suppliers: the database refuses the answer. */
  canRespond?: boolean;
}) {
  const { run, pending } = useServerAction();
  if (status !== "invited" || closed || !canRespond) return null;
  return (
    <ConfirmButton
      label="Decline"
      title="Decline This Invitation?"
      confirmLabel="Decline Invitation"
      cancelLabel="Keep Invitation"
      variant="outline"
      pending={pending}
      onConfirm={() => run(() => respondInvite(rfqId, false), "Invitation declined")}
    >
      <p>You will not be able to quote on this request or message the buyer about it. This cannot be undone.</p>
    </ConfirmButton>
  );
}
