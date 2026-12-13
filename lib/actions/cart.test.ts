import { beforeEach, describe, expect, it, vi } from "vitest";

// addToCart must only send the columns the grants allow: insert (product_id, variant_id, quantity), update (quantity).
const PRODUCT = "11111111-1111-4111-8111-111111111111";
const VARIANT = "22222222-2222-4222-8222-222222222222";

/** Results of successive line lookups; empty = not in the cart. */
let reads: ({ id: string } | { supplier_id: string } | null)[] = [];
let insertError: { code: string; message: string } | null = null;
const inserts: unknown[] = [];
const updates: { values: unknown; id: unknown }[] = [];
const filters: unknown[][] = [];

function cartTable() {
  const b = {
    select: () => b,
    eq: (...args: unknown[]) => (filters.push(["eq", ...args]), b),
    is: (...args: unknown[]) => (filters.push(["is", ...args]), b),
    maybeSingle: async () => ({ data: reads.shift() ?? null, error: null }),
    insert: async (values: unknown) => {
      inserts.push(values);
      return { error: insertError };
    },
    update: (values: unknown) => ({
      eq: async (_col: string, id: unknown) => {
        updates.push({ values, id });
        return { error: null };
      },
    }),
  };
  return b;
}

const { session } = vi.hoisted(() => ({ session: vi.fn() }));
vi.mock("@/lib/auth", () => ({ getSessionUser: session }));
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ updateTag: vi.fn() }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { getUser: async () => ({ data: { user: { id: "buyer-1" } } }) }, from: () => cartTable() }),
}));

const { addToCart } = await import("./orders");

describe("addToCart", () => {
  beforeEach(() => {
    session.mockResolvedValue({ id: "buyer-1", role: "buyer", status: "active", supplier: null });
    reads = [];
    insertError = null;
    inserts.length = 0;
    updates.length = 0;
    filters.length = 0;
  });

  it("rejects a seller's own product before writing and permits another store's listing", async () => {
    session.mockResolvedValue({ id: "buyer-1", role: "supplier", status: "active", supplier: { id: "store" } });
    reads = [{ supplier_id: "store" }];
    expect((await addToCart({ productId: PRODUCT, quantity: 3 })).ok).toBe(false);
    expect(filters).toContainEqual(["eq", "status", "approved"]);
    expect(filters).toContainEqual(["eq", "id", PRODUCT]);
    expect(inserts).toEqual([]);
    expect(updates).toEqual([]);
    reads = [{ supplier_id: "other" }];
    expect(await addToCart({ productId: PRODUCT, quantity: 3 })).toEqual({ ok: true, existed: false });
    expect(inserts).toHaveLength(1);
  });

  it("rejects inactive or changed identities before writing", async () => {
    for (const viewer of [null, { id: "buyer-2", status: "active" }, { id: "buyer-1", status: "suspended" }]) {
      session.mockResolvedValue(viewer);
      expect((await addToCart({ productId: PRODUCT, quantity: 3 })).ok).toBe(false);
    }
    expect(inserts).toEqual([]);
    expect(updates).toEqual([]);
  });

  it("inserts a new line without user_id (the database sets it)", async () => {
    expect(await addToCart({ productId: PRODUCT, quantity: 3 })).toEqual({ ok: true, existed: false });
    expect(inserts).toEqual([{ product_id: PRODUCT, variant_id: null, quantity: 3 }]);
    expect(filters).toContainEqual(["is", "variant_id", null]);
    expect(updates).toEqual([]);
  });

  it("sets only the quantity of a line already in the cart", async () => {
    reads = [{ id: "line-1" }];
    expect(await addToCart({ productId: PRODUCT, variantId: VARIANT, quantity: 4 })).toEqual({ ok: true, existed: true });
    expect(filters).toContainEqual(["eq", "variant_id", VARIANT]);
    expect(updates).toEqual([{ values: { quantity: 4 }, id: "line-1" }]);
    expect(inserts).toEqual([]);
  });

  it("falls back to a quantity update when a parallel add inserted the line first", async () => {
    insertError = { code: "23505", message: "duplicate key" };
    reads = [null, { id: "line-2" }]; // not there yet; then the line the other request made
    const run = addToCart({ productId: PRODUCT, quantity: 2 });
    expect(await run).toEqual({ ok: true, existed: true });
    expect(updates).toEqual([{ values: { quantity: 2 }, id: "line-2" }]);
  });
});
