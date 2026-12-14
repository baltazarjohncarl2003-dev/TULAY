import type { Database } from "@/lib/supabase/database.types";

// Seller "Listing History": product statuses in seller words, the tab order and the grouping.

export type ListingStatus = Database["public"]["Enums"]["product_status"];

/** Status pill text (sentence case). */
export const LISTING_STATUS_LABEL: Record<ListingStatus, string> = {
  approved: "Live",
  pending: "In review",
  rejected: "Not approved",
  draft: "Draft",
  archived: "Archived",
};

/** Tabs in display order, with Title Case names. */
export const LISTING_TABS: readonly { status: ListingStatus; label: string }[] = [
  { status: "approved", label: "Live" },
  { status: "pending", label: "In Review" },
  { status: "rejected", label: "Not Approved" },
  { status: "draft", label: "Drafts" },
  { status: "archived", label: "Archived" },
];

/** One tab per status in LISTING_TABS order, each with its rows (input order kept) and count; unknown statuses are dropped. */
export function groupByStatus<T extends { status: string }>(rows: T[]) {
  return LISTING_TABS.map((t) => {
    const items = rows.filter((r) => r.status === t.status);
    return { ...t, count: items.length, rows: items };
  });
}
