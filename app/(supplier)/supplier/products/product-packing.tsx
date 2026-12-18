"use client";

import { Field, useServerForm } from "@/components/form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { saveProductPacking } from "@/lib/actions/catalog";
import { unitWord } from "@/lib/format";
import type { Product } from "@/lib/types";
import { packingSchema } from "@/lib/validation/forms";

export function ProductPacking({ product, canList }: { product: Product; canList: boolean }) {
  const p = product.packing;
  const { errors, onSubmit, pending } = useServerForm(
    packingSchema,
    (raw: Record<string, unknown>) => saveProductPacking(product.id, raw),
    "Packing saved",
  );
  const [l, w, h] = p?.dimsCm ?? [];
  // Uncontrolled inputs: the key reloads their defaults after a save refreshes the page.
  const key = `${p?.units}:${p?.weightGrams}:${p?.dimsCm?.join("x")}:${p?.byCourier}`;
  // Each listing row has its own form, so ids carry the listing id.
  const fid = (name: string) => `${name}-${product.id}`;

  return (
    <section className="flex flex-col gap-4 rounded-lg border p-4">
      <h3 className="font-medium">Delivery Packing</h3>
      <p className="text-xs text-muted-foreground">
        BUYSON picks the courier vehicle from this. Without it, delivery prices are rough estimates.
      </p>
      <form key={key} onSubmit={onSubmit} noValidate>
        {/* A disabled fieldset makes every control read-only for a listing the supplier cannot edit. */}
        <fieldset disabled={!canList || pending} className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Units per carton"
            name="packUnits"
            id={fid("packUnits")}
            errors={errors}
            hint={`How many ${unitWord(2, product.unit)} go in one carton or bag.`}
          >
            <Input name="packUnits" type="number" min={1} step={1} id={fid("packUnits")} defaultValue={p?.units ?? 1} />
          </Field>

          <Field label="Carton weight (kg)" name="packWeightKg" id={fid("packWeightKg")} errors={errors} hint="The full carton, packaging included.">
            <Input
              name="packWeightKg"
              inputMode="decimal"
              placeholder="0.000"
              id={fid("packWeightKg")}
              defaultValue={p?.weightGrams == null ? "" : String(p.weightGrams / 1000)}
            />
          </Field>

          <div className="flex flex-col gap-1.5 sm:col-span-2">
            <span className="text-sm font-medium">Carton size (cm)</span>
            <div className="grid grid-cols-3 gap-2">
              <Field label="Length" name="packLengthCm" id={fid("packLengthCm")} errors={errors}>
                <Input name="packLengthCm" type="number" min={1} step={1} id={fid("packLengthCm")} defaultValue={l ?? ""} />
              </Field>
              <Field label="Width" name="packWidthCm" id={fid("packWidthCm")} errors={errors}>
                <Input name="packWidthCm" type="number" min={1} step={1} id={fid("packWidthCm")} defaultValue={w ?? ""} />
              </Field>
              <Field label="Height" name="packHeightCm" id={fid("packHeightCm")} errors={errors}>
                <Input name="packHeightCm" type="number" min={1} step={1} id={fid("packHeightCm")} defaultValue={h ?? ""} />
              </Field>
            </div>
            <p className="text-xs text-muted-foreground">All three, or leave blank.</p>
          </div>

          <div className="flex flex-col gap-1 text-sm sm:col-span-2">
            <label className="flex items-start gap-2">
              <input
                type="checkbox"
                name="shipsByCourier"
                defaultChecked={p?.byCourier ?? true}
                className="mt-0.5 size-4 accent-primary"
              />
              Ships by courier
            </label>
            <p className="text-xs text-muted-foreground">
              Untick for goods no courier vehicle can take (lumber, steel); buyers then ask you for a delivery quote.
            </p>
          </div>

          <div className="sm:col-span-2">
            <Button type="submit" size="sm">
              Save Packing
            </Button>
          </div>
        </fieldset>
      </form>
    </section>
  );
}
