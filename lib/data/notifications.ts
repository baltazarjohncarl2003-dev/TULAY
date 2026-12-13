import "server-only";
import { getSessionUser } from "@/lib/auth";
import { loadChatSides } from "@/lib/data/chats";
import { chatIdOfLink, workspaceNotice, type Side } from "@/lib/notifications";
import { createClient } from "@/lib/supabase/server";

export type Notification = { id: number; title: string; body: string; link: string; readAt: string | null; createdAt: string };

const BATCH = 100;

/** Apply the workspace limit after participant resolution, using keyset pagination
 * so a busy second workspace cannot push updates out of this one. */
async function notices(side: Side | null, limit: number, unreadOnly: boolean, displayed?: number[]) {
  const user = await getSessionUser();
  if (!user || user.status !== "active" || (side === null) !== (user.role === "admin")) return [];
  if (user.role === "admin" && user.aal !== "aal2") return [];
  const client = await createClient();
  const rows: Notification[] = [];
  let before: number | undefined;
  while (rows.length < limit) {
    let query = client.from("notifications").select("id,title,body,link,read_at,created_at")
      .eq("user_id", user.id).order("id", { ascending: false }).limit(BATCH);
    if (displayed) query = query.in("id", displayed);
    if (before !== undefined) query = query.lt("id", before);
    if (unreadOnly) query = query.is("read_at", null);
    const result = await query;
    if (result.error) throw new Error(result.error.message);
    const page = result.data;
    const ids = page.flatMap(row => chatIdOfLink(row.link) ?? []);
    const sides = side && ids.length ? await loadChatSides(ids) : {};
    for (const row of page) {
      const link = side ? workspaceNotice(row.link, side, sides) : row.link;
      if (link === null) continue;
      rows.push({ id: row.id, title: row.title, body: row.body, link, readAt: row.read_at, createdAt: row.created_at });
      if (rows.length === limit) break;
    }
    if (rows.length >= limit || page.length < BATCH || displayed) break;
    // An unresolved header badge is preferable to a false zero or scanning the entire other inbox.
    if (unreadOnly && before !== undefined) throw new Error("Unread badge unavailable");
    before = page[page.length - 1].id;
  }
  return rows;
}

export function listMyNotifications(side: Side | null, limit = 50): Promise<Notification[]> {
  return notices(side, limit, false);
}

export async function hasUnreadNotifications(side: Side | null): Promise<boolean> {
  return (await notices(side, 1, true)).length > 0;
}

export async function unreadNotificationIds(side: Side | null, displayed: number[]): Promise<number[]> {
  return (await notices(side, displayed.length, true, displayed)).map(row => row.id);
}
