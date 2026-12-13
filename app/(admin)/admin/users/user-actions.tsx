"use client";

import { useState } from "react";
import { ConfirmButton } from "@/components/confirm-button";
import { useServerAction } from "@/components/form";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { changeAdminRole, setAccountStatus } from "@/lib/actions/admin";
import { titleCase, sentence } from "@/lib/format";

const SUB_ROLES = ["verifier", "support", "finance", "super_admin"] as const;

export function UserActions({
  userId,
  name,
  status,
  isAdmin,
  subRoles,
  canManageRoles,
  canChangeStatus,
}: {
  userId: string;
  name: string;
  status: "active" | "suspended";
  isAdmin: boolean;
  subRoles: string[];
  canManageRoles: boolean;
  /** False for admin accounts unless the viewer is a super admin (the database would refuse). */
  canChangeStatus: boolean;
}) {
  const { run, pending } = useServerAction();
  const [statusOpen, setStatusOpen] = useState(false);
  const [rolesOpen, setRolesOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [reasonError, setReasonError] = useState<string | null>(null);
  const next = status === "active" ? "suspended" : "active";

  function confirmStatus() {
    if (reason.trim().length < 3) {
      setReasonError("Give a reason (at least 3 characters)");
      return;
    }
    setReasonError(null);
    run(
      () => setAccountStatus({ userId, status: next, reason: reason.trim() }),
      next === "suspended" ? "Account suspended" : "Account reactivated",
      () => setStatusOpen(false),
    );
  }

  return (
    <div className="flex flex-wrap gap-2">
      {canChangeStatus ? (
        <Button
          size="sm"
          variant={status === "active" ? "destructive" : "outline"}
          disabled={pending}
          onClick={() => {
            setReason("");
            setReasonError(null);
            setStatusOpen(true);
          }}
        >
          {status === "active" ? "Suspend" : "Reactivate"}
          <span className="sr-only"> {name}</span>
        </Button>
      ) : (
        <span className="text-xs text-muted-foreground">Only a super admin can change an admin account.</span>
      )}
      {canManageRoles && (
        <Button size="sm" variant="outline" disabled={pending} onClick={() => setRolesOpen(true)}>
          Admin Roles<span className="sr-only"> for {name}</span>
        </Button>
      )}

      <Dialog open={statusOpen} onOpenChange={setStatusOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {status === "active" ? "Suspend" : "Reactivate"} {name}
            </DialogTitle>
            <DialogDescription>
              {status === "active"
                ? "The person is signed out at their next request and cannot buy or sell until reactivated."
                : "The person can sign in and trade again."}
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`status-reason-${userId}`}>Reason</Label>
            <Textarea
              id={`status-reason-${userId}`}
              maxLength={500}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              aria-invalid={reasonError ? true : undefined}
              aria-describedby={reasonError ? `status-reason-${userId}-error` : undefined}
            />
            {reasonError && (
              <p id={`status-reason-${userId}-error`} className="text-xs text-destructive" role="alert">
                {reasonError}
              </p>
            )}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setStatusOpen(false)}>
              Cancel
            </Button>
            <Button type="button" variant={status === "active" ? "destructive" : "default"} disabled={pending} onClick={confirmStatus}>
              {status === "active" ? "Suspend" : "Reactivate"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={rolesOpen} onOpenChange={setRolesOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Admin roles for {name}</DialogTitle>
            <DialogDescription>
              {isAdmin
                ? "Removing the last role turns this account back into a regular marketplace account."
                : "Granting a role makes this an admin account. Supplier accounts cannot be admins; use a separate account."}
            </DialogDescription>
          </DialogHeader>
          <ul className="flex flex-col gap-2">
            {SUB_ROLES.map((r) => {
              const held = subRoles.includes(r);
              const role = titleCase(sentence(r));
              return (
                <li key={r} className="flex items-center justify-between gap-2 rounded-lg border p-2 text-sm">
                  <span>
                    {sentence(r)} {held && <span className="text-xs text-muted-foreground">(held)</span>}
                  </span>
                  <ConfirmButton
                    size="sm"
                    variant={held ? "outline" : "default"}
                    pending={pending}
                    label={held ? `Remove ${role}` : `Grant ${role}`}
                    title={held ? `Remove the ${role} role from ${name}?` : `Grant the ${role} role to ${name}?`}
                    confirmLabel={held ? `Remove ${role}` : `Grant ${role}`}
                    onConfirm={() =>
                      run(
                        () => changeAdminRole({ userId, subRole: r, grant: !held }),
                        held ? `${sentence(r)} role removed` : `${sentence(r)} role granted`,
                        () => setRolesOpen(false),
                      )
                    }
                  >
                    {r === "super_admin" && !held
                      ? "A super admin can do everything, including granting admin roles. Every change is logged."
                      : "Every change is logged."}
                  </ConfirmButton>
                </li>
              );
            })}
          </ul>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setRolesOpen(false)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
