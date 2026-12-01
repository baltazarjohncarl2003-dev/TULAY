import { beforeEach, describe, expect, it, vi } from "vitest";

const rpc = vi.fn();
const verifyWebhook = vi.fn();

vi.mock("server-only", () => ({}));
vi.mock("@/lib/payments", () => ({ getPaymentProvider: () => ({ name: "fake", verifyWebhook }) }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ rpc }) }));

const { POST } = await import("./route");

const paid = { id: "evt_1", type: "payment.paid", providerRef: "ref-1", amountCentavos: 1000, feeCentavos: null };
const post = () => POST(new Request("http://internal/api/webhooks/payments", { method: "POST", body: JSON.stringify(paid) }));

describe("payments webhook", () => {
  beforeEach(() => {
    rpc.mockReset();
    verifyWebhook.mockReset();
    verifyWebhook.mockReturnValue(paid);
  });

  it("refuses a bad signature before any database work", async () => {
    verifyWebhook.mockReturnValue(null);
    expect((await post()).status).toBe(401);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("answers 200 when the payment is recorded, and when the event is a duplicate", async () => {
    for (const result of ["paid", "duplicate"]) {
      rpc.mockResolvedValue({ data: result, error: null });
      const res = await post();
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ result });
    }
  });

  it("answers 503 for a session the database does not know yet, so the gateway retries", async () => {
    rpc.mockResolvedValue({ data: "unknown", error: null });
    expect((await post()).status).toBe(503);
  });

  it("answers 500 when the database could not record the event", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    rpc.mockResolvedValue({ data: null, error: { message: "down" } });
    expect((await post()).status).toBe(500);
  });
});
