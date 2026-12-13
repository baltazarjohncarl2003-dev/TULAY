import { describe, expect, it } from "vitest";
import { ROLE_NAV } from "@/components/nav";
import { currentSection, sectionLinks, sessionKey, switchTarget } from "./workspaces";
import type { SessionUser } from "./auth";
import { safeNextPath } from "./next-path";
import { listingOutOfStock } from "./supplier-stats";
import { paymentSummary, splitBalanceDue } from "./order-display";

describe("workspace navigation", () => {
  it("keeps the full navigation tree inside each commerce context", () => {
    for (const side of ["buyer", "supplier"] as const) {
      for (const item of ROLE_NAV[side]) {
        expect(currentSection(side, item.href)).toBe(item.href);
        for (const [url] of sectionLinks(item.href)) {
          expect(url).not.toMatch(side === "buyer" ? /^\/supplier(?:\/|$)/ : /^\/buyer(?:\/|$)/);
        }
      }
    }
  });
  it("highlights the parent of nested operational workflows", () => {
    expect(currentSection("buyer", "/marketplace")).toBe("/buyer");
    expect(currentSection("buyer", "/buyer/claims/123")).toBe("/buyer/orders");
    expect(currentSection("supplier", "/supplier/claims/123")).toBe("/supplier/orders");
    expect(currentSection("supplier", "/supplier/rfqs/123/quote")).toBe("/supplier/quotes");
    expect(currentSection("supplier", "/supplier/help/contact")).toBe("/supplier/profile");
  });
  it("directs new sellers to onboarding and existing sellers to a server-checked overview", () => {
    expect(switchTarget("buyer", false)).toEqual({ href: "/supplier/profile", label: "Start selling" });
    expect(switchTarget("buyer", true).href).toBe("/supplier");
    expect(switchTarget("supplier", true).href).toBe("/buyer");
  });
  it("rejects auth callbacks and retains deep links", () => {
    for (const path of ["/auth/confirm", "/register", "/reset-password", "/login/"]) expect(safeNextPath(path)).toBeNull();
    expect(safeNextPath("/supplier/orders?view=action")).toBe("/supplier/orders?view=action");
  });
  it("detects account changes, revocation and store changes separately from the chosen tab", () => {
    const user: SessionUser = { id: "one", role: "buyer", status: "active", email: "", fullName: "", businessName: "",
      avatarPath: null, subRoles: [], aal: "aal1", supplier: { id: "shop", status: "verified", businessName: "" } };
    const key = sessionKey(user);
    expect(key).not.toBeNull();
    expect(sessionKey({ ...user, id: "two" })).not.toBe(key);
    expect(sessionKey({ ...user, supplier: { id: "other", status: "verified", businessName: "" } })).not.toBe(key);
    expect(sessionKey({ ...user, supplier: { id: "shop", status: "restricted", businessName: "" } })).not.toBe(key);
    expect(sessionKey({ ...user, status: "suspended" })).toBeNull();
    expect(sessionKey(null)).toBeNull();
  });
});

describe("commercial states", () => {
  const split = { status: "in_production", paymentOption: "split", payment: null, totalCentavos: 500001, paidOnlineCentavos: 150000 } as const;
  it("keeps a balance visible while production is underway", () => {
    expect(splitBalanceDue(split)).toBe(true);
    expect(paymentSummary(split)).toBe("₱3,500.01 balance outstanding");
  });
  it("does not ask for balances on unpaid, fully paid, COD or cancelled orders", () => {
    expect(paymentSummary({ ...split, status: "pending_payment" })).toBe("Awaiting downpayment");
    expect(splitBalanceDue({ ...split, status: "pending_payment" })).toBe(false);
    expect(splitBalanceDue({ ...split, paymentOption: "cod" })).toBe(false);
    expect(splitBalanceDue({ ...split, status: "cancelled" })).toBe(false);
    const full = { ...split, paidOnlineCentavos: split.totalCentavos };
    expect(splitBalanceDue(full)).toBe(false);
    expect(paymentSummary(full)).toBe("Paid in full");
  });
  it("uses active options over parent stock and treats untracked stock as unknown", () => {
    const variant = (stock: number | null) => ({ stock, id: "v", name: "M", priceDeltaCentavos: 0 });
    expect(listingOutOfStock({ stock: 0, variants: [variant(5)] })).toBe(false);
    expect(listingOutOfStock({ stock: 5, variants: [variant(0), variant(0)] })).toBe(true);
    expect(listingOutOfStock({ stock: 0, variants: [variant(null)] })).toBe(false);
    expect(listingOutOfStock({ stock: 0 })).toBe(true);
  });
});
