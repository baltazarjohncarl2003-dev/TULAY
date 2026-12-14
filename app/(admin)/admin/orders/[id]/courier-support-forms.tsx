"use client";

import { useId, useState } from "react";
import { z } from "zod";
import { ConfirmDialog } from "@/components/confirm-button";
import { useServerAction } from "@/components/form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { ActionResult } from "@/lib/action-result";
import { adminMarkDelivered, adminRecordCourierBooking, adminReleaseCourierBooking, adminVoidShipment } from "@/lib/actions/delivery";

const reasonSchema = z.string().trim().min(3, "Give a reason (at least 3 characters)").max(500, "Keep the reason under 500 characters");

const recordSchema = z.object({
  trackingRef: z.string().trim().min(1, "Enter the Lalamove order ID").max(100, "Keep the ID under 100 characters"),
  price: z.string().trim().regex(/^\d+(\.\d{1,2})?$/, "Enter the booked price in pesos, like 124.50"),
  shareLink: z.union([z.literal(""), z.string().trim().max(500).startsWith("https://", "The link must start with https://")]),
});

/** Support records a booking seen in the Lalamove dashboard after an unknown result. The server validates again. */
function RecordBookingForm({ orderId }: { orderId: string }) {
  const { run, pending } = useServerAction();
  const [trackingRef, setTrackingRef] = useState("");
  const [price, setPrice] = useState("");
  const [shareLink, setShareLink] = useState("");
  const [error, setError] = useState<string | null>(null);
  const errorId = useId();
  const [ready, setReady] = useState<z.output<typeof recordSchema> | null>(null);

  function submit() {
    const parsed = recordSchema.safeParse({ trackingRef, price, shareLink });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check the fields");
      return;
    }
    setError(null);
    setReady(parsed.data);
  }
  function record(data: z.output<typeof recordSchema>) {
    run(() => adminRecordCourierBooking(orderId, data), "Courier booking recorded", () => {
      setTrackingRef("");
      setPrice("");
      setShareLink("");
    });
  }

  return (
    <div className="mt-4 flex flex-col gap-2 border-t pt-3">
      <h3 className="text-sm font-medium">Record Courier Booking</h3>
      <p className="text-sm text-muted-foreground">
        Use this only for a booking you can see in the Lalamove dashboard. If there is none, release the booking claim instead.
      </p>
      <label className="flex flex-col gap-1 text-sm">
        Lalamove order ID
        <Input maxLength={100} aria-describedby={error ? errorId : undefined} value={trackingRef} onChange={(e) => setTrackingRef(e.target.value)} />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Booked price (₱)
        <Input inputMode="decimal" aria-describedby={error ? errorId : undefined} value={price} onChange={(e) => setPrice(e.target.value)} />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Tracking link (optional)
        <Input maxLength={500} value={shareLink} onChange={(e) => setShareLink(e.target.value)} />
      </label>
      {error && (
        <p id={errorId} className="text-xs text-destructive" role="alert">
          {error}
        </p>
      )}
      <div>
        <Button type="button" variant="outline" size="sm" disabled={pending} onClick={submit}>
          Record Courier Booking
        </Button>
      </div>
      <ConfirmDialog
        open={ready !== null}
        onOpenChange={(o) => !o && setReady(null)}
        title={`Record Lalamove booking ${ready?.trackingRef ?? ""} at ₱${ready?.price ?? ""}?`}
        confirmLabel="Record Booking"
        cancelLabel="Not Yet"
        pending={pending}
        onConfirm={() => ready && record(ready)}
      >
        The booked price is deducted from the supplier&apos;s payout for this order. If it is higher than what the buyer paid for
        delivery, the supplier absorbs the difference; if it is lower, a refund of the difference to the buyer is created. This cannot
        be undone here.
      </ConfirmDialog>
    </div>
  );
}

function ReasonForm({
  title,
  help,
  button,
  success,
  consequence,
  act,
}: {
  title: string;
  help: string;
  button: string;
  success: string;
  /** What the action changes, shown in the confirmation. */
  consequence: string;
  act: (reason: string) => Promise<ActionResult>;
}) {
  const { run, pending } = useServerAction();
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const errorId = useId();
  const [ready, setReady] = useState<string | null>(null);

  function submit() {
    const parsed = reasonSchema.safeParse(reason);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Give a reason");
      return;
    }
    setError(null);
    setReady(parsed.data);
  }

  return (
    <div className="mt-4 flex flex-col gap-2 border-t pt-3">
      <h3 className="text-sm font-medium">{title}</h3>
      <p className="text-sm text-muted-foreground">{help}</p>
      <Textarea
        aria-label={`Reason: ${title}`}
        aria-describedby={error ? errorId : undefined}
        maxLength={500}
        value={reason}
        aria-invalid={error !== null}
        onChange={(e) => setReason(e.target.value)}
      />
      {error && (
        <p id={errorId} className="text-xs text-destructive" role="alert">
          {error}
        </p>
      )}
      <div>
        <Button type="button" variant="outline" size="sm" disabled={pending} onClick={submit}>
          {button}
        </Button>
      </div>
      <ConfirmDialog
        open={ready !== null}
        onOpenChange={(o) => !o && setReady(null)}
        title={`${button}?`}
        confirmLabel={button}
        cancelLabel="Not Yet"
        pending={pending}
        onConfirm={() => ready && run(() => act(ready), success, () => setReason(""))}
      >
        {consequence} This cannot be undone here.
      </ConfirmDialog>
    </div>
  );
}

/** Support-only courier controls. The server checks the role and the booking state again. */
export function CourierSupportForms({ orderId, canRelease,
  canVoid,
  canRecord,
  canDeliver,
}: {
  orderId: string;
  canRelease: boolean;
  canVoid: boolean;
  canRecord: boolean;
  canDeliver: boolean;
}) {
  return (
    <>
      {canRelease && (
        <ReasonForm
          title="Release Booking Claim"
          help="Only after checking the Lalamove dashboard that no booking exists for this order."
          button="Release Booking Claim"
          success="Booking claim released"
          consequence="The supplier can book a courier for this order again. Do this only if no booking exists in the Lalamove dashboard, or the order may be booked twice."
          act={(reason) => adminReleaseCourierBooking(orderId, reason)}
        />
      )}
      {canRecord && <RecordBookingForm orderId={orderId} />}
      {canVoid && (
        <ReasonForm
          title="Void Courier Booking"
          help="Marks the booking as voided so the supplier can book again. Cancel it in the Lalamove dashboard too."
          button="Void Courier Booking"
          success="Courier booking voided"
          consequence="The booking is marked void and reversed, so the supplier can book again. Cancel it in the Lalamove dashboard too."
          act={(reason) => adminVoidShipment(orderId, reason)}
        />
      )}
      {canDeliver && (
        <ReasonForm
          title="Mark Delivered"
          help="Use this only when the courier's own dashboard shows the parcel delivered and this order is still not delivered here. It starts the supplier's payout hold and the buyer's report windows."
          button="Mark Delivered"
          success="Order marked delivered"
          consequence="The order becomes delivered: the supplier's payout hold and the buyer's report windows start now."
          act={(reason) => adminMarkDelivered(orderId, reason)}
        />
      )}
    </>
  );
}
