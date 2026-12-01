import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

// Signed-out visitors to the workspaces are sent to sign in before any page renders (audit 2026-12-01, finding 7).
let claims: Record<string, unknown> | null = null;
vi.mock("@supabase/ssr", () => ({
  createServerClient: () => ({ auth: { getClaims: async () => ({ data: claims ? { claims } : null, error: null }) } }),
}));

const { proxy } = await import("./proxy");
const get = (path: string) => proxy(new NextRequest(`http://localhost:3000${path}`));

describe("proxy", () => {
  beforeEach(() => {
    claims = null;
  });

  it("sends signed-out visitors of /buyer, /supplier and /admin to sign in, keeping where they were going", async () => {
    for (const path of ["/buyer/orders", "/buyer", "/supplier/products?page=2", "/admin"]) {
      const res = await get(path);
      expect(res.status).toBe(307);
      const to = new URL(res.headers.get("location")!);
      expect(to.host + to.pathname).toBe("localhost:3000/login");
      expect(to.searchParams.get("next")).toBe(path);
    }
  });

  it("lets public pages and lookalike paths through", async () => {
    for (const path of ["/", "/products/x", "/buyers-guide", "/login"]) {
      expect((await get(path)).headers.get("location")).toBeNull();
    }
  });

  it("lets signed-in visitors through (the workspace layout checks the role)", async () => {
    claims = { sub: "u1" };
    expect((await get("/buyer/orders")).headers.get("location")).toBeNull();
  });
});
