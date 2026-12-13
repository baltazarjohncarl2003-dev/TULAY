import Link from "next/link";
import { notFound } from "next/navigation";
import { EmptyState } from "@/components/common";
import { buttonVariants } from "@/components/ui/button";
import { ChatPage } from "@/components/chat-panel";
import { getMyProfile } from "@/lib/data/account";
import { loadChatInbox, loadChatSides, loadChatTarget } from "@/lib/data/chats";
import type { Side } from "@/lib/notifications";

type Search = Record<string, string | string[] | undefined>;

/** What the link opens, and the workspace it belongs to (null: nothing to open, or a chat that is not the viewer's). */
async function loadTarget(sp: Search) {
  const target = await loadChatTarget(sp);
  let side: Side | null = null;
  if (target?.chatId) side = (await loadChatSides([target.chatId]))[target.chatId] ?? null;
  else if (target?.supplierId) side = "buyer"; // messaging a supplier is buying
  return { target, side };
}

/**
 * One workspace's Messages page: only the chats where the viewer is on that side. A link to a chat of the other
 * side is not opened here: the page names the other workspace and links to it.
 */
export async function WorkspaceMessages({ side, searchParams }: { side: Side; searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const [data, opened, profile] = await Promise.all([loadChatInbox(null, side), loadTarget(sp), getMyProfile()]);
  if (!data) notFound();
  if (opened.side && opened.side !== side) {
    // Never switch workspace silently: say where the conversation lives and offer the labelled way there.
    const query = new URLSearchParams(Object.entries(sp).flatMap(([k, v]) => [v ?? []].flat().map((x) => [k, x])));
    const other = opened.side === "buyer" ? "Buyer" : "Seller";
    return (
      <EmptyState title={opened.target?.chatId ? `This conversation is in your ${other} workspace` : `Message this supplier from your ${other} workspace`}>
        <p>
          {opened.target?.chatId
            ? `You took part in it as the ${opened.side === "buyer" ? "buyer" : "seller"}, so it opens there.`
            : "Messaging a supplier is buying, so it happens in your Buyer workspace."}
        </p>
        <Link href={`/${opened.side === "buyer" ? "buyer" : "supplier"}/messages?${query}`} className={buttonVariants()}>
          Open in {other} Workspace
        </Link>
      </EmptyState>
    );
  }
  return <ChatPage initial={data} target={opened.target} side={side} rfqDefaults={{ city: profile.city, province: profile.province }} />;
}
