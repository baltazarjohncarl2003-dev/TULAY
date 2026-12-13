import { Suspense } from "react";
import { WorkspaceShell } from "@/components/workspace-shell";
import { requireRole, type UserRole } from "@/lib/auth";

/**
 * The workspace frame at once (logo, menu: no request data, so it is in the instant shell), and the page once
 * the session and role check pass. A layout does not stop its page from rendering or being sent (Next.js renders
 * them together), so signed-out visitors are redirected earlier, in proxy.ts; this check decides the role, and
 * RLS guards every read.
 */
export function RoleGuard({ role, children }: { role: UserRole; children: React.ReactNode }) {
  return (
    <WorkspaceShell role={role}>
      <Suspense fallback={<WorkspaceFallback />}>
        <Guarded role={role}>{children}</Guarded>
      </Suspense>
    </WorkspaceShell>
  );
}

async function Guarded({ role, children }: { role: UserRole; children: React.ReactNode }) {
  await requireRole(role);
  return children;
}

export function WorkspaceFallback() {
  return (
    <div role="status" aria-busy="true" className="flex flex-col gap-6">
      <div className="h-8 w-64 animate-pulse rounded-md bg-muted" />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="h-24 animate-pulse rounded-md bg-muted" />
        <div className="h-24 animate-pulse rounded-md bg-muted" />
        <div className="h-24 animate-pulse rounded-md bg-muted" />
        <div className="h-24 animate-pulse rounded-md bg-muted" />
      </div>
      <div className="h-64 animate-pulse rounded-md bg-muted" />
      <span className="sr-only">Loading your workspace…</span>
    </div>
  );
}
