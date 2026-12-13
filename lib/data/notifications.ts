import "server-only";
import { loadChatSides } from "@/lib/data/chats";
import { chatIdOfLink, notificationSide, type Side } from "@/lib/notifications";
import { createClient } from "@/lib/supabase/server";

// RLS limits notifications to the caller's own rows.

export type Notification = { id: number; title: string; body: string; link: string; readAt: string | null; createdAt: string };

const OTHER: Record<Side, Side> = { buyer: "supplier", supplier: "buyer" };

/** Keeps the rows of one workspace (and those that belong to both). Chat sides are read only when a chat link is present. */
async function forSide<T extends { link: string }>(rows: T[], side: Side | null): Promise<T[]> {
  if (!side) return rows;
  const chatIds = rows.flatMap((r) => chatIdOfLink(r.link) ?? []);
  const sides = chatIds.length ? await loadChatSides(chatIds) : {};
  return rows.filter((r) => notificationSide(r.link, sides) !== OTHER[side]);
}

/** The newest notifications of one workspace; `side` null (admins) keeps everything. */
export async function listMyNotifications(side: Side | null, limit = 50): Promise<Notification[]> {
  const supabase = await createClient();
  let q = supabase.from("notifications").select("id, title, body, link, read_at, created_at");
  // The other workspace's pages are left out in the query, so they do not use up the limit.
  // shortcut: chat links of the other side are dropped after the limit, so a list can come up short; store the side on the row when that shows.
  if (side) q = q.not("link", "like", `/${OTHER[side]}/%`);
  const { data, error } = await q.order("created_at", { ascending: false }).limit(limit);
  if (error) throw new Error(error.message);
  const rows = await forSide(data, side);
  return rows.map((n) => ({ id: n.id, title: n.title, body: n.body, link: n.link, readAt: n.read_at, createdAt: n.created_at }));
}

export async function countUnreadNotifications(side: Side | null): Promise<number> {
  const supabase = await createClient();
  if (!side) {
    const { count, error } = await supabase.from("notifications").select("id", { count: "exact", head: true }).is("read_at", null);
    if (error) throw new Error(error.message);
    return count ?? 0;
  }
  return (await unreadNotificationIds(side)).length;
}

/** Ids of one workspace's unread notifications (to count them, or to mark only them read). */
export async function unreadNotificationIds(side: Side): Promise<number[]> {
  const supabase = await createClient();
  // shortcut: filters in JS because the side comes from the link (up to the API's 1,000-row cap); do it in SQL once the side is a column.
  const { data, error } = await supabase.from("notifications").select("id, link").is("read_at", null);
  if (error) throw new Error(error.message);
  return (await forSide(data, side)).map((n) => n.id);
}
