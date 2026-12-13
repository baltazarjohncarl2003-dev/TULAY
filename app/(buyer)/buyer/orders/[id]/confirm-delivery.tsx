"use client";

import { useState } from "react";
import { useServerAction } from "@/components/form";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { confirmDelivery } from "@/lib/actions/delivery";

/** Confirming is final for the buyer, so it asks first and says what it starts. */
export function ConfirmDelivery({ orderId, orderRef }: { orderId: string; orderRef: string }) {
  const { run, pending } = useServerAction();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>Confirm Delivery</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Did you receive {orderRef}?</DialogTitle>
            <DialogDescription>
              Confirm only once you have the goods. This marks the purchase as delivered and starts the time you have to
              report a problem with it.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Not Yet
            </Button>
            <Button
              type="button"
              disabled={pending}
              onClick={() => run(() => confirmDelivery(orderId), "Delivery confirmed", () => setOpen(false))}
            >
              Yes, I Received It
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
