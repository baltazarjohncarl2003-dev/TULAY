import { describe, expect, it } from "vitest";
import { returnPath } from "./sign-in-links";

describe("returnPath", () => {
  it("keeps the page and its query", () => expect(returnPath("/products/abc", "v=2")).toBe("/products/abc?v=2"));
  it("skips home and the sign-in pages", () => {
    for (const p of ["/", "/login", "/register", "/mfa"]) expect(returnPath(p, "")).toBeNull();
  });
});
