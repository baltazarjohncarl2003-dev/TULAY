"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { EmptyState, PageHeader } from "@/components/common";
import { Field, NativeSelect, useServerAction, useServerForm } from "@/components/form";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { LocationPicker } from "@/components/location-picker";
import { Input } from "@/components/ui/input";
import { deleteAddress, saveAddress, setDefaultAddress, setPickupAddress } from "@/lib/actions/delivery";
import type { Address } from "@/lib/types";
import { addressSchema } from "@/lib/validation/forms";

const LABEL_CHIPS = ["Home", "Work", "Warehouse", "Office", "Store"];

/** One line of the address; empty parts are skipped. */
function addressLine(a: Address) {
  return [a.line1, a.line2, a.barangay, a.city, a.province, a.postalCode].filter(Boolean).join(", ");
}

export function AddressBook({
  addresses,
  provinces,
  isVerifiedSupplier,
  pickupAddressId,
  backHref,
}: {
  addresses: Address[];
  provinces: string[];
  isVerifiedSupplier: boolean;
  pickupAddressId: string | null;
  /** Checkout and other pages pass ?next= so the buyer can return. */
  backHref: string | null;
}) {
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [label, setLabel] = useState("");
  const editing = addresses.find((a) => a.id === editingId) ?? null;
  // Older free-text provinces are not in the list; keep them selectable so they are not lost.
  const legacyProvince = editing?.province && !provinces.includes(editing.province) ? editing.province : null;
  const row = useServerAction();
  const [deleting, setDeleting] = useState<Address | null>(null);
  // One key per address form; a retried submit reuses it so the database keeps one row.
  const addressKey = useRef<string | null>(null);

  function openForm(a: Address | null) {
    setEditingId(a?.id ?? null);
    setLabel(a?.label ?? "");
    addressKey.current = null;
    setOpen(true);
  }

  const { errors, onSubmit, pending } = useServerForm(
    addressSchema,
    (raw) => saveAddress(editingId, raw, (addressKey.current ??= crypto.randomUUID())),
    "Address saved",
    () => setOpen(false),
  );

  // Editing the default, or the first address (the database makes it the default anyway).
  const defaultLocked = editing ? editing.isDefault : addresses.length === 0;
  const addButton = <Button onClick={() => openForm(null)}>Add New Address</Button>;

  return (
    <>
      <PageHeader
        eyebrow="Account"
        title="My Addresses"
        actions={
          <>
            {backHref && (
              <Link href={backHref} className={buttonVariants({ variant: "outline" })}>
                ← Back
              </Link>
            )}
            {addButton}
          </>
        }
      />

      {addresses.length === 0 ? (
        <EmptyState title="No addresses yet">
          <p>Add the address where your orders should be delivered. Suppliers also choose their courier pickup address here.</p>
          {addButton}
        </EmptyState>
      ) : (
        <Card className="py-0">
          <ul aria-label="Saved addresses" className="divide-y">
            {addresses.map((a) => {
              const isPickup = isVerifiedSupplier && a.id === pickupAddressId;
              return (
                <li key={a.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex min-w-0 flex-col gap-1.5 text-sm">
                    <p className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold">{a.recipient}</span>
                      <span aria-hidden className="h-4 border-l" />
                      <span className="text-muted-foreground">{a.phone}</span>
                    </p>
                    <p className="text-muted-foreground">{addressLine(a)}</p>
                    {(a.isDefault || isPickup || a.label) && (
                      <div className="flex flex-wrap gap-1.5">
                        {a.isDefault && (
                          <Badge variant="outline" className="border-primary text-primary">
                            Default
                          </Badge>
                        )}
                        {isPickup && <Badge variant="outline">Pickup Address</Badge>}
                        {a.label && <Badge variant="secondary">{a.label}</Badge>}
                      </div>
                    )}
                    {(a.lat == null || a.lng == null) && (
                      <p className="flex flex-wrap items-center gap-1 text-xs text-amber-700 dark:text-amber-400">
                        No map pin: live delivery prices need one.
                        <Button
                          variant="link"
                          size="xs"
                          className="h-auto px-0"
                          aria-label={`Pin the address for ${a.recipient} on the map`}
                          onClick={() => openForm(a)}
                        >
                          Pin It
                        </Button>
                      </p>
                    )}
                  </div>
                  <div className="flex shrink-0 flex-col gap-2 sm:items-end">
                    <div className="flex flex-wrap gap-1">
                      <Button variant="link" size="sm" onClick={() => openForm(a)} aria-label={`Edit address for ${a.recipient}`}>
                        Edit
                      </Button>
                      {(!a.isDefault || addresses.length === 1) && (
                        <Button
                          variant="link"
                          size="sm"
                          className="text-destructive"
                          disabled={row.pending}
                          aria-label={`Delete address for ${a.recipient}`}
                          onClick={() => setDeleting(a)}
                        >
                          Delete
                        </Button>
                      )}
                      {isVerifiedSupplier && !isPickup && (
                        <Button
                          variant="link"
                          size="sm"
                          disabled={row.pending}
                          aria-label={`Use the address for ${a.recipient} as your pickup address`}
                          onClick={() => row.run(() => setPickupAddress(a.id), "Pickup address updated")}
                        >
                          Use as Pickup
                        </Button>
                      )}
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={a.isDefault || row.pending}
                      aria-label={`Set the address for ${a.recipient} as default`}
                      onClick={() => row.run(() => setDefaultAddress(a.id), "Default address updated")}
                    >
                      Set as Default
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit Address" : "New Address"}</DialogTitle>
          </DialogHeader>
          <form key={editingId ?? "new"} onSubmit={onSubmit} noValidate className="grid gap-4 sm:grid-cols-2">
            <Field label="Full name" name="recipient" errors={errors}>
              <Input id="recipient" name="recipient" autoComplete="name" defaultValue={editing?.recipient ?? ""} />
            </Field>
            <Field label="Phone number" name="phone" errors={errors}>
              <Input id="phone" name="phone" type="tel" placeholder="09XXXXXXXXX" defaultValue={editing?.phone ?? ""} />
            </Field>
            <Field
              label="Province"
              name="province"
              errors={errors}
              hint={legacyProvince ? "Pick from the list so the right courier fee applies." : undefined}
            >
              <NativeSelect id="province" name="province" autoComplete="address-level1" defaultValue={editing?.province ?? ""}>
                <option value="">Choose a province</option>
                {legacyProvince && <option value={legacyProvince}>{legacyProvince}</option>}
                {provinces.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <Field label="City / municipality" name="city" errors={errors}>
              <Input id="city" name="city" autoComplete="address-level2" defaultValue={editing?.city ?? ""} />
            </Field>
            <Field label="Barangay (optional)" name="barangay" errors={errors}>
              <Input id="barangay" name="barangay" defaultValue={editing?.barangay ?? ""} />
            </Field>
            <Field label="Postal code (optional)" name="postalCode" errors={errors}>
              <Input id="postalCode" name="postalCode" inputMode="numeric" maxLength={4} defaultValue={editing?.postalCode ?? ""} />
            </Field>
            <Field label="Street name, building, house no." name="line1" errors={errors} className="sm:col-span-2">
              <Input id="line1" name="line1" autoComplete="address-line1" defaultValue={editing?.line1 ?? ""} />
            </Field>
            <Field label="Unit, floor (optional)" name="line2" errors={errors} className="sm:col-span-2">
              <Input id="line2" name="line2" autoComplete="address-line2" defaultValue={editing?.line2 ?? ""} />
            </Field>
            <div className="flex flex-col gap-2 sm:col-span-2">
              <Field label="Label (optional)" name="label" errors={errors}>
                <Input
                  id="label"
                  name="label"
                  placeholder="e.g. Warehouse"
                  maxLength={40}
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                />
              </Field>
              <div role="group" aria-label="Quick labels" className="flex flex-wrap gap-1.5">
                {LABEL_CHIPS.map((chip) => (
                  <Button
                    key={chip}
                    type="button"
                    size="xs"
                    variant={label === chip ? "default" : "outline"}
                    aria-pressed={label === chip}
                    onClick={() => setLabel(chip)}
                  >
                    {chip}
                  </Button>
                ))}
              </div>
            </div>
            <div className="sm:col-span-2">
              <LocationPicker
                defaultValue={editing?.lat != null && editing?.lng != null ? { lat: editing.lat, lng: editing.lng } : null}
                errors={errors}
                hint="Pin the exact delivery spot. Live Lalamove prices need it."
              />
            </div>
            <div className="flex flex-col gap-2 text-sm sm:col-span-2">
              <label className="flex items-start gap-2">
                <input
                  type="checkbox"
                  name="makeDefault"
                  defaultChecked={defaultLocked}
                  disabled={defaultLocked}
                  className="mt-0.5 size-4 accent-primary"
                />
                Set as default address
              </label>
              {/* A disabled checkbox is not submitted; this keeps the default flag. */}
              {defaultLocked && <input type="hidden" name="makeDefault" value="true" />}
              {isVerifiedSupplier && (
                <label className="flex items-start gap-2">
                  {/* The current pickup address stays the pickup until another one is chosen, so it cannot be unticked. */}
                  <input
                    type="checkbox"
                    name="makePickup"
                    defaultChecked={!!editing && editing.id === pickupAddressId}
                    disabled={!!editing && editing.id === pickupAddressId}
                    className="mt-0.5 size-4 accent-primary"
                  />
                  Set as pickup address (couriers collect your orders here)
                </label>
              )}
            </div>
            <DialogFooter className="sm:col-span-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={pending}>
                Save
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete this address?</DialogTitle>
            <DialogDescription>
              {deleting ? `${deleting.recipient}, ${addressLine(deleting)}` : ""} will be removed from your address book.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleting(null)}>
              Keep it
            </Button>
            <Button
              variant="destructive"
              disabled={row.pending}
              onClick={() => {
                const a = deleting;
                if (!a) return;
                setDeleting(null);
                row.run(() => deleteAddress(a.id), "Address removed");
              }}
            >
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
