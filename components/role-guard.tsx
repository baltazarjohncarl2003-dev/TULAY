import { Suspense } from "react";
import { WorkspaceShell } from "@/components/workspace-shell";
import { requireRole, type UserRole } from "@/lib/auth";

/** Never present operational links before the session and workspace have been checked. */
export function RoleGuard({ role, children }: { role: UserRole; children: React.ReactNode }) {
  return (
    <Suspense fallback={<div className="p-4"><strong>{role === "buyer" ? "Buyer" : role === "supplier" ? "Seller" : "Admin"} workspace</strong><WorkspaceFallback /></div>}>
      <Guarded role={role}>{children}</Guarded>
    </Suspense>
  );
}

async function Guarded({ role, children }: { role: UserRole; children: React.ReactNode }) {
  const user = await requireRole(role);
  return <WorkspaceShell key={role + user.id + (user.supplier?.id ?? "")} role={role} user={user}>{children}</WorkspaceShell>;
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
