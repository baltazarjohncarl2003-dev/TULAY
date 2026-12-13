import { sentence } from "@/lib/format";
import type { Claim, ClaimStatus, ClaimType } from "@/lib/types";

/** One wording for problem report types on every buyer page (docs/ui-audit/terminology.md). */
export const CLAIM_TYPE_LABEL: Record<ClaimType, string> = {
  damage: "Damaged, wrong or missing",
  return: "Change-of-mind return",
  defect: "Print defect",
};

/** Pill text: a supplier rejection can still be escalated, a BUYSON decline is final, so both say who decided. */
export function claimStatusLabel(status: ClaimStatus): string {
  if (status === "rejected") return "Rejected by supplier";
  if (status === "declined") return "Declined by BUYSON";
  return sentence(status);
}

/** What the buyer gets back: the agreed refund less the restocking fee. Integer centavos. */
export function netRefundCentavos(c: Pick<Claim, "refundCentavos" | "restockingFeeCentavos">): number {
  return Math.max(0, c.refundCentavos - c.restockingFeeCentavos); // as settle_claim: greatest(refund - fee, 0)
}
