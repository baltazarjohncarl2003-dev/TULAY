import { BoardPager, BoardRequestCard } from "@/components/board-request-card";
import { EmptyState, PageHeader } from "@/components/common";
import { hasSupplierAccount, listBoardRequests } from "@/lib/data/board";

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

  const [{ requests, total }, isSupplier] = await Promise.all([listBoardRequests(page), hasSupplierAccount()]);

  return (
    <>
      <PageHeader
        eyebrow="Supplier opportunities"
        title="Buyer Requests"
        description="Open requests from businesses across the Philippines. Send a quote on the ones you can supply; buyer names and budgets stay private."
      />

      {requests.length === 0 ? (
        <EmptyState title="No open requests right now." />
      ) : (
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {requests.map((r) => (
            <li key={r.id}>
              <BoardRequestCard request={r} isSupplier={isSupplier} />
            </li>
          ))}
        </ul>
      )}

      <BoardPager base="/supplier/requests" page={page} total={total} />
    </>
  );
}
