"use client";

import { useState } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { ConfirmButton } from "@/components/confirm-button";
import { Field, useServerAction } from "@/components/form";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  confirmReturnReceived,
  markReplacementSent,
  recordManualRefund,
  recordReturnShipment,
  respondClaim,
} from "@/lib/actions/claims";
import { php, toCentavos } from "@/lib/format";
import type { Claim } from "@/lib/types";

// The server parses the peso text again; the database checks the refund cap and every rule.
function validPesos(v: string): boolean {
  try {
    return (toCentavos(v) ?? 0) > 0;
  } catch {
    return false;
  }
}

const acceptSchema = z
  .object({
    remedy: z.enum(["refund", "replacement"]),
    refund: z.string().trim(),
    returnRequired: z.boolean(),
    note: z.string().trim().max(1000, "Keep the note under 1000 characters"),
  })
  .refine((v) => v.remedy !== "refund" || validPesos(v.refund), {
    message: "Enter the refund amount in pesos, e.g. 1250.50",
    path: ["refund"],
  });
const rejectSchema = z.object({ note: z.string().trim().min(3, "Give the buyer a reason").max(1000, "Keep the reason under 1000 characters") });
const trackingSchema = z.object({ trackingRef: z.string().trim().min(3, "Enter the courier tracking reference").max(100) });
const referenceSchema = z.object({ reference: z.string().trim().min(3, "Enter the GCash or bank reference").max(200) });
const replacementSchema = z.object({ note: z.string().trim().max(500, "Keep the note under 500 characters") });

type Errors = Record<string, string[] | undefined>;

/** Shows only the step the claim is waiting on. The database checks every step again. */
export function SupplierClaimActions({ claim, claimableLeftCentavos }: { claim: Claim; claimableLeftCentavos?: number }) {
  const { run, pending } = useServerAction();
  // The validated acceptance waiting for the seller to confirm it in the dialog.
  const [toAccept, setToAccept] = useState<z.output<typeof acceptSchema> | null>(null);
  const [errors, setErrors] = useState<Errors>({});
  /** Validates on the client for instant inline errors; `names` maps schema keys to field ids. */
  function check<S extends z.ZodType>(schema: S, value: unknown, names: Record<string, string> = {}) {
    const r = schema.safeParse(value);
    if (r.success) {
      setErrors({});
      return r.data;
    }
    const flat = z.flattenError(r.error).fieldErrors as Errors;
    setErrors(Object.fromEntries(Object.entries(flat).map(([k, v]) => [names[k] ?? k, v])));
    toast.error("Please fix the highlighted fields.");
    return null;
  }
  const [remedy, setRemedy] = useState<"refund" | "replacement">("refund");
  const [refund, setRefund] = useState("");
  const [askBack, setAskBack] = useState(false);
  const [acceptNote, setAcceptNote] = useState("");
  const [rejectNote, setRejectNote] = useState("");
  const [trackingRef, setTrackingRef] = useState("");
  const [reference, setReference] = useState("");
  const [replacementNote, setReplacementNote] = useState("");
  const id = claim.id;
  // Change-of-mind returns always need the item back.
  const mustReturn = claim.type === "return";

  if (claim.status === "open") {
    function onAccept(e: React.FormEvent<HTMLFormElement>) {
      e.preventDefault();
      const v = check(acceptSchema, { remedy, refund, returnRequired: mustReturn || askBack, note: acceptNote }, { note: "accept-note" });
      if (v) setToAccept(v);
    }
    // An unsettled refund comes back as success with a notice (respondClaim), shown as a warning.
    const accept = (v: z.output<typeof acceptSchema>) => run(() => respondClaim(id, { accept: true, ...v }), "Problem report accepted");
    function onReject(e: React.FormEvent<HTMLFormElement>) {
      e.preventDefault();
      const v = check(rejectSchema, { note: rejectNote }, { note: "reject-note" });
      if (!v) return;
      run(() => respondClaim(id, { accept: false, note: v.note }), "Problem report rejected");
    }
    return (
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Accept This Problem Report</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={onAccept} noValidate className="flex flex-col gap-3">
              <fieldset className="flex flex-col gap-2 text-sm">
                <legend className="mb-1 font-medium">Remedy</legend>
                <label className="flex items-center gap-2">
                  <input type="radio" name="remedy" checked={remedy === "refund"} onChange={() => setRemedy("refund")} className="size-4" />
                  Refund
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="radio"
                    name="remedy"
                    checked={remedy === "replacement"}
                    onChange={() => setRemedy("replacement")}
                    className="size-4"
                  />
                  Replacement
                </label>
              </fieldset>
              {remedy === "refund" && (
                <Field
                  label="Refund amount (₱)"
                  name="refund"
                  errors={errors}
                  hint={claimableLeftCentavos === undefined ? "Up to what is still refundable on this order." : `Up to ${php(claimableLeftCentavos)}`}
                >
                  <Input id="refund" name="refund" inputMode="decimal" placeholder="0.00" value={refund} onChange={(e) => setRefund(e.target.value)} />
                </Field>
              )}
              <label className="flex items-start gap-2 text-sm">
                <input
                  type="checkbox"
                  className="mt-1 size-4"
                  checked={mustReturn || askBack}
                  disabled={mustReturn}
                  onChange={(e) => setAskBack(e.target.checked)}
                />
                <span>{mustReturn ? "Ask for the item back (required for change-of-mind returns)" : "Ask for the item back"}</span>
              </label>
              <Field label="Note to the buyer (optional)" name="accept-note" errors={errors}>
                <Textarea id="accept-note" name="accept-note" value={acceptNote} onChange={(e) => setAcceptNote(e.target.value)} />
              </Field>
              <Button type="submit" disabled={pending} className="w-fit">
                Accept
              </Button>
            </form>
            <Dialog open={toAccept !== null} onOpenChange={(o) => !o && setToAccept(null)}>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Accept problem report {claim.ref}?</DialogTitle>
                  <DialogDescription render={<div />}>
                    {toAccept?.remedy === "refund" ? (
                      <p>
                        The buyer gets a refund of <strong>{php(toCentavos(toAccept.refund) ?? 0)}</strong>
                        {claim.type === "return" ? ", less your restocking fee if you set one," : ""}
                        {toAccept.returnRequired ? " once you confirm the item came back." : " now."} A refund cannot be undone.
                      </p>
                    ) : (
                      <p>You agree to send the buyer a replacement{toAccept?.returnRequired ? " after the item comes back" : ""}.</p>
                    )}
                  </DialogDescription>
                </DialogHeader>
                <DialogFooter>
                  <Button type="button" variant="outline" onClick={() => setToAccept(null)}>
                    Not Yet
                  </Button>
                  <Button
                    type="button"
                    disabled={pending}
                    onClick={() => {
                      if (toAccept) accept(toAccept);
                      setToAccept(null);
                    }}
                  >
                    Accept
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Reject This Problem Report</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={onReject} noValidate className="flex flex-col gap-3">
              <Field label="Reason" name="reject-note" errors={errors} hint="The buyer sees this reason.">
                <Textarea id="reject-note" name="reject-note" value={rejectNote} onChange={(e) => setRejectNote(e.target.value)} />
              </Field>
              <Button type="submit" variant="outline" disabled={pending} className="w-fit">
                Reject
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (claim.status === "awaiting_return") {
    function onShip(e: React.FormEvent<HTMLFormElement>) {
      e.preventDefault();
      const v = check(trackingSchema, { trackingRef }, { trackingRef: "tracking" });
      if (!v) return;
      run(() => recordReturnShipment(id, v.trackingRef), "Return tracking saved");
    }
    return (
      <Card>
        <CardHeader>
          <CardTitle>Return</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {claim.returnPayer === "supplier" && (
            <form onSubmit={onShip} noValidate className="flex flex-col gap-3">
              <Field label="Return tracking reference" name="tracking" errors={errors} hint="You book and pay the return courier. Enter its tracking reference.">
                <Input id="tracking" name="tracking" value={trackingRef} onChange={(e) => setTrackingRef(e.target.value)} />
              </Field>
              <Button type="submit" disabled={pending} className="w-fit">
                Save Tracking Reference
              </Button>
            </form>
          )}
          <div>
            <ConfirmButton
              label="Item Received"
              title={`Did the item for ${claim.ref} come back?`}
              confirmLabel="Item Received"
              cancelLabel="Not Yet"
              pending={pending}
              onConfirm={() => run(() => confirmReturnReceived(id), "Return marked as received")}
            >
              Confirm only once you have the item. If the buyer is owed a refund, it is sent next and cannot be undone.
            </ConfirmButton>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (claim.status === "refund_pending") {
    function onManualRefund(e: React.FormEvent<HTMLFormElement>) {
      e.preventDefault();
      const v = check(referenceSchema, { reference });
      if (!v) return;
      run(() => recordManualRefund(id, v.reference), "Refund recorded");
    }
    return (
      <Card>
        <CardHeader>
          <CardTitle>Pay the Buyer Back</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <p className="text-sm">
            Send the buyer <strong>{php(claim.manualRefundCentavos)}</strong> directly (GCash or bank transfer), then record the reference.
          </p>
          <form onSubmit={onManualRefund} noValidate className="flex flex-col gap-3">
            <Field label="GCash or bank reference" name="reference" errors={errors} hint="The reference of the transfer you made.">
              <Input id="reference" name="reference" value={reference} onChange={(e) => setReference(e.target.value)} />
            </Field>
            <Button type="submit" disabled={pending} className="w-fit">
              Record Refund Sent
            </Button>
          </form>
        </CardContent>
      </Card>
    );
  }

  if (claim.status === "replacement_pending") {
    function onReplacement(e: React.FormEvent<HTMLFormElement>) {
      e.preventDefault();
      const v = check(replacementSchema, { note: replacementNote }, { note: "replacement-note" });
      if (!v) return;
      run(() => markReplacementSent(id, v.note), "Replacement marked as sent");
    }
    return (
      <Card>
        <CardHeader>
          <CardTitle>Replacement</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={onReplacement} noValidate className="flex flex-col gap-3">
            <Field label="Note for the buyer (optional)" name="replacement-note" errors={errors} hint="For example the courier and tracking reference.">
              <Textarea id="replacement-note" name="replacement-note" value={replacementNote} onChange={(e) => setReplacementNote(e.target.value)} />
            </Field>
            <Button type="submit" disabled={pending} className="w-fit">
              Mark Replacement Sent
            </Button>
          </form>
        </CardContent>
      </Card>
    );
  }

  return null;
}
