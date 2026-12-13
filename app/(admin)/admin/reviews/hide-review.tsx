"use client";

import { useState } from "react";
import { z } from "zod";
import { useServerAction } from "@/components/form";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { adminHideReview } from "@/lib/actions/claims";

const reasonSchema = z.string().trim().min(3, "Give a reason (at least 3 characters)").max(500, "Keep the reason under 500 characters");

/** `name` says which review, e.g. "the review by Ana of PrintHaus", for the dialog and screen readers. */
export function HideReview({ reviewId, hidden, name }: { reviewId: string; hidden: boolean; name: string }) {
  const { run, pending } = useServerAction();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [reasonError, setReasonError] = useState<string | null>(null);

  if (hidden) {
    return (
      <Button variant="outline" size="sm" disabled={pending} onClick={() => run(() => adminHideReview(reviewId, false), "Review unhidden")}>
        Unhide<span className="sr-only"> {name}</span>
      </Button>
    );
  }

  function openDialog() {
    setReason("");
    setReasonError(null);
    setOpen(true);
  }

  function confirmHide() {
    const parsed = reasonSchema.safeParse(reason);
    if (!parsed.success) {
      setReasonError(parsed.error.issues[0]?.message ?? "Give a reason");
      return;
    }
    setReasonError(null);
    run(() => adminHideReview(reviewId, true, parsed.data), "Review hidden", () => setOpen(false));
  }

  return (
    <>
      <Button variant="outline" size="sm" disabled={pending} onClick={openDialog}>
        Hide<span className="sr-only"> {name}</span>
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Hide {name}?</DialogTitle>
            <DialogDescription>Hidden reviews are removed from supplier storefronts and product pages. Give a reason.</DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`hide-reason-${reviewId}`}>Reason</Label>
            <Textarea
              id={`hide-reason-${reviewId}`}
              maxLength={500}
              value={reason}
              aria-invalid={reasonError !== null}
              aria-describedby={reasonError ? `hide-reason-${reviewId}-error` : undefined}
              onChange={(e) => setReason(e.target.value)}
            />
            {reasonError && (
              <p id={`hide-reason-${reviewId}-error`} className="text-xs text-destructive" role="alert">
                {reasonError}
              </p>
            )}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="button" disabled={pending} onClick={confirmHide}>
              Hide Review
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
