import { describe, expect, it } from "vitest";
import type { RfqCard } from "@/lib/chats";
import { CHAT_RFQ_CAP, toChatRfqRows, type ChatRfqMessage } from "@/lib/chat-rfq-rows";

const card: RfqCard = {
  productId: null,
  productName: "Custom shirt",
  productType: "DTF",
  quantity: 40,
  unit: "pcs",
  targetPriceCentavos: null,
  specs: "",
  city: "Quezon City",
  province: "Metro Manila",
  requiredBy: null,
  notes: "",
};
const parse = (p: unknown) => (p === "bad" ? null : card);

const msg = (id: number, payload: unknown = "ok"): ChatRfqMessage => ({
  id,
  conversation_id: `c${id}`,
  created_at: "2026-12-13T07:00:00Z",
  payload,
  direct_conversations: { buyer_name: "Ana Buyer", suppliers: { business_name: "Print Co" } },
});

describe("toChatRfqRows", () => {
  it("skips messages whose payload does not parse", () => {
    const { rows } = toChatRfqRows([msg(1), msg(2, "bad"), msg(3)], "buyer", parse);
    expect(rows.map((r) => r.messageId)).toEqual([1, 3]);
    expect(rows[0]).toMatchObject({ conversationId: "c1", productName: "Custom shirt", productType: "DTF", quantity: 40, unit: "pcs" });
  });

  it("names the supplier for the buyer and the buyer for the seller", () => {
    expect(toChatRfqRows([msg(1)], "buyer", parse).rows[0].otherParty).toBe("Print Co");
    expect(toChatRfqRows([msg(1)], "supplier", parse).rows[0].otherParty).toBe("Ana Buyer");
  });

  it("caps at 50 and reports when there were more", () => {
    const many = Array.from({ length: CHAT_RFQ_CAP + 1 }, (_, i) => msg(i));
    const capped = toChatRfqRows(many, "buyer", parse);
    expect(capped.rows).toHaveLength(50);
    expect(capped.capped).toBe(true);
    expect(toChatRfqRows(many.slice(0, 50), "buyer", parse).capped).toBe(false);
  });
});
