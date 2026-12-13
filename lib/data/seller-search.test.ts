import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));
vi.mock("@/lib/data/supplier", () => ({ mySupplierId: vi.fn() }));
vi.mock("@/lib/data/admin-money", () => ({ orValue: (v: string) => `"${v}"` }));

const { likeTerm } = await import("./seller-search");

describe("likeTerm", () => {
  it("treats % and _ in the search as literal text", () => {
    expect(likeTerm("50%_off")).toBe("%50\\%\\_off%");
    expect(likeTerm("ORD-2026")).toBe("%ORD-2026%");
  });
});
