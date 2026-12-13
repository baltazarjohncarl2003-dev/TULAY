"use client";

import { useRouter } from "next/navigation";
import Link from "next/link";
import { useState } from "react";
import { Notice } from "@/components/common";
import { PlusIcon, Send, Trash2Icon } from "lucide-react";
import { Field, NativeSelect, useServerForm } from "@/components/form";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { submitQuote } from "@/lib/actions/deals";
import type { Quote, Rfq } from "@/lib/types";
import { MAX_PRICE_TIERS, quoteSchema } from "@/lib/validation/forms";

/** Centavos to a peso text field value. Blank stays blank, so "not provided" is never shown as 0. */
const tierPesos = (c: number) => `${Math.trunc(c / 100)}.${String(c % 100).padStart(2, "0")}`;
const pesos = (c: number | null | undefined) => (c == null ? "" : tierPesos(c));

/** Centavos to a peso string with exactly 2 decimals, integer math only. */

const DELIVERY_LABELS = {
  supplier_delivery: "Supplier delivers",
  buyer_pickup: "Buyer pickup",
  third_party_freight: "Third-party freight",
};

type TierRow = { key: number; minQty: string; unitPrice: string };

/** Local calendar date (YYYY-MM-DD) for the date picker's min. */
function todayIso() {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function QuoteForm({
  rfq,
  latest,
  idempotencyKey,
}: {
  rfq: Rfq;
  latest: Quote | undefined;
  idempotencyKey: string;
}) {
  const router = useRouter();
  const { errors, onSubmit, pending } = useServerForm(
    quoteSchema,
    (raw) => submitQuote(rfq.id, raw),
    "Quotation submitted",
    () => router.push("/supplier/rfqs/" + rfq.id),
  );
  const [today] = useState(todayIso);
  const [tiers, setTiers] = useState<TierRow[]>(() =>
    (latest?.priceTiers ?? []).map((t, i) => ({ key: i, minQty: String(t.minQty), unitPrice: tierPesos(t.unitPriceCentavos) })),
  );
  const [nextKey, setNextKey] = useState(tiers.length);
  const pref = rfq.deliveryPreference;
  const tierErrors = [...(errors.tierMinQty ?? []), ...(errors.tierUnitPrice ?? [])];

  return (
    <form onSubmit={onSubmit} noValidate className="flex min-w-0 flex-col gap-6 rounded-xl border bg-card p-4 sm:p-6 [&_input]:min-h-11 [&_select]:min-h-11 [&_textarea]:min-h-28">
      <input type="hidden" name="idempotencyKey" value={idempotencyKey} readOnly />
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <h2 className="text-heading">Quantity and Pricing</h2>
          <p className="mt-1 text-sm text-muted-foreground">Quote the quantity you can supply and your unit price in Philippine pesos.</p>
        </div>
        <Field label="Quoted quantity" name="quantity" errors={errors}>
          <Input id="quantity" name="quantity" type="number" min={1} defaultValue={latest?.quantity ?? rfq.quantity} />
        </Field>

        <Field label="Unit price (PHP)" name="unitPrice" errors={errors}>
          <Input
            id="unitPrice"
            name="unitPrice"
            inputMode="decimal"
            placeholder="0.00"
            defaultValue={pesos(latest?.unitPriceCentavos)}
          />
        </Field>

        <p className="mt-1 text-sm text-muted-foreground sm:col-span-2">Add any applicable fees below. Leave an unknown fee blank; enter 0 only when no fee applies.</p>
        <Field label="Setup fee (PHP)" name="setupFee" errors={errors}>
          <Input
            id="setupFee"
            name="setupFee"
            inputMode="decimal"
            placeholder="Leave blank if unknown"
            defaultValue={pesos(latest?.setupFeeCentavos)}
          />
        </Field>

        <Field label="Shipping fee (PHP)" name="shippingFee" errors={errors}>
          <Input
            id="shippingFee"
            name="shippingFee"
            inputMode="decimal"
            placeholder="Leave blank if unknown"
            defaultValue={pesos(latest?.shippingFeeCentavos)}
          />
        </Field>

        <Field label="Applicable tax amount (PHP)" name="tax" errors={errors}>
          <Input
            id="tax"
            name="tax"
            inputMode="decimal"
            placeholder="Leave blank if unknown"
            defaultValue={pesos(latest?.taxCentavos)}
          />
        </Field>

        <div className="mt-2 border-t pt-6 sm:col-span-2">
          <h2 className="text-heading">Delivery and Commercial Terms</h2>
          <p className="mt-1 text-sm text-muted-foreground">Tell the buyer how long your offer is valid and how you will fulfil it.</p>
        </div>
        <Field label="Production lead time (days)" name="leadDays" errors={errors}>
          <Input id="leadDays" name="leadDays" type="number" min={1} defaultValue={latest?.leadDays ?? ""} />
        </Field>

        <Field label="Quote valid until" name="validUntil" errors={errors}>
          <Input id="validUntil" name="validUntil" type="date" min={today} defaultValue={latest?.validUntil ?? ""} />
        </Field>

        <Field label="Payment terms" name="paymentTerms" errors={errors}>
          <Input
            id="paymentTerms"
            name="paymentTerms"
            maxLength={300}
            placeholder="50% downpayment, balance before shipment"
            defaultValue={latest?.paymentTerms ?? ""}
          />
        </Field>

        <Field
          label="Delivery terms"
          name="deliveryTerms"
          errors={errors}
          hint={pref === "any" ? "Buyer has no preference" : `Buyer prefers: ${DELIVERY_LABELS[pref]}`}
        >
          <NativeSelect
            id="deliveryTerms"
            name="deliveryTerms"
            defaultValue={latest?.deliveryTerms ?? (pref !== "any" ? pref : "supplier_delivery")}
          >
            {Object.entries(DELIVERY_LABELS).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </NativeSelect>
        </Field>

        <Field
          label="BIR invoice"
          name="birInvoice"
          errors={errors}
          hint={rfq.needsBirInvoice ? "Buyer needs an official BIR invoice." : undefined}
        >
          <NativeSelect id="birInvoice" name="birInvoice" defaultValue={latest?.birInvoice ?? "vat"}>
            <option value="vat">VAT invoice</option>
            <option value="non_vat">Non-VAT invoice</option>
            <option value="none">No official invoice</option>
          </NativeSelect>
        </Field>

        <fieldset className="mt-2 flex min-w-0 flex-col gap-3 border-t pt-4 sm:col-span-2">
          <legend className="pr-2 text-card-title">Volume Price Tiers <span className="text-sm font-normal text-muted-foreground">(optional)</span></legend>
          <p className="text-sm text-muted-foreground">
            Lower unit prices for larger orders. Each row applies from that quantity up.
          </p>
          {tiers.map((t, i) => (
            <div key={t.key} className="grid min-w-0 grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-end gap-2">
              <div className="min-w-0">
                <label htmlFor={`tier-quantity-${t.key}`} className="mb-1.5 block text-sm font-medium">Minimum quantity</label>
                <Input
                  id={`tier-quantity-${t.key}`}
                  name="tierMinQty"
                  type="number"
                  min={1}
                  step={1}
                  aria-label={`Tier ${i + 1} minimum quantity`}
                  value={t.minQty}
                  onChange={(e) => setTiers((rows) => rows.map((r) => (r.key === t.key ? { ...r, minQty: e.target.value } : r)))}
                />
              </div>
              <div className="min-w-0">
                <label htmlFor={`tier-price-${t.key}`} className="mb-1.5 block text-sm font-medium">Unit price (PHP)</label>
                <Input
                  id={`tier-price-${t.key}`}
                  name="tierUnitPrice"
                  inputMode="decimal"
                  placeholder="0.00"
                  aria-label={`Tier ${i + 1} unit price (PHP)`}
                  value={t.unitPrice}
                  onChange={(e) => setTiers((rows) => rows.map((r) => (r.key === t.key ? { ...r, unitPrice: e.target.value } : r)))}
                />
              </div>
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="size-11"
                aria-label={`Remove tier ${i + 1}`}
                onClick={() => setTiers((rows) => rows.filter((r) => r.key !== t.key))}
              >
                <Trash2Icon aria-hidden />
              </Button>
            </div>
          ))}
          <div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="min-h-11 gap-2 px-4"
              disabled={tiers.length >= MAX_PRICE_TIERS}
              onClick={() => {
                setTiers((rows) => [...rows, { key: nextKey, minQty: "", unitPrice: "" }]);
                setNextKey(nextKey + 1);
              }}
            >
              <PlusIcon aria-hidden /> Add tier
            </Button>
          </div>
          {tierErrors.map((m) => (
            <p key={m} className="text-sm text-destructive" role="alert">
              {m}
            </p>
          ))}
        </fieldset>

        <Field label="Commercial notes" name="notes" errors={errors} className="sm:col-span-2">
          <Textarea id="notes" name="notes" maxLength={1200} defaultValue={latest?.notes ?? ""} />
        </Field>
      </div>

      <Notice>
        {"Known total = quantity × unit price + the fees you fill in. Blank fees show as 'not provided', not zero."}
      </Notice>

      <div className="flex flex-col-reverse gap-3 border-t pt-5 sm:flex-row sm:items-center sm:justify-end">
        <Link href={`/supplier/rfqs/${rfq.id}`} className={buttonVariants({ variant: "outline", className: "min-h-11 px-5" })}>Cancel</Link>
        <Button type="submit" disabled={pending} className="min-h-11 gap-2 px-5">
          <Send aria-hidden className="size-4" />{pending ? "Sending quotation..." : "Send quotation"}
        </Button>
      </div>
    </form>
  );
}
