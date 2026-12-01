import { describe, expect, it } from "vitest";
import { safeNextPath } from "./next-path";

describe("safeNextPath", () => {
  it("keeps same-site paths with their query", () => {
    expect(safeNextPath("/buyer/rfqs/new?product=p1")).toBe("/buyer/rfqs/new?product=p1");
  });
  it("rejects other sites and tricks", () => {
    for (const bad of ["https://evil.com", "//evil.com", "/\\evil.com", "/\t/evil.com", "javascript:alert(1)", "buyer", "", null, 42]) {
      expect(safeNextPath(bad)).toBeNull();
    }
  });
  it("rejects paths that become protocol-relative once dot segments are removed (audit 2026-12-01)", () => {
    for (const bad of ["/.//evil.example", "/..//evil.example", "/x/..//evil.example", "/%2e//evil.example"]) {
      expect(safeNextPath(bad)).toBeNull();
    }
    expect(safeNextPath("/buyer/orders?x=1")).toBe("/buyer/orders?x=1");
  });
  it("rejects auth pages to avoid loops", () => {
    expect(safeNextPath("/login?next=/x")).toBeNull();
    expect(safeNextPath("/mfa")).toBeNull();
  });
});
