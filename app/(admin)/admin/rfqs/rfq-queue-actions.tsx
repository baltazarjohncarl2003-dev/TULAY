"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { useServerAction } from "@/components/form";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { takeDownRfq } from "@/lib/actions/deals";
import type { RfqStatus } from "@/lib/types";

const OPEN: RfqStatus[] = ["under_review", "needs_information", "matching", "invited", "quoting"];

/**
 * Admin actions on a quote request. Requests are checked automatically and go live at once (owner, 2026-12-14),
 * so support only takes down one that should not be on BUYSON, with a reason the buyer sees.
 */
export function RfqQueueActions({
  rfqId,
  rfqRef,
  status,
  showView,
  can = true,
}: {
  rfqId: string;
  rfqRef: string;
  status: RfqStatus;
  showView?: boolean;
  /** False when this admin lacks the support role (the database would refuse). */
  can?: boolean;
}) {
  const { run, pending } = useServerAction();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const reasonId = useId();
  const errorId = useId();

  function confirm() {
    if (reason.trim().length < 3) {
      setError("Give the buyer a reason.");
      return;
    }
    run(() => takeDownRfq({ rfqId, reason: reason.trim() }), "Request taken down", () => setOpen(false));
  }

  return (
    <>
      {showView !== false && (
        <Link href={`/admin/rfqs/${rfqId}`} className={buttonVariants({ variant: "outline", size: "sm" })}>
          View<span className="sr-only"> {rfqRef}</span>
        </Link>
      )}
      {can && OPEN.includes(status) && (
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            setReason("");
            setError(null);
            setOpen(true);
          }}
        >
          Take Down<span className="sr-only"> {rfqRef}</span>
        </Button>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Take down {rfqRef}?</DialogTitle>
            <DialogDescription>The request closes for every supplier and the buyer is told why. This cannot be undone.</DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={reasonId}>Reason for the buyer</Label>
            <Textarea
              id={reasonId}
              maxLength={500}
              value={reason}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? errorId : undefined}
              onChange={(e) => setReason(e.target.value)}
            />
            {error && (
              <p id={errorId} className="text-xs text-destructive" role="alert">
                {error}
              </p>
            )}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="button" variant="destructive" disabled={pending} onClick={confirm}>
              Take Down
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
