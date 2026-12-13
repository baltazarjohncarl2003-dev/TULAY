"use client";

import { useState } from "react";
import { useServerAction } from "@/components/form";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { reviewProduct } from "@/lib/actions/catalog";

/** Pending listings can be approved or rejected; live ones can only be taken down (a rejection with a reason). */
export function ReviewButtons({ productId, title, status }: { productId: string; title: string; status: "pending" | "approved" | "rejected" }) {
  const { run, pending } = useServerAction();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [reasonError, setReasonError] = useState<string | null>(null);
  const live = status === "approved";
  if (status === "rejected") return <span className="text-sm text-muted-foreground">Rejected</span>;

  function approve() {
    run(() => reviewProduct({ productId, status: "approved", reason: "" }), "Listing approved");
  }

  function openReject() {
    setReason("");
    setReasonError(null);
    setOpen(true);
  }

  function confirmReject() {
    if (reason.trim().length < 3) {
      setReasonError("Give a reason (at least 3 characters)");
      return;
    }
    setReasonError(null);
    run(
      () => reviewProduct({ productId, status: "rejected", reason: reason.trim() }),
      live ? "Listing taken down" : "Listing rejected",
      () => setOpen(false),
    );
  }

  return (
    <>
      <div className="flex gap-2">
        {!live && (
          <Button size="sm" disabled={pending} onClick={approve}>
            Approve<span className="sr-only"> {title}</span>
          </Button>
        )}
        <Button size="sm" variant={live ? "destructive" : "outline"} disabled={pending} onClick={openReject}>
          {live ? "Take Down" : "Reject"}
          <span className="sr-only"> {title}</span>
        </Button>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {live ? "Take down" : "Reject"} “{title}”
            </DialogTitle>
            <DialogDescription>
              {live
                ? "The listing leaves the marketplace at once. The supplier sees your reason."
                : "The listing stays off the marketplace. The supplier sees your reason."}
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`reason-${productId}`}>Reason</Label>
            <Textarea
              id={`reason-${productId}`}
              name="reason"
              maxLength={500}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              aria-invalid={reasonError ? true : undefined}
              aria-describedby={reasonError ? `reason-${productId}-error` : undefined}
            />
            {reasonError && (
              <p id={`reason-${productId}-error`} className="text-xs text-destructive" role="alert">
                {reasonError}
              </p>
            )}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="button" variant="destructive" disabled={pending} onClick={confirmReject}>
              {live ? "Take Down" : "Reject"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
