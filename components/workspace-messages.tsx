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
  const sp = await searchParams;
  const [data, opened, profile] = await Promise.all([loadChatInbox(null, side), loadTarget(sp), getMyProfile()]);
  if (!data) notFound();
  if (opened.side && opened.side !== side) {
    const query = new URLSearchParams(Object.entries(sp).flatMap(([k, v]) => [v ?? []].flat().map((x) => [k, x])));
    redirect(`/${opened.side}/messages?${query}`);
  }
  return <ChatPage initial={data} target={opened.target} side={side} rfqDefaults={{ city: profile.city, province: profile.province }} />;
}
