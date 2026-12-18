"use client";

import { useState } from "react";
import Link from "next/link";
import { Field, NativeSelect, useServerAction, useServerForm } from "@/components/form";
import { LocationPicker } from "@/components/location-picker";
import type { Vehicle } from "@/lib/shipping/types";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { setPickupAddress } from "@/lib/actions/delivery";
import { savePickupSettings } from "@/lib/actions/supplier";
import type { PickupSettings } from "@/lib/data/supplier";
import type { Address } from "@/lib/types";
import { pickupSettingsSchema } from "@/lib/validation/forms";

const MANAGE_HREF = "/supplier/addresses?next=%2Fsupplier%2Fprofile";

export function NinjaVanCard({
  pickup,
  vehicles,
  addresses,
}: {
  pickup: PickupSettings | null;
  vehicles: Vehicle[];
  addresses: Address[];
}) {
  const { errors, onSubmit, pending } = useServerForm(pickupSettingsSchema, savePickupSettings, "Pickup settings saved");
  const choose = useServerAction();
  const current = addresses.find((a) => a.id === pickup?.address_id) ?? null;
  // listMyAddresses puts the default address first.
  const [chosenId, setChosenId] = useState(current?.id ?? addresses[0]?.id ?? "");

  return (
    <div className="flex flex-col gap-6">
      <p className="text-sm">
        Courier orders are booked on BUYSON&apos;s Lalamove account. The driver picks up at your map pin, so keep the address, pin and vehicle current.
      </p>

      <section aria-labelledby="pickup-book-heading" className="flex flex-col gap-3">
        <p id="pickup-book-heading" className="text-sm font-medium">
          Pickup Address From Your Address Book
        </p>
        {addresses.length === 0 ? (
          <div className="flex flex-col items-start gap-2 text-sm text-muted-foreground">
            <p>Add your warehouse or store address in My Addresses, then choose it here.</p>
            <Link href={MANAGE_HREF} className={buttonVariants({ variant: "outline", size: "sm" })}>
              Add Address
            </Link>
          </div>
        ) : (
          <>
            {current && (
              <div className="flex flex-col gap-1 rounded-lg border p-3 text-sm">
                <p className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold">{current.recipient}</span>
                  <span className="text-muted-foreground">| {current.phone}</span>
                  {current.label && <Badge variant="outline">{current.label}</Badge>}
                </p>
                <p className="text-muted-foreground">
                  {[current.line1, current.line2, current.barangay, current.city, current.province, current.postalCode]
                    .filter(Boolean)
                    .join(", ")}
                </p>
                <p className="text-muted-foreground">
                  Couriers collect your orders here. Edit it in My Addresses and the pickup address follows.
                </p>
                <Link href={MANAGE_HREF} className="w-fit text-primary underline">
                  Manage Addresses
                </Link>
              </div>
            )}
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
              <Field label="Address" name="pickupAddressId" className="sm:flex-1">
                <NativeSelect id="pickupAddressId" value={chosenId} onChange={(e) => setChosenId(e.target.value)}>
                  {addresses.map((a) => (
                    <option key={a.id} value={a.id}>
                      {[a.label, a.recipient, a.city].filter(Boolean).join(" · ")}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
              <Button
                type="button"
                disabled={choose.pending || !chosenId}
                onClick={() => choose.run(() => setPickupAddress(chosenId), "Pickup address updated")}
              >
                Use This Address
              </Button>
            </div>
          </>
        )}
      </section>

      {/* Remount when the pickup row changes (e.g. chosen from the book) so these uncontrolled fields never resave stale values. */}
      <form key={pickup?.updated_at ?? "new"} onSubmit={onSubmit} noValidate className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1 sm:col-span-2">
          <p className="text-sm font-medium">Or Type the Pickup Address</p>
          <p className="text-sm text-muted-foreground">Saving this form replaces the address you chose from your address book.</p>
        </div>
        <Field label="Sender name" name="senderName" errors={errors}>
          <Input id="senderName" name="senderName" maxLength={100} defaultValue={pickup?.sender_name ?? ""} />
        </Field>
        <Field label="Phone" name="phone" errors={errors}>
          <Input id="phone" name="phone" inputMode="tel" placeholder="09XXXXXXXXX" defaultValue={pickup?.phone ?? ""} />
        </Field>
        <Field label="Street address" name="line1" errors={errors}>
          <Input id="line1" name="line1" maxLength={200} defaultValue={pickup?.line1 ?? ""} />
        </Field>
        <Field label="Building, unit (optional)" name="line2" errors={errors}>
          <Input id="line2" name="line2" maxLength={200} defaultValue={pickup?.line2 ?? ""} />
        </Field>
        <Field label="Barangay (optional)" name="barangay" errors={errors}>
          <Input id="barangay" name="barangay" maxLength={100} defaultValue={pickup?.barangay ?? ""} />
        </Field>
        {/* Field ids come from `name`; the Store Profile form above already uses city/province, so these get their own ids. */}
        <Field label="City" name="pickupCity" errors={{ pickupCity: errors.city }}>
          <Input id="pickupCity" name="city" maxLength={100} defaultValue={pickup?.city ?? ""} />
        </Field>
        <Field label="Province" name="pickupProvince" errors={{ pickupProvince: errors.province }}>
          <Input id="pickupProvince" name="province" maxLength={100} defaultValue={pickup?.province ?? ""} />
        </Field>
        <Field label="Postal code (optional)" name="postalCode" errors={errors}>
          <Input id="postalCode" name="postalCode" inputMode="numeric" maxLength={4} defaultValue={pickup?.postal_code ?? ""} />
        </Field>
        <Field label="Usual parcel weight (kg)" name="parcelWeightKg" errors={errors}>
          <Input
            id="parcelWeightKg"
            name="parcelWeightKg"
            inputMode="decimal"
            defaultValue={pickup ? String(pickup.parcel_weight_grams / 1000) : "1"}
          />
        </Field>
        <div className="sm:col-span-2">
          <LocationPicker
            defaultValue={pickup?.lat != null && pickup?.lng != null ? { lat: pickup.lat, lng: pickup.lng } : null}
            errors={errors}
          />
        </div>
        {vehicles.length > 0 ? (
          <Field label="Delivery vehicle" name="serviceType" errors={errors}>
            <NativeSelect id="serviceType" name="serviceType" defaultValue={pickup?.lalamove_service_type ?? ""}>
              <option value="">Choose a vehicle</option>
              {vehicles.map((v) => (
                <option key={v.key} value={v.key}>
                  {v.description}
                  {v.loadKg != null ? ` (up to ${v.loadKg} kg)` : ""}
                </option>
              ))}
            </NativeSelect>
          </Field>
        ) : (
          <>
            <input type="hidden" name="serviceType" value={pickup?.lalamove_service_type ?? ""} />
            <p className="text-sm text-muted-foreground sm:col-span-2">
              Vehicle choices load from Lalamove once it is connected.
            </p>
          </>
        )}
        <div className="flex items-end sm:col-span-2">
          <Button type="submit" disabled={pending}>
            Save Pickup Settings
          </Button>
        </div>
      </form>
    </div>
  );
}
