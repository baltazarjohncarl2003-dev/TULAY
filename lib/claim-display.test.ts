import { describe, expect, it } from "vitest";
import { CLAIM_TYPE_LABEL, claimStatusLabel, netRefundCentavos } from "./claim-display";

describe("claim display", () => {
  it("spells the return type one way", () => {
    expect(CLAIM_TYPE_LABEL.return).toBe("Change-of-mind return");
  });

  it("says who rejected or declined", () => {
    expect(claimStatusLabel("rejected")).toBe("Rejected by supplier");
    expect(claimStatusLabel("declined")).toBe("Declined by BUYSON");
    expect(claimStatusLabel("refund_pending")).toBe("Refund pending");
  });

  it("nets the restocking fee in centavos", () => {
    expect(netRefundCentavos({ refundCentavos: 150_000, restockingFeeCentavos: 15_050 })).toBe(134_950);
    expect(netRefundCentavos({ refundCentavos: 150_000, restockingFeeCentavos: 0 })).toBe(150_000);
  });
});
