import { sessionKey } from "@/lib/workspaces";
import { Suspense } from "react";
import Link from "next/link";
import { requireRole, requireVerifiedSeller } from "@/lib/auth";
import { LogoMark } from "@/components/logo";
import { SessionBoundary } from "@/components/session-boundary";

export const metadata = { robots: { index: false } };

export default function Layout({ children }: { children: React.ReactNode }) {
  return <Suspense fallback={<p role="status">Loading seller preview…</p>}><Preview>{children}</Preview></Suspense>;
}

async function Preview({ children }: { children: React.ReactNode }) {
  const store = await requireVerifiedSeller();
  const user = await requireRole("supplier");
  return (
    <div data-workspace="supplier" className="flex min-h-screen flex-col bg-surface">
      <SessionBoundary identity={sessionKey(user)} />
      <header className="sticky top-0 z-40 border-b bg-background">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-3 p-4">
          <Link href="/supplier" className="flex items-center gap-2 text-xl font-extrabold text-brand"><LogoMark className="h-8" />BUYSON</Link>
          <p className="min-w-0 break-words font-semibold"><span>Seller workspace</span> · {store.businessName}</p>
          <strong className="rounded-lg bg-ink px-3 py-2 text-sm text-white sm:ml-auto">Read-only preview</strong>
        </div>
      </header>
      <main id="main" tabIndex={-1} className="mx-auto w-full max-w-6xl p-4 py-8">{children}</main>
      <footer className="mx-auto w-full max-w-6xl px-4 pb-8"><Link data-workspace-switch href="/buyer" className="inline-flex min-h-11 items-center font-medium text-primary underline">Switch to Buyer workspace</Link></footer>
    </div>
  );
}
