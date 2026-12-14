import type { RfqCard } from "@/lib/chats";

/** Most chat quote requests a list shows. */
export const CHAT_RFQ_CAP = 50;

/** A quote request a buyer sent one supplier in chat, as the read-only lists show it. */
export type ChatRfqRow = {
  conversationId: string;
  messageId: number;
  createdAt: string;
  productName: string;
  productType: string;
  quantity: number;
  unit: RfqCard["unit"];
  otherParty: string;
};

/** A `kind = 'rfq'` direct message with its conversation, as the loader reads it. */
export type ChatRfqMessage = {
  id: number;
  conversation_id: string;
  created_at: string;
  payload: unknown;
  direct_conversations: { buyer_name: string; suppliers: { business_name: string } | null };
};

/**
 * Rows from messages read newest first (up to CHAT_RFQ_CAP + 1, so `capped` can tell there were more). Messages
 * whose payload `parse` rejects (null) are left out. The other party is the supplier for the buyer, the buyer for the seller.
 */
export function toChatRfqRows(
  messages: ChatRfqMessage[],
  side: "buyer" | "supplier",
  parse: (payload: unknown) => RfqCard | null,
): { rows: ChatRfqRow[]; capped: boolean } {
  const rows = messages.slice(0, CHAT_RFQ_CAP).flatMap((m): ChatRfqRow[] => {
    const card = parse(m.payload);
    if (!card) return [];
    const c = m.direct_conversations;
    return [
      {
        conversationId: m.conversation_id,
        messageId: m.id,
        createdAt: m.created_at,
        productName: card.productName,
        productType: card.productType,
        quantity: card.quantity,
        unit: card.unit,
        otherParty: side === "buyer" ? (c.suppliers?.business_name ?? "Supplier") : c.buyer_name,
      },
    ];
  });
  return { rows, capped: messages.length > CHAT_RFQ_CAP };
}
