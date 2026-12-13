import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { WorkspaceShell } from "./workspace-shell";
import { SessionBoundary } from "./session-boundary";
import { CompareTray } from "./compare-tray";
import { SavedItemsProvider } from "./saved-items-provider";
import { MobileBottomNav, SiteFooter, SiteHeader } from "./site-header";

type Props = { children: React.ReactNode; ai?: boolean };

export function DiscoveryShell(props: Props) {
  return (
    <Suspense fallback={<div role="status" className="p-5 font-semibold">Loading BUYSON…</div>}>
      <Discovery {...props} />
    </Suspense>
  );
}

async function Discovery({ children, ai }: Props) {
  const user = await getSessionUser();
  if (user?.status && user.status !== "active") redirect("/login?suspended=1");
  if (user?.role === "admin") redirect("/admin");
  return (
    <SavedItemsProvider ownerId={user?.id} key={user?.id ?? "visitor"}>
      {user ? (
        <WorkspaceShell user={user} role="buyer" discovery>{children}</WorkspaceShell>
      ) : (
        <>
          <SessionBoundary identity={null} />
          <SiteHeader />
          <div id="main" tabIndex={-1} className="flex min-w-0 flex-1 flex-col bg-surface">{children}</div>
          {!ai && <><SiteFooter /><MobileBottomNav /></>}
        </>
      )}
      {!ai && <Suspense fallback={null}><CompareTray /></Suspense>}
    </SavedItemsProvider>
  );
}
