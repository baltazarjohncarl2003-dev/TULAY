import { beforeEach, describe, expect, it, vi } from "vitest";
import { sendDirectMessage } from "./chats";
import { sendRfqMessage } from "./deals";
import { loadChatSides } from "@/lib/data/chats";

const { session, rpc, from } = vi.hoisted(() => ({
  session: vi.fn(), rpc: vi.fn(), from: vi.fn(),
}));
vi.mock("@/lib/auth", () => ({ getSessionUser: session }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ from, rpc }) }));
vi.mock("@/lib/data/catalog", () => ({ CATALOG_TAG: "catalog" }));
vi.mock("@/lib/data/orders", () => ({}));
vi.mock("@/lib/data/settings", () => ({}));
vi.mock("next/cache", () => ({ updateTag: vi.fn() }));

const id = "c2000000-0000-4000-8000-000000000001";
const store = "c2000000-0000-4000-8000-000000000002";
const thread = id + ":" + store;
const active = { id: "owner", role: "buyer", status: "active", supplier: { id: store, status: "verified" } };
const message = { body: "Checking the delivery date" };
const direct = { conversationId: id, supplierId: null, side: "supplier" } as const;

// The data fixture deliberately returns both parties, leaving the real application guard to decide.
beforeEach(() => {
  vi.clearAllMocks();
  session.mockResolvedValue(active);
  rpc.mockResolvedValue({ data: id, error: null });
  from.mockImplementation((table: string) => {
    const rows = table === "direct_conversations"
      ? [{ id, supplier_id: store, buyer_id: "purchaser" }]
      : [{ rfq_id: id, supplier_id: store, rfqs: { buyer_id: "purchaser" } }];
    return { select: () => ({ in: () => ({ data: rows, neq: () => ({ data: rows }) }) }) };
  });
});

describe("participant checks before message RPCs", () => {
  it.each(["pending", "restricted", "rejected", "suspended"])("rejects %s seller sends", async status => {
    session.mockResolvedValue({ ...active, supplier: { id: store, status } });
    expect((await sendDirectMessage(direct, message, id)).ok).toBe(false);
    expect((await sendRfqMessage(id, store, message, id, "supplier")).ok).toBe(false);
    expect(rpc).not.toHaveBeenCalled();
  });
  it("denies an unrelated store, expired session, inactive account, admin and buyer without ownership", async () => {
    for (const user of [{ ...active, supplier: { id: "different", status: "verified" } }, null,
      { ...active, status: "suspended" }, { ...active, role: "admin" }, { ...active, supplier: null }]) {
      session.mockResolvedValue(user);
      expect(await loadChatSides([id, thread])).toEqual({});
      expect((await sendDirectMessage(direct, message, id)).ok).toBe(false);
    }
    expect(rpc).not.toHaveBeenCalled();
  });
  it("allows the verified owner only on the selling side", async () => {
    expect(await loadChatSides([id, thread])).toEqual({ [id]: "supplier", [thread]: "supplier" });
    expect((await sendDirectMessage({ ...direct, side: "buyer" }, message, id)).ok).toBe(false);
    expect((await sendRfqMessage(id, store, message, id, "buyer")).ok).toBe(false);
    expect(rpc).not.toHaveBeenCalled();
    expect((await sendDirectMessage(direct, message, id)).ok).toBe(true);
    expect((await sendRfqMessage(id, store, message, id, "supplier")).ok).toBe(true);
    expect(rpc).toHaveBeenCalledTimes(2);
  });
  it("preserves buying access when the buyer's unrelated store is restricted", async () => {
    session.mockResolvedValue({ ...active, id: "purchaser", supplier: { id: "different", status: "restricted" } });
    expect(await loadChatSides([id, thread])).toEqual({ [id]: "buyer", [thread]: "buyer" });
    expect((await sendDirectMessage({ ...direct, side: "buyer" }, message, id)).ok).toBe(true);
  });
});
