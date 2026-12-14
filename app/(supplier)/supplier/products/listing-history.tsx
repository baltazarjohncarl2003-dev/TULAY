"use client";

import Link from "next/link";
import { StatusPill } from "@/components/common";
import { ConfirmButton } from "@/components/confirm-button";
import { useServerAction } from "@/components/form";
import { buttonVariants } from "@/components/ui/button";
import { restoreProduct } from "@/lib/actions/catalog";
import type { ListingHistoryRow } from "@/lib/data/catalog";
import { date, dateTime } from "@/lib/format";
import { LISTING_STATUS_LABEL, type ListingStatus } from "@/lib/listing-history";
import { cn } from "@/lib/utils";

export type ListingHistoryTab = { status: ListingStatus; label: string; count: number; href: string };

/** Seller's listings by status; the page passes the tab links (they keep the other query params) and the active tab's rows. */
export function ListingHistory({ tabs, active, rows }: { tabs: ListingHistoryTab[]; active: ListingStatus; rows: ListingHistoryRow[] }) {
  return (
    <section aria-labelledby="listing-history" className="mt-10">
      <h2 id="listing-history" className="mb-3 text-lg font-semibold">
        Listing History
      </h2>
      <nav aria-label="Listing status" className="mb-4 flex flex-wrap gap-2">
        {tabs.map((t) => (
          <Link
            key={t.status}
            href={t.href}
            scroll={false}
            aria-current={t.status === active ? "page" : undefined}
            className={cn(buttonVariants({ variant: t.status === active ? "default" : "outline", size: "sm" }), "min-h-11")}
          >
            {t.label} ({t.count})
          </Link>
        ))}
      </nav>
      {rows.length ? (
        <ul className="divide-y rounded-lg border">
          {rows.map((p) => (
            <ListingRow key={p.id} row={p} />
          ))}
        </ul>
      ) : (
        <p className="rounded-lg border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">No listings here.</p>
      )}
    </section>
  );
}

function ListingRow({ row }: { row: ListingHistoryRow }) {
  const { run, pending } = useServerAction();
  return (
    <li className="flex flex-col gap-2 p-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {row.status === "approved" ? (
          <Link href={`/products/${row.id}`} className="font-medium text-primary underline">
            {row.title}
          </Link>
        ) : (
          <span className="font-medium">{row.title}</span>
        )}
        <StatusPill status={row.status} label={LISTING_STATUS_LABEL[row.status]} />
        <span className="text-sm text-muted-foreground">Last change {date(row.updatedAt)}</span>
        {row.status === "archived" && (
          <span className="ml-auto">
            <ConfirmButton
              label="Restore"
              variant="outline"
              size="sm"
              title={`Restore ${row.title}?`}
              confirmLabel="Restore"
              pending={pending}
              onConfirm={() => run(() => restoreProduct(row.id), "Listing restored")}
            >
              It comes back as it was before you deleted it: live listings go live again while your store is verified; others
              return to review or drafts. Past orders are not affected.
            </ConfirmButton>
          </span>
        )}
      </div>
      <details className="text-sm">
        <summary className="cursor-pointer text-muted-foreground">Show History</summary>
        {row.history.length ? (
          <ol className="mt-2 flex flex-col gap-1">
            {row.history.map((h, i) => (
              <li key={i}>
                {dateTime(h.at)} · {h.from ? LISTING_STATUS_LABEL[h.from] : "New"} → {LISTING_STATUS_LABEL[h.to]}
                {h.reason ? ` · ${h.reason}` : ""}
              </li>
            ))}
          </ol>
        ) : (
          <p className="mt-2 text-muted-foreground">No status changes recorded.</p>
        )}
      </details>
    </li>
  );
}
