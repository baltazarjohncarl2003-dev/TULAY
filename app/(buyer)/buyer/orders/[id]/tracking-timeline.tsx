"use client";

import { useState } from "react";
import { StatusPill } from "@/components/common";
import { Button } from "@/components/ui/button";
import { dateTime } from "@/lib/format";
import type { ShipmentStatus } from "@/lib/types";

/** One spelling for shipment statuses in the pill, the steps and the event list (docs/ui-audit/terminology.md). */
const SHIPMENT_LABEL: Record<ShipmentStatus, string> = {
  booked: "Booked",
  picked_up: "Picked up",
  in_transit: "In Transit",
  out_for_delivery: "Out for delivery",
  delivered: "Delivered",
  failed_attempt: "Failed attempt",
  returned: "Returned to supplier",
};

const STEPS: ShipmentStatus[] = ["booked", "picked_up", "in_transit", "out_for_delivery", "delivered"];

/** Position in STEPS; -1 for statuses that are not a step (failed_attempt, returned). */
const rank = (s: ShipmentStatus) => STEPS.indexOf(s);

export function ShipmentStatusPill({ status }: { status: ShipmentStatus }) {
  return <StatusPill status={status} label={SHIPMENT_LABEL[status]} />;
}

/**
 * Fixed delivery steps (progress only), then each courier event once with its time and note.
 * A step is done when it or a later step has been reached.
 */
export function TrackingTimeline({
  status,
  events,
}: {
  status: ShipmentStatus;
  events: { status: ShipmentStatus; note: string; occurredAt: string }[];
}) {
  const reached = [status, ...events.map((e) => e.status)];
  return (
    <>
      <ol className="flex flex-col gap-2 border-t pt-3">
        {STEPS.map((step, i) => {
          const done = reached.some((s) => rank(s) >= i);
          return (
            <li key={step} className={`flex items-center gap-2 ${done ? "" : "text-muted-foreground"}`}>
              <span
                aria-hidden
                className={`size-2.5 rounded-full ${done ? "bg-primary" : "border border-muted-foreground"}`}
              />
              {SHIPMENT_LABEL[step]}
              <span className="sr-only">{done ? "(done)" : "(not yet)"}</span>
            </li>
          );
        })}
      </ol>
      {events.length > 0 && (
        <ol className="flex flex-col gap-3 border-t pt-3">
          {events.map((e, i) => (
            <li key={`${e.occurredAt}-${i}`} className="flex flex-col gap-0.5">
              <div className="flex items-center justify-between gap-2">
                {SHIPMENT_LABEL[e.status]}
                <span className="text-xs text-muted-foreground">{dateTime(e.occurredAt)}</span>
              </div>
              {e.note && <span className="text-muted-foreground">{e.note}</span>}
            </li>
          ))}
        </ol>
      )}
    </>
  );
}

export function CopyTrackingNumber({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      variant="outline"
      size="sm"
      onClick={() => navigator.clipboard.writeText(value).then(() => setCopied(true), () => setCopied(false))}
    >
      {copied ? "Copied" : "Copy Tracking Number"}
    </Button>
  );
}
