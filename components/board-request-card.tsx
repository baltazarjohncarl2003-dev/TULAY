import Link from "next/link";
import { RespondButton } from "@/components/respond-button";
import { RfqAttachments } from "@/components/rfq-attachments";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { BOARD_PAGE_SIZE, type BoardRequest } from "@/lib/data/board";
import { date, qty, unitWord } from "@/lib/format";

/** One open buyer request on the board (public page and the seller workspace), with its quote action. */
export function BoardRequestCard({ request: r, isSupplier }: { request: BoardRequest; isSupplier: boolean }) {
  return (
    <Card className="h-full">
      <div className="flex flex-wrap items-center gap-2">
        {r.categoryName && <Badge variant="secondary">{r.categoryName}</Badge>}
      </div>
      <h2 className="font-semibold">{r.product}</h2>
      <div className="flex flex-col gap-0.5 text-sm">
        {r.quantity !== null && (
          <span>
            {qty(r.quantity)} {unitWord(r.quantity, r.unit)}
          </span>
        )}
        <span>{r.province}</span>
        {r.requiredBy && <span>Needed by {date(r.requiredBy)}</span>}
      </div>
      <p className="line-clamp-3 text-sm text-muted-foreground">{r.description}</p>
      <RfqAttachments compact attachments={r.attachments} />
      <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>Posted {date(r.createdAt)}</span>
        <span>{r.ref}</span>
      </div>
      <div className="mt-auto">
        <RespondButton rfqId={r.id} responded={r.alreadyResponded} isSupplier={isSupplier} />
      </div>
    </Card>
  );
}

/** Previous / Next under the board. `base` is the board's own path, so paging stays where the reader is. */
export function BoardPager({ base, page, total }: { base: string; page: number; total: number }) {
  if (total <= BOARD_PAGE_SIZE) return null;
  const totalPages = Math.ceil(total / BOARD_PAGE_SIZE);
  return (
    <nav aria-label="Pages" className="mt-6 flex items-center justify-between">
      {page > 1 ? (
        <Link href={`${base}?page=${page - 1}`} className={buttonVariants({ variant: "outline", size: "sm" })}>
          Previous
        </Link>
      ) : (
        <span />
      )}
      {page < totalPages ? (
        <Link href={`${base}?page=${page + 1}`} className={buttonVariants({ variant: "outline", size: "sm" })}>
          Next
        </Link>
      ) : (
        <span />
      )}
    </nav>
  );
}
