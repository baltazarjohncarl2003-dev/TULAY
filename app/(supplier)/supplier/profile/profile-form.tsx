"use client";

import { Field, NativeSelect, useServerForm } from "@/components/form";
import { BUSINESS_TYPE_LABEL } from "@/components/supplier-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { saveStorefrontProfile, submitApplication } from "@/lib/actions/supplier";
import { CATEGORIES, categoryName } from "@/lib/categories";
import type { Category } from "@/lib/types";
import type { SupplierApplication } from "@/lib/data/supplier";
import { storefrontProfileSchema, supplierProfileSchema } from "@/lib/validation/forms";

function categoryLabel(c: Category) {
  return c.parentSlug ? `${categoryName(c.parentSlug)} › ${c.name}` : c.name;
}

export function ProfileForm({ initial }: { initial: SupplierApplication | null }) {
  const verified = initial?.status === "verified";
  const { errors, onSubmit, pending } = useServerForm(
    verified ? storefrontProfileSchema : supplierProfileSchema,
    verified ? saveStorefrontProfile : submitApplication,
    // Saving does not send the application for review: the page says what is still missing (F-SEL-009).
    verified ? "Store profile saved" : initial?.status === "rejected" ? "Application resubmitted" : "Application saved",
  );

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4 rounded-lg border bg-card p-4 sm:grid-cols-2 sm:p-6">
      <Field label="Trading name" name="businessName" errors={errors}>
        <Input id="businessName" name="businessName" maxLength={150} defaultValue={initial?.businessName ?? ""} />
      </Field>

      <Field label="Legal name" name="legalName" errors={errors} hint={verified ? "Contact BUYSON support to update your verified legal name." : undefined}>
        <Input id="legalName" name={verified ? undefined : "legalName"} maxLength={150} defaultValue={initial?.legalName ?? ""} readOnly={verified} />
      </Field>

      <Field label="Main category" name="categorySlug" errors={errors}>
        <NativeSelect id="categorySlug" name="categorySlug" defaultValue={initial?.categorySlug ?? ""}>
          <option value="">Choose</option>
          {CATEGORIES.map((c) => (
            <option key={c.slug} value={c.slug}>
              {categoryLabel(c)}
            </option>
          ))}
        </NativeSelect>
      </Field>

      <Field label="City" name="city" errors={errors}>
        <Input id="city" name="city" maxLength={100} defaultValue={initial?.city ?? ""} />
      </Field>

      <Field label="Province" name="province" errors={errors}>
        <Input id="province" name="province" maxLength={100} defaultValue={initial?.province ?? ""} />
      </Field>

      <Field label="Minimum order quantity" name="moq" errors={errors}>
        <Input id="moq" name="moq" type="number" min={1} defaultValue={initial?.moq ?? ""} />
      </Field>

      <Field label="Typical production lead days" name="leadDays" errors={errors}>
        <Input id="leadDays" name="leadDays" type="number" min={1} defaultValue={initial?.leadDays ?? ""} />
      </Field>

      {verified && (
        <>
          <Field label="Business type" name="businessType" errors={errors}>
            <NativeSelect id="businessType" name="businessType" defaultValue={initial.businessType}>
              {Object.entries(BUSINESS_TYPE_LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </NativeSelect>
          </Field>
          <Field label="Years operating (optional)" name="yearsOperating" errors={errors}>
            <Input id="yearsOperating" name="yearsOperating" type="number" min={0} max={200} defaultValue={initial.yearsOperating ?? ""} />
          </Field>
        </>
      )}

      <Field label="Capabilities and product details" name="description" errors={errors} className="sm:col-span-2">
        <Textarea id="description" name="description" maxLength={1600} defaultValue={initial?.description ?? ""} />
      </Field>

      <div className="flex items-end sm:col-span-2">
        <Button type="submit" disabled={pending}>
          {verified ? "Save Store Profile" : initial?.status === "rejected" ? "Save and Resubmit" : "Save Application"}
        </Button>
      </div>
    </form>
  );
}
