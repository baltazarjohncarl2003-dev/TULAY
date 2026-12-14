import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { listChatQuoteRequests } from "@/lib/data/chats";
import { date, qty, unitWord } from "@/lib/format";

const COPY = {
  buyer: { text: "Requests you sent to one supplier in chat. Replies and offers happen in the chat.", href: "/buyer/messages" },
  supplier: { text: "Requests buyers sent you in chat. Reply and send offers in the chat.", href: "/supplier/messages" },
} as const;

/** Read-only list of quote requests sent through chat ("Ask for a Quote"), each linking to its conversation. */
export async function ChatRfqList({ side }: { side: "buyer" | "supplier" }) {
  const { rows, capped } = await listChatQuoteRequests(side);
  const copy = COPY[side];
  return (
    <section aria-labelledby="chat-quote-requests" className="mt-8 flex flex-col gap-3">
      <div>
        <h2 id="chat-quote-requests" className="text-lg font-semibold">
          Quote Requests in Chat
        </h2>
        <p className="text-sm text-muted-foreground">{copy.text}</p>
      </div>
      {rows.length ? (
        <ul className="divide-y rounded-lg border">
          {rows.map((r) => (
            <li key={r.messageId} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              <div className="min-w-0 text-sm">
                <p className="font-medium">
                  {r.productName}
                  {r.productType && <span className="text-muted-foreground"> · {r.productType}</span>}
                </p>
                <p className="text-muted-foreground">
                  {qty(r.quantity)} {unitWord(r.quantity, r.unit)} · {r.otherParty} · {date(r.createdAt)}
                </p>
              </div>
              <Link href={`${copy.href}?c=${r.conversationId}`} className={buttonVariants({ variant: "outline", size: "sm" })}>
                Open Chat<span className="sr-only">: {r.productName}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-lg border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
          No quote requests in chat yet.
        </p>
      )}
      {capped && <p className="text-xs text-muted-foreground">Showing the latest 50.</p>}
    </section>
  );
}
