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
