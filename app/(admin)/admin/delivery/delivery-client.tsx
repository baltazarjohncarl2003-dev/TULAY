"use client";

import { useState } from "react";
import { EmptyState, StatusPill } from "@/components/common";
import { ConfirmDialog } from "@/components/confirm-button";
import { Field, useServerAction, useServerForm } from "@/components/form";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { VehicleRow } from "@/lib/data/delivery";
import { deleteCourierVehicle, saveCourierVehicle, saveDeliveryRate } from "@/lib/actions/admin";
import { centavosToInput, php } from "@/lib/format";
import { courierVehicleSchema, deliveryRateSchema } from "@/lib/validation/forms";

// Display only: grams are whole numbers, so grams / 1000 prints exactly ("0.02", "1000").
const kg = (grams: number) => String(grams / 1000);

export function DeliveryClient({ vehicles }: { vehicles: VehicleRow[] }) {
  // "new" opens an empty vehicle form; a row opens it prefilled.
  const [vehicleForm, setVehicleForm] = useState<VehicleRow | "new" | null>(null);
  const [rateFor, setRateFor] = useState<VehicleRow | null>(null);
  const [deleting, setDeleting] = useState<VehicleRow | null>(null);
  const { run, pending: removing } = useServerAction();
  const editing = vehicleForm === "new" ? null : vehicleForm;

  return (
    <div className="flex flex-col gap-4">
      <div>
        <Button onClick={() => setVehicleForm("new")}>Add Vehicle</Button>
      </div>

      {vehicles.length === 0 ? (
        <EmptyState title="No Vehicles">
          <p>No vehicles yet. Add Lalamove&apos;s vehicles (motorcycle up to the largest truck) so delivery prices can follow the load.</p>
        </EmptyState>
      ) : (
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Vehicle</TableHead>
                <TableHead>Max Load</TableHead>
                <TableHead>Space</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Rate</TableHead>
                <TableHead>
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {vehicles.map((v) => (
                <TableRow key={v.key}>
                  <TableCell>
                    <div className="flex flex-col">
                      <span>{v.description}</span>
                      <span className="font-mono text-xs text-muted-foreground">{v.key}</span>
                    </div>
                  </TableCell>
                  <TableCell>{(v.maxLoadGrams / 1000).toLocaleString("en-PH", { maximumFractionDigits: 3 })} kg</TableCell>
                  <TableCell>{v.dimsCm ? `${v.dimsCm.join(" × ")} cm` : "Weight only"}</TableCell>
                  <TableCell>
                    <div className="flex flex-col gap-1">
                      <StatusPill status={v.enabled ? "active" : "paused"} label={v.enabled ? "Enabled" : "Disabled"} />
                      <span className="text-xs text-muted-foreground">{v.source === "lalamove" ? "From Lalamove" : "Typed by admin"}</span>
                    </div>
                  </TableCell>
                  <TableCell>
                    {v.rate ? (
                      <div className="flex flex-col text-xs">
                        <span>Base fare {php(v.rate.baseFareCentavos)}</span>
                        <span>{php(v.rate.perKmCentavos)} per km</span>
                        <span>{v.rate.includedKm} km included</span>
                      </div>
                    ) : (
                      <span className="text-amber-800 dark:text-amber-300">No rate yet</span>
                    )}
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap justify-end gap-2">
                      <Button size="sm" variant="outline" onClick={() => setVehicleForm(v)}>
                        Edit Vehicle<span className="sr-only">: {v.description}</span>
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => setRateFor(v)}>
                        Edit Rate<span className="sr-only">: {v.description}</span>
                      </Button>
                      <Button size="sm" variant="outline" disabled={removing} onClick={() => setDeleting(v)}>
                        Delete<span className="sr-only">: {v.description}</span>
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      <Dialog open={vehicleForm !== null} onOpenChange={(open) => !open && setVehicleForm(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing ? `Edit ${editing.description}` : "Add Vehicle"}</DialogTitle>
            <DialogDescription>Limits from Lalamove&apos;s vehicle list. Leave all three sides empty to check weight only.</DialogDescription>
          </DialogHeader>
          {vehicleForm !== null && <VehicleForm key={editing?.key ?? "new"} vehicle={editing} onDone={() => setVehicleForm(null)} />}
        </DialogContent>
      </Dialog>

      <Dialog open={rateFor !== null} onOpenChange={(open) => !open && setRateFor(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Rate for {rateFor?.description}</DialogTitle>
            <DialogDescription>Estimate = base fare + per km × the kilometres beyond the included ones.</DialogDescription>
          </DialogHeader>
          {rateFor && <RateForm key={rateFor.key} vehicle={rateFor} onDone={() => setRateFor(null)} />}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
        title="Delete Vehicle?"
        confirmLabel="Delete"
        destructive
        pending={removing}
        onConfirm={() => {
          if (deleting) run(() => deleteCourierVehicle(deleting.key), "Vehicle deleted");
        }}
      >
        <p>Delete {deleting?.description}? Its rate goes too. Delivery estimates stop using it.</p>
      </ConfirmDialog>
    </div>
  );
}

function VehicleForm({ vehicle, onDone }: { vehicle: VehicleRow | null; onDone: () => void }) {
  const { errors, onSubmit, pending } = useServerForm(courierVehicleSchema, saveCourierVehicle, "Vehicle saved", onDone);
  const dims = vehicle?.dimsCm;
  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4 sm:grid-cols-2">
      <Field label="Lalamove vehicle key" name="key" errors={errors} hint={vehicle ? "The key cannot change." : "Like MOTORCYCLE or TRUCK330."}>
        <Input id="key" name="key" defaultValue={vehicle?.key} readOnly={vehicle !== null} maxLength={40} className="font-mono" />
      </Field>
      <Field label="Description" name="description" errors={errors}>
        <Input id="description" name="description" defaultValue={vehicle?.description} maxLength={100} />
      </Field>
      <Field label="Max load (kg)" name="maxLoadKg" errors={errors}>
        <Input id="maxLoadKg" name="maxLoadKg" inputMode="decimal" defaultValue={vehicle ? kg(vehicle.maxLoadGrams) : undefined} />
      </Field>
      <div className="hidden sm:block" />
      <Field label="Length (cm)" name="lengthCm" errors={errors}>
        <Input id="lengthCm" name="lengthCm" inputMode="numeric" defaultValue={dims?.[0]} />
      </Field>
      <Field label="Width (cm)" name="widthCm" errors={errors}>
        <Input id="widthCm" name="widthCm" inputMode="numeric" defaultValue={dims?.[1]} />
      </Field>
      <Field label="Height (cm)" name="heightCm" errors={errors}>
        <Input id="heightCm" name="heightCm" inputMode="numeric" defaultValue={dims?.[2]} />
      </Field>
      <label className="flex items-center gap-2 text-sm sm:col-span-2">
        <input type="checkbox" name="enabled" defaultChecked={vehicle?.enabled ?? true} className="size-4" />
        Enabled (delivery estimates may use it)
      </label>
      <DialogFooter className="sm:col-span-2">
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" disabled={pending}>
          Save Vehicle
        </Button>
      </DialogFooter>
    </form>
  );
}

function RateForm({ vehicle, onDone }: { vehicle: VehicleRow; onDone: () => void }) {
  const { errors, onSubmit, pending } = useServerForm(deliveryRateSchema, saveDeliveryRate, "Rate saved", onDone);
  const rate = vehicle.rate;
  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      <input type="hidden" name="vehicleKey" value={vehicle.key} />
      <Field label="Base fare (₱)" name="baseFare" errors={errors}>
        <Input id="baseFare" name="baseFare" inputMode="decimal" placeholder="0.00" defaultValue={centavosToInput(rate?.baseFareCentavos)} />
      </Field>
      <Field label="Per km (₱)" name="perKm" errors={errors}>
        <Input id="perKm" name="perKm" inputMode="decimal" placeholder="0.00" defaultValue={centavosToInput(rate?.perKmCentavos)} />
      </Field>
      <Field label="Included km" name="includedKm" errors={errors} hint="Kilometres the base fare covers, 0 to 1000.">
        <Input id="includedKm" name="includedKm" inputMode="numeric" defaultValue={rate?.includedKm ?? 0} />
      </Field>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" disabled={pending}>
          Save Rate
        </Button>
      </DialogFooter>
    </form>
  );
}
