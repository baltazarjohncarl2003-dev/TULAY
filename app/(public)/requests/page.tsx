import { redirect } from "next/navigation";
import Link from "next/link";
import { BoardPager, BoardRequestCard } from "@/components/board-request-card";
import { EmptyState, PageHeader } from "@/components/common";
import { buttonVariants } from "@/components/ui/button";
import { getSessionUser } from "@/lib/auth";
import { listBoardRequests } from "@/lib/data/board";

export const metadata = { title: "Buyer Requests" };

export default async function RequestsPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string | string[] }>;
}) {
  const raw = (await searchParams).page;
  const n = Number(Array.isArray(raw) ? raw[0] : raw);
  const page = Number.isSafeInteger(n) && n > 1 ? n : 1;

  const [user, { requests, total }] = await Promise.all([getSessionUser(), listBoardRequests(page)]);
  if (user) redirect(`/supplier/requests?page=${page}`);

  return (
    <main className="mx-auto min-h-screen w-full max-w-7xl px-4 py-6">
      <PageHeader
        eyebrow="Buyer requests"
        title="What buyers need"
        description="Open requests from businesses across the Philippines. Verified suppliers can ask to quote; buyer names and budgets stay private."
        actions={
          <Link href="/buyer/rfqs/new" className={buttonVariants({ size: "sm" })}>
            Post a request
          </Link>
        }
      />

      {requests.length === 0 ? (
        <EmptyState title="No open requests right now.">
          <div className="flex flex-wrap justify-center gap-2">
            <Link href="/buyer/rfqs/new" className={buttonVariants({ size: "sm" })}>
              Post a request
            </Link>
            <Link href="/marketplace" className={buttonVariants({ variant: "outline", size: "sm" })}>
              Browse products
            </Link>
          </div>
        </EmptyState>
      ) : (
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {requests.map((r) => (
            <li key={r.id}>
              <BoardRequestCard request={r} isSupplier={false} />
            </li>
          ))}
        </ul>
      )}

      <BoardPager base="/requests" page={page} total={total} />
    </main>
  );
}
