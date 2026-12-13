import Link from "next/link";
import { BoardPager, BoardRequestCard } from "@/components/board-request-card";
import { EmptyState, Notice, PageHeader } from "@/components/common";
import { buttonVariants } from "@/components/ui/button";
import { getSessionUser } from "@/lib/auth";
import { listBoardRequests } from "@/lib/data/board";
import { sellerGate } from "@/lib/seller-status";

export const metadata = { title: "Buyer Requests" };

// The public board (/requests) inside the selling hub: same requests and quote action, no buying links.
export default async function SupplierRequestsPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string | string[] }>;
}) {
  const raw = (await searchParams).page;
  const n = Number(Array.isArray(raw) ? raw[0] : raw);
  const page = Number.isSafeInteger(n) && n > 1 ? n : 1;

  const [{ requests, total }, user] = await Promise.all([listBoardRequests(page), getSessionUser()]);
  // respond_to_board_request accepts verified sellers only; the others get the one "can't sell yet" notice.
  const gate = sellerGate(user?.supplier?.status ?? "none");

  return (
    <>
      <PageHeader
        eyebrow="Quotes"
        title="Buyer Requests"
        description="Open quote requests (RFQ) from businesses across the Philippines. Choose Start a Quote on the ones you can supply; buyer names and budgets stay private."
      />

      {gate && (
        <div className="mb-4">
          <Notice tone="warn">
            <span className="flex flex-col items-start gap-2">
              <span>
                <strong className="font-medium">{gate.title}.</strong> {gate.text}
              </span>
              <Link href={gate.action.href} className={buttonVariants({ size: "sm" })}>
                {gate.action.label}
              </Link>
            </span>
          </Notice>
        </div>
      )}

      {requests.length === 0 ? (
        <EmptyState title="No open requests right now." />
      ) : (
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {requests.map((r) => (
            <li key={r.id}>
              <BoardRequestCard request={r} isSupplier={!gate} />
            </li>
          ))}
        </ul>
      )}

      <BoardPager base="/supplier/requests" page={page} total={total} />
    </>
  );
}
