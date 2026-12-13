import { beforeEach, describe, expect, it, vi } from "vitest";
import { ownsListing } from "./seller-access";
import { deleteProduct } from "./actions/catalog";
import { hasUnreadNotifications, unreadNotificationIds } from "./data/notifications";

const { session, rpc, from, invalidate } = vi.hoisted(() => ({
  session: vi.fn(), rpc: vi.fn(), from: vi.fn(), invalidate: vi.fn(),
}));
vi.mock("@/lib/auth", () => ({ getSessionUser: session }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ from, rpc }) }));
vi.mock("@/lib/data/catalog", () => ({ CATALOG_TAG: "catalog" }));
vi.mock("@/lib/data/chats", () => ({ loadChatSides: async () => ({}) }));
vi.mock("next/cache", () => ({ updateTag: invalidate }));

const store = "shop";
const listing = "c2000000-0000-4000-8000-000000000001";
const owner = { id: "owner", status: "active", role: "buyer", supplier: { id: store, status: "verified" } };

beforeEach(() => {
  vi.clearAllMocks();
  session.mockResolvedValue(owner);
  rpc.mockResolvedValue({ error: null });
});

describe("listing mutation boundary", () => {
  function inventory() {
    const query = {
      select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(), neq: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue({ data: { id: listing } }),
    };
    from.mockReturnValue(query);
    return query;
  }
  it("rejects non-owners, unverified stores and missing sessions before the archive RPC", async () => {
    const q = inventory();
    for (const user of [null, { ...owner, supplier: null }, { ...owner, supplier: { id: store, status: "pending" } }]) {
      session.mockResolvedValue(user);
      expect((await deleteProduct(listing)).ok).toBe(false);
    }
    expect(from).not.toHaveBeenCalled();
    session.mockResolvedValue({ ...owner, supplier: { id: "other", status: "verified" } });
    q.maybeSingle.mockResolvedValueOnce({ data: null });
    expect((await deleteProduct(listing)).ok).toBe(false);
    expect(q.eq).toHaveBeenCalledWith("supplier_id", "other");
    expect(rpc).not.toHaveBeenCalled();
  });
  it("binds the store, listing, media path and current status before archiving", async () => {
    const q = inventory();
    expect(await ownsListing(listing, "other/" + listing + "/image.jpg")).toBe(false);
    expect(await ownsListing(listing, store + "/other/image.jpg")).toBe(false);
    expect(await ownsListing(listing, store + "/" + listing + "/image.jpg")).toBe(true);
    expect((await deleteProduct(listing)).ok).toBe(true);
    expect(q.eq).toHaveBeenCalledWith("id", listing);
    expect(q.eq).toHaveBeenCalledWith("supplier_id", store);
    expect(q.neq).toHaveBeenCalledWith("status", "archived");
    expect(rpc).toHaveBeenCalledExactlyOnceWith("archive_product", { p_product_id: listing });
    expect(invalidate).toHaveBeenCalledWith("catalog");
  });
});

describe("notification controls", () => {
  const row = (id: number, side = "supplier") => ({ id, link: "/" + side + "/orders" });
  const page = (data: ReturnType<typeof row>[]) => ({
    data, select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(), is: vi.fn().mockReturnThis(),
    order: vi.fn().mockReturnThis(), limit: vi.fn().mockReturnThis(), in: vi.fn().mockReturnThis(), lt: vi.fn().mockReturnThis(),
  });
  it("keeps a match on a full second page of the bounded header scan", async () => {
    const first = page(Array.from({ length: 100 }, (_, i) => row(200 - i)));
    const second = page(Array.from({ length: 100 }, (_, i) => row(100 - i, i === 99 ? "buyer" : "supplier")));
    from.mockReturnValueOnce(first).mockReturnValueOnce(second);
    expect(await hasUnreadNotifications("buyer")).toBe(true);
    expect(second.lt).toHaveBeenCalledWith("id", 101);
    expect(from).toHaveBeenCalledTimes(2);
  });
  it("selects only displayed, unread IDs and excludes the opposite side", async () => {
    const result = page([row(3, "buyer"), row(4)]);
    from.mockReturnValueOnce(result);
    expect(await unreadNotificationIds("buyer", [3, 4])).toEqual([3]);
    expect(result.eq).toHaveBeenCalledWith("user_id", owner.id);
    expect(result.in).toHaveBeenCalledWith("id", [3, 4]);
    expect(result.is).toHaveBeenCalledWith("read_at", null);
  });
});
