import { describe, expect, it } from "vitest";
import { sellerGate } from "./seller-status";

describe("sellerGate", () => {
  it("says nothing to a verified seller", () => expect(sellerGate("verified")).toBeNull());
  it("never tells a suspended seller to get approved (F-SEL-008)", () => {
    const g = sellerGate("suspended");
    expect(g?.text).not.toMatch(/approv|verif/i);
    expect(g?.action.label).toBe("Contact Support");
  });
  it("gives every other state one next step", () => {
    for (const s of ["none", "pending", "under_review", "rejected", "restricted"] as const) expect(sellerGate(s)?.action.href).toMatch(/^\//);
  });
});
