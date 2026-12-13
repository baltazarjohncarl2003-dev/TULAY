/** A workspace: buying or selling. In a chat, the viewer's side of it. */
export type Side = "buyer" | "supplier";

/** The chat a link opens (`/messages?c=<id>`, also under a workspace), or null. */
export function chatIdOfLink(link: string): string | null {
  if (!/^\/((buyer|supplier)\/)?messages\?/.test(link)) return null;
  return new URLSearchParams(link.split("#")[0].split("?")[1]).get("c") || null;
}

/**
 * Which workspace a notification belongs to, from the page it links to. Chat links follow the viewer's side in
 * that chat (`chatSides`, by chat id); links outside both workspaces show in both.
 */
export function notificationSide(link: string, chatSides: Record<string, Side>): Side | "both" {
  const chatId = chatIdOfLink(link);
  if (chatId && chatSides[chatId]) return chatSides[chatId];
  const path = link.split(/[?#]/)[0];
  for (const side of ["buyer", "supplier"] as const) {
    if (path === `/${side}` || path.startsWith(`/${side}/`)) return side;
  }
  return "both";
}

/** Only links whose participant is known can appear in a commerce feed.
 * Legacy neutral system notices may be read but can't navigate to another context. */
export function workspaceNotice(link: string, side: Side, chatSides: Record<string, Side>): string | null {
  if (!link) return "";
  const chat = chatIdOfLink(link);
  if (chat) return chatSides[chat] === side ? `/${side}/messages?c=${encodeURIComponent(chat)}` : null;
  if (link.includes("\\") || !link.startsWith("/") || link.startsWith("//")) return null;
  const url = new URL(link, "https://buyson.invalid");
  if (url.pathname !== "/" + side && !url.pathname.startsWith("/" + side + "/")) return null;
  return url.pathname + url.search + url.hash;
}
