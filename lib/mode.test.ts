import { describe, expect, it } from "vitest";
import { activeNav, BUYER_NAV, publicNav, SELLER_NAV } from "@/components/nav";
import { hubFor, isPrefetch, modeForPath, parseMode } from "./mode";

const labels = (...args: Parameters<typeof publicNav>) => publicNav(...args).map((n) => n.label);

describe("modeForPath", () => {
  it("maps workspace paths to a mode", () => {
    expect(modeForPath("/buyer")).toBe("buying");
    expect(modeForPath("/buyer/cart")).toBe("buying");
    expect(modeForPath("/supplier/products")).toBe("selling");
    expect(modeForPath("/buyers")).toBeNull();
    expect(modeForPath("/")).toBeNull();
  });
  it("rejects unknown cookie values", () => expect(parseMode("admin")).toBeNull());
  it("names the workspace of a mode", () => expect([hubFor("buying"), hubFor("selling")]).toEqual(["buyer", "supplier"]));
  it("spots prefetches, not real visits", () => {
    expect(isPrefetch(new Headers({ "next-router-prefetch": "1" }))).toBe(true);
    expect(isPrefetch(new Headers({ "next-router-segment-prefetch": "/_tree" }))).toBe(true);
    expect(isPrefetch(new Headers({ "sec-purpose": "prefetch;prerender" }))).toBe(true);
    expect(isPrefetch(new Headers({ accept: "text/html" }))).toBe(false);
  });
});

describe("publicNav", () => {
  it("guests see both request links", () => {
    expect(labels("guest", true)).toEqual([
      "Home", "AI Mode", "Products", "Services", "Suppliers", "Request Quotations", "Buyer Requests", "How It Works",
    ]);
  });
  it("signed-in buyers get the buyer ribbon: no seller board", () => {
    expect(labels("buyer", true)).toEqual([
      "AI Mode", "Products", "Services", "Suppliers", "Request Quotations", "My Quote Requests", "My Purchases",
    ]);
  });
  it("admins get neither request link", () => {
    expect(labels("admin", true)).not.toContain("Request Quotations");
    expect(labels("admin", true)).not.toContain("Buyer Requests");
  });
  it("hides Services when none are live", () => expect(labels("guest", false)).not.toContain("Services"));
});

describe("activeNav", () => {
  it("picks the longest match and its group", () => {
    expect(activeNav(BUYER_NAV, "/buyer/rfqs/new")?.item.label).toBe("Request Quotations");
    expect(activeNav(BUYER_NAV, "/buyer/rfqs/abc")?.group.label).toBe("Quotes");
    expect(activeNav(BUYER_NAV, "/buyer/claims/x")?.group.label).toBe("Purchases");
    expect(activeNav(BUYER_NAV, "/marketplace")?.group.label).toBe("Browse");
    expect(activeNav(BUYER_NAV, "/")).toBeUndefined();
  });
  it("files a seller's quote request pages under Quotes", () => {
    expect(activeNav(SELLER_NAV, "/supplier/rfqs/abc/quote")?.item.label).toBe("Invitations");
    expect(activeNav(SELLER_NAV, "/supplier")?.item.label).toBe("Overview");
  });
  it("never puts a link to the other workspace in a workspace menu", () => {
    const seller = /^\/supplier(\/|$)/;
    for (const g of BUYER_NAV) for (const i of g.items) expect(i.href).not.toMatch(seller);
    for (const g of SELLER_NAV) for (const i of g.items) expect(i.href).toMatch(seller);
  });
});
