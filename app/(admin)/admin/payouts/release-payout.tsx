"use client";

import { useState } from "react";
import { Field, useServerAction } from "@/components/form";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { releasePayout } from "@/lib/actions/orders";
import { date, php } from "@/lib/format";

export function ReleasePayout({
  payoutId,
  payoutRef,
  supplierName,
  amountCentavos,
  orderRefs,
  warnings,
  scheduledAt,
  early,
}: {
  payoutId: string;
  payoutRef: string;
  supplierName: string;
  amountCentavos: number;
  orderRefs: string[];
  warnings: string[];
  scheduledAt: string | null;
  /** Worked out on the server: the scheduled date is still in the future. */
  early: boolean;
}) {
  const { run, pending } = useServerAction();
  const [open, setOpen] = useState(false);
  const [reference, setReference] = useState("");
  const [earlyNote, setEarlyNote] = useState("");
  const [noteError, setNoteError] = useState<string | null>(null);

  // Owner, 2026-12-14 (Q1): payouts follow the payment provider's release schedule. Before the scheduled date,
  // releasing needs that provider's release reference or date; the database refuses it otherwise.
  const allWarnings = early && scheduledAt
    ? [`Scheduled for ${date(scheduledAt)}. Release it earlier only when the payment provider has released the money; record its release reference or date below.`, ...warnings]
    : warnings;

  function confirm() {
    if (early && earlyNote.trim().length < 5) {
      setNoteError("Enter the payment provider's release reference or date.");
      return;
    }
    run(() => releasePayout(payoutId, reference.trim(), early ? earlyNote.trim() : ""), "Payout released", () => setOpen(false));
  }

  return (
    <>
      <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
        Mark Released<span className="sr-only">: {supplierName}</span>
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Mark payout {payoutRef} released?</DialogTitle>
            <DialogDescription>
              Records that {php(amountCentavos)} ({payoutRef}) was sent to {supplierName}.
            </DialogDescription>
          </DialogHeader>
          {allWarnings.length > 0 && (
            <ul className="flex flex-col gap-1 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200" role="alert">
              {allWarnings.map((w) => (
                <li key={w}>{w}</li>
              ))}
              <li>
                Check before sending {php(amountCentavos)} to {supplierName}.
              </li>
            </ul>
          )}
          <p className="text-sm text-muted-foreground">Orders: {orderRefs.length ? orderRefs.join(", ") : "none listed"}</p>
          <Field label="Transfer reference (optional)" name="reference">
            <Input id="reference" maxLength={200} value={reference} onChange={(e) => setReference(e.target.value)} />
          </Field>
          {early && (
            <Field label="Payment provider's release reference or date" name="earlyNote" errors={noteError ? { earlyNote: [noteError] } : undefined}>
              <Input id="earlyNote" maxLength={300} value={earlyNote} aria-required="true" onChange={(e) => setEarlyNote(e.target.value)} />
            </Field>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="button" disabled={pending} onClick={confirm}>
              Mark Released
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
