import { requireRole, requireVerifiedSeller } from "@/lib/auth";
import { appendInbox, inboxCursor } from "@/lib/chats";
import { notFound, redirect } from "next/navigation";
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
 * side is sent to the other workspace instead of being opened here.
 */
export async function WorkspaceMessages({ side, searchParams }: { side: Side; searchParams: Promise<Search> }) {
  const user = await requireRole(side);
  if (side === "supplier") await requireVerifiedSeller();
  const sp = await searchParams;
  const [data, opened, profile] = await Promise.all([loadChatInbox(null, side), loadTarget(sp), side === "buyer" ? getMyProfile() : null]);
  if (!data) notFound();
  if (opened.side && opened.side !== side) {
    const query = new URLSearchParams(Object.entries(sp).flatMap(([k, v]) => [v ?? []].flat().map((x) => [k, x])));
    redirect(`/${opened.side}/messages?${query}`);
  }
  let inbox = data;
  const target = opened.target;
  if (target?.chatId && !opened.side) notFound();
  // An older conversation linked by notification may be outside the first page.
  while (target?.chatId && !inbox.chats.some(c => c.id === target.chatId) && inbox.hasMore) {
    const last = inbox.chats.at(-1);
    if (!last) break;
    const older = await loadChatInbox(inboxCursor(last), side);
    if (!older?.chats.length) break;
    inbox = appendInbox(inbox, older);
  }
  if (target?.chatId && !inbox.chats.some(c => c.id === target.chatId)) notFound();
  return (
    <>
      <h1 className="mb-3 text-card-title">
        {side === "buyer" ? `Buying as ${user.businessName || user.fullName}` : `Selling as ${user.supplier?.businessName}`}
      </h1>
      <ChatPage key={side + user.id + (target?.chatId ?? target?.supplierId ?? "")} initial={inbox} target={target} side={side}
        rfqDefaults={profile ? { city: profile.city, province: profile.province } : undefined} />
    </>
  );
}
