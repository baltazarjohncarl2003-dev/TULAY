"use client";

import { useState } from "react";
import { ConfirmButton } from "@/components/confirm-button";
import { useServerAction } from "@/components/form";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { setSupplierStatus } from "@/lib/actions/admin";
import type { AdminSupplierRow } from "@/lib/data/admin";

type ReasonStatus = "rejected" | "suspended" | "restricted";

// Public pages show only verified suppliers, so leaving "verified" hides the storefront and its listings.
const HIDDEN = "Their storefront and listings are hidden from the marketplace until you reactivate them. The supplier is notified.";
const REASON_DIALOG: Record<ReasonStatus, { title: string; body: string; confirm: string; done: string }> = {
  rejected: {
    title: "Reject application from",
    body: "The supplier is notified with your reason and can fix the application and resubmit it.",
    confirm: "Reject",
    done: "Supplier rejected",
  },
  suspended: { title: "Suspend", body: HIDDEN, confirm: "Suspend", done: "Supplier suspended" },
  restricted: { title: "Restrict", body: HIDDEN, confirm: "Restrict", done: "Supplier restricted" },
};

export function SupplierReviewButtons({
  supplierId,
  name,
  status,
  hasDocuments,
}: {
  supplierId: string;
  name: string;
  status: AdminSupplierRow["status"];
  hasDocuments: boolean;
}) {
  const { run, pending } = useServerAction();
  const [open, setOpen] = useState(false);
  const [target, setTarget] = useState<ReasonStatus>("rejected");
  const [reason, setReason] = useState("");
  const [reasonError, setReasonError] = useState<string | null>(null);

  function changeStatus(next: "under_review" | "verified", message: string) {
    run(() => setSupplierStatus({ supplierId, status: next, reason: "" }), message);
  }

  function openReason(next: ReasonStatus) {
    setTarget(next);
    setReason("");
    setReasonError(null);
    setOpen(true);
  }

  function confirmReason() {
    if (reason.trim().length < 3) {
      setReasonError("Give a reason (at least 3 characters)");
      return;
    }
    setReasonError(null);
    run(() => setSupplierStatus({ supplierId, status: target, reason }), REASON_DIALOG[target].done, () => setOpen(false));
  }

  if (status === "rejected") {
    return <p className="text-sm text-muted-foreground">Waiting for the supplier to resubmit.</p>;
  }

  return (
    <>
      {status === "pending" && (
        <ConfirmButton
          size="sm"
          pending={pending}
          label={<>Start Review<span className="sr-only"> of {name}</span></>}
          title={`Start reviewing ${name}?`}
          confirmLabel="Start Review"
          onConfirm={() => changeStatus("under_review", "Review started")}
        >
          The application moves to Under Review so other verifiers know it is being checked.
        </ConfirmButton>
      )}
      {(status === "pending" || status === "under_review") && (
        <ConfirmButton
          size="sm"
          pending={pending}
          disabled={!hasDocuments}
          label={<>Verify<span className="sr-only"> {name}</span></>}
          title={`Verify ${name}?`}
          confirmLabel="Verify Supplier"
          onConfirm={() => changeStatus("verified", "Supplier verified")}
        >
          Their storefront and approved listings become public, and they can receive quote requests. Verify only when the
          documents match the application.
        </ConfirmButton>
      )}
      {(status === "pending" || status === "under_review") && !hasDocuments && (
        <p className="text-xs text-muted-foreground">Verify needs the supplier&apos;s documents.</p>
      )}
      {(status === "restricted" || status === "suspended") && (
        <ConfirmButton
          size="sm"
          pending={pending}
          label={<>Reactivate<span className="sr-only"> {name}</span></>}
          title={`Reactivate ${name}?`}
          confirmLabel="Reactivate"
          onConfirm={() => changeStatus("verified", "Supplier reactivated")}
        >
          The supplier becomes Verified again, and their storefront and approved listings return to the marketplace.
        </ConfirmButton>
      )}
      {(status === "pending" || status === "under_review") && (
        <Button size="sm" variant="destructive" disabled={pending} onClick={() => openReason("rejected")}>
          Reject<span className="sr-only"> {name}</span>
        </Button>
      )}
      {(status === "verified" || status === "restricted") && (
        <Button size="sm" variant="destructive" disabled={pending} onClick={() => openReason("suspended")}>
          Suspend<span className="sr-only"> {name}</span>
        </Button>
      )}
      {status === "verified" && (
        <Button size="sm" variant="destructive" disabled={pending} onClick={() => openReason("restricted")}>
          Restrict<span className="sr-only"> {name}</span>
        </Button>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {REASON_DIALOG[target].title} {name}
            </DialogTitle>
            <DialogDescription>{REASON_DIALOG[target].body}</DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`reason-${supplierId}`}>Reason</Label>
            <Textarea
              id={`reason-${supplierId}`}
              name="reason"
              maxLength={500}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              aria-invalid={reasonError ? true : undefined}
              aria-describedby={reasonError ? `reason-${supplierId}-error` : undefined}
            />
            {reasonError && (
              <p id={`reason-${supplierId}-error`} className="text-xs text-destructive" role="alert">
                {reasonError}
              </p>
            )}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="button" variant="destructive" disabled={pending} onClick={confirmReason}>
              {REASON_DIALOG[target].confirm}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
