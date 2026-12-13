import { beforeEach, describe, expect, it, vi } from "vitest";

// F-BUY-004: the cancellation commits before the refund is sent, so an unsettled refund must not read as a failure.
const rpc = vi.fn();
const settleRefundGroup = vi.fn();

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ updateTag: vi.fn() }));
vi.mock("@/app/api/webhooks/payments/route", () => ({ POST: vi.fn() }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ rpc }) }));
vi.mock("@/lib/refunds", () => ({ settleRefundGroup, settleRefund: vi.fn(), retryPendingRefund: vi.fn() }));

const { cancelOrder } = await import("./orders");
const ORDER = "11111111-1111-4111-8111-111111111111";

describe("cancelOrder", () => {
  beforeEach(() => {
    rpc.mockReset();
    settleRefundGroup.mockReset();
  });

  it("reports success when nothing was paid", async () => {
    rpc.mockResolvedValue({ data: null, error: null });
    expect(await cancelOrder(ORDER)).toEqual({ ok: true });
    expect(settleRefundGroup).not.toHaveBeenCalled();
  });

  it("reports success when the refund settles", async () => {
    rpc.mockResolvedValue({ data: "refund-1", error: null });
    settleRefundGroup.mockResolvedValue({ ok: true });
    expect(await cancelOrder(ORDER)).toEqual({ ok: true });
  });

  it("says the order is cancelled, with a notice, when the refund is not confirmed yet", async () => {
    rpc.mockResolvedValue({ data: "refund-1", error: null });
    settleRefundGroup.mockResolvedValue({ ok: false, error: "The refund is not confirmed yet. BUYSON finance can retry it from Payments." });
    const res = await cancelOrder(ORDER);
    expect(res.ok).toBe(true);
    expect(res.ok && res.notice).toMatch(/^Your order is cancelled\./);
    expect(JSON.stringify(res)).not.toContain("finance"); // no staff wording for the buyer
  });

  it("still reports a refused cancellation as an error", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "P0001", message: "This order can no longer be cancelled." } });
    expect((await cancelOrder(ORDER)).ok).toBe(false);
  });
});
