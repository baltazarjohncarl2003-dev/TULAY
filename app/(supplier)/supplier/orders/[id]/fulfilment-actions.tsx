"use client";

import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { ConfirmButton } from "@/components/confirm-button";
import { Field, NativeSelect, useServerAction, useServerForm } from "@/components/form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { bookShipment, markDelivered, markShipped, recordManualShipment, reportShipmentUpdate, startProduction } from "@/lib/actions/delivery";
import { php } from "@/lib/format";
import { COURIERS, MANUAL_CARRIERS } from "@/lib/shipping/couriers";
import type { CarrierName } from "@/lib/shipping/types";
import type { Order } from "@/lib/types";
import { manualShipmentSchema } from "@/lib/validation/forms";

/** Courier and tracking number the supplier enters for its own courier. The database checks the order step. */
function ManualShipmentForm({ orderId }: { orderId: string }) {
  const [carrier, setCarrier] = useState<string>("");
  const { errors, onSubmit, pending } = useServerForm(
    manualShipmentSchema,
    (raw) => recordManualShipment(orderId, raw),
    "Tracking saved",
  );
  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4 sm:grid-cols-2">
      <Field label="Courier" name="carrier" errors={errors}>
        <NativeSelect id="carrier" name="carrier" value={carrier} onChange={(e) => setCarrier(e.target.value)}>
          <option value="">Choose a courier</option>
          {MANUAL_CARRIERS.map((id) => (
            <option key={id} value={id}>
              {COURIERS[id].label}
            </option>
          ))}
        </NativeSelect>
      </Field>
      {carrier === "other" && (
        <Field label="Courier name" name="carrierName" errors={errors}>
          <Input id="carrierName" name="carrierName" maxLength={60} />
        </Field>
      )}
      <Field label="Tracking number" name="trackingRef" errors={errors} className="sm:col-span-2">
        <Input id="trackingRef" name="trackingRef" maxLength={100} />
      </Field>
      <div className="sm:col-span-2">
        <Button type="submit" disabled={pending}>
          Save Tracking
        </Button>
      </div>
    </form>
  );
}

/** Shows only the next valid step. The database checks every step again; this only picks the button. */
/** bookWith: the configured courier that can book from BUYSON (null = manual tracking only). */
export function FulfilmentActions({ order, bookWith = null }: { order: Omit<Order, "buyer">; bookWith?: CarrierName | null }) {
  const { run, pending } = useServerAction();
  const id = order.id;
  const paid = order.status === "paid" || order.status === "confirmed";
  const ready = order.status === "in_production" || (paid && !order.custom);
  // Stock (non-custom) orders skip production and go straight to shipping.
  const canStart = paid && order.custom && order.proofApprovedAt !== null;
  const courier = order.fulfilmentMode === "courier";
  const pickup = order.fulfilmentMode === "buyer_pickup";

  if (courier && order.shipment) {
    if (order.shipment.manual) {
      if (order.status !== "shipped") return null;
      if (order.deliveryClaimedAt) return <p className="text-sm text-muted-foreground">Waiting for the buyer to confirm.</p>;
      return (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" disabled={pending} onClick={() => run(() => reportShipmentUpdate(id, "in_transit"), "Status updated")}>
              In Transit
            </Button>
            <Button
              variant="outline"
              disabled={pending}
              onClick={() => run(() => reportShipmentUpdate(id, "out_for_delivery"), "Status updated")}
            >
              Out for Delivery
            </Button>
            <Button
              variant="outline"
              disabled={pending}
              onClick={() => run(() => reportShipmentUpdate(id, "failed_attempt"), "Status updated")}
            >
              Delivery Failed
            </Button>
            <MarkDelivered orderRef={order.ref} pending={pending} onConfirm={() => run(() => markDelivered(id), "Marked delivered")} />
          </div>
          <p className="text-sm text-muted-foreground">If the parcel comes back to you, contact BUYSON support to record the return.</p>
        </div>
      );
    }
    // The fake courier page stands in for tracking updates locally; a real courier sends webhooks.
    return (
      <div className="flex flex-wrap gap-4">
        <a href={`/ship/waybills?ids=${id}`} target="_blank" rel="noopener" className="text-sm font-medium text-primary underline">
          Print Waybill
        </a>
        {order.shipment.carrier === "fake" && (
          <Link href={`/ship/fake/${order.shipment.trackingRef}`} className="text-sm font-medium text-primary underline">
            Open the test courier page
          </Link>
        )}
      </div>
    );
  }

  if (canStart) {
    return (
      <Button disabled={pending} onClick={() => run(() => startProduction(id), "Production started")}>
        Start Production
      </Button>
    );
  }

  if (courier) {
    if (!ready) return null;
    const courierName = bookWith === "ninjavan" ? "Ninja Van" : bookWith === "lalamove" ? "Lalamove" : "test courier";
    // BUYSON's courier first (the usual path); the seller's own courier second.
    return (
      <div className="flex flex-col gap-4">
        {bookWith &&
          (order.shippingDueCentavos > 0 ? (
            // Checking again books the pickup at once when nothing more is due, so it asks first like a booking.
            <ConfirmButton
              label="Check Delivery Price Again"
              title={`Check the delivery price for ${order.ref} again?`}
              confirmLabel="Check Price"
              cancelLabel="Not Yet"
              variant="outline"
              pending={pending}
              disabled={order.courierBookingClaimedAt !== null}
              onConfirm={() => run(() => bookShipment(id), "Delivery price checked. The order shows the result.")}
            >
              BUYSON gets a new courier price. If the buyer owes nothing more, the pickup is booked right away; if the price is still
              higher, the buyer is asked again to pay the difference.
            </ConfirmButton>
          ) : (
            <div className="flex flex-col gap-2">
              <ConfirmButton
                label={`Book ${courierName === "test courier" ? "Test Courier" : courierName} Pickup`}
                title={`Book a ${courierName} pickup for ${order.ref}?`}
                confirmLabel="Book Pickup"
                cancelLabel="Not Yet"
                pending={pending}
                disabled={order.courierBookingClaimedAt !== null}
                onConfirm={() => run(() => bookShipment(id), "Courier pickup booked")}
              >
                <p>BUYSON books the pickup on its courier account now. A booking cannot be undone from this page.</p>
                <p className="mt-2">
                  The delivery is priced again at booking: if the price went up, the buyer is asked to pay the difference first and the
                  pickup is not booked yet; if it went down, the buyer gets the difference back. A rise too small to ask the buyer for comes
                  out of your payout.
                </p>
              </ConfirmButton>
              {order.courierBookingClaimedAt !== null && (
                <p className="text-sm text-muted-foreground">A booking is in progress. If it does not finish, contact BUYSON support.</p>
              )}
            </div>
          ))}
        <div>
          <h3 className="mb-3 font-semibold">{bookWith ? "Or Use Your Own Courier" : "Enter Courier and Tracking Number"}</h3>
          <ManualShipmentForm orderId={id} />
        </div>
      </div>
    );
  }

  if (ready) {
    return (
      <Button
        disabled={pending}
        onClick={() => run(() => markShipped(id), pickup ? "Marked ready for pickup" : "Marked as handed over")}
      >
        {pickup ? "Mark Ready for Pickup" : "Mark as Handed Over"}
      </Button>
    );
  }

  if (order.status === "shipped") {
    if (order.deliveryClaimedAt) {
      return <p className="text-sm text-muted-foreground">Waiting for the buyer to confirm.</p>;
    }
    return pickup ? (
      <Button disabled={pending} onClick={() => run(() => markDelivered(id), "Marked picked up")}>
        Mark Picked Up
      </Button>
    ) : (
      <MarkDelivered orderRef={order.ref} pending={pending} onConfirm={() => run(() => markDelivered(id), "Marked delivered")} />
    );
  }

  return null;
}

/** Delivery starts the payout countdown and the buyer's problem-report window, so it asks first. */
function MarkDelivered({ orderRef, pending, onConfirm }: { orderRef: string; pending: boolean; onConfirm: () => void }) {
  return (
    <ConfirmButton
      label="Mark Delivered"
      title={`Mark ${orderRef} as delivered?`}
      confirmLabel="Mark Delivered"
      cancelLabel="Not Yet"
      pending={pending}
      onConfirm={onConfirm}
    >
      Do this only when the buyer has the goods. The buyer is asked to confirm. Your payout countdown and the buyer&apos;s time to
      report a problem start when they confirm, or automatically if they do not answer within the confirmation period.
    </ConfirmButton>
  );
}

/** What the supplier hands the courier: ship-to address, amount to collect, and the order ref to write on the parcel. Display only. */
export function HandoverCard({ order }: { order: Omit<Order, "buyer"> }) {
  const shipTo = order.shipTo;
  const address = shipTo
    ? [shipTo.recipient, shipTo.phone, shipTo.line1, shipTo.line2, shipTo.barangay, shipTo.city, shipTo.province, shipTo.postalCode]
        .filter(Boolean)
        .join(", ")
    : "";
  const cod = order.paymentOption === "cod";

  async function copyAddress() {
    try {
      await navigator.clipboard.writeText(address);
      toast.success("Address copied");
    } catch {
      toast.error("Could not copy. Select the address and copy it by hand.");
    }
  }

  return (
    <section className="mb-6 rounded-lg border bg-card p-4">
      <h2 className="mb-3 font-semibold">Courier Handover</h2>
      <div className="flex flex-col gap-4 text-sm">
        <div className="flex flex-col gap-1">
          <p className="text-muted-foreground">Ship to</p>
          <p>{address || "No delivery address on this order."}</p>
          {address && (
            <Button variant="outline" size="sm" className="mt-1 self-start" onClick={copyAddress}>
              Copy Address
            </Button>
          )}
        </div>
        <div className="flex flex-col gap-1">
          <p className="text-muted-foreground">Collect on delivery</p>
          {cod ? (
            <p className="text-title tabular-nums">{php(order.shipment?.codAmountCentavos ?? order.totalCentavos - order.paidOnlineCentavos)}</p>
          ) : (
            <p>Nothing to collect (paid online)</p>
          )}
        </div>
        <p>
          Write on the parcel: <strong>{order.ref}</strong>
        </p>
      </div>
    </section>
  );
}
