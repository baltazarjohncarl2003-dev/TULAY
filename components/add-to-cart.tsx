"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { Field, NativeSelect } from "@/components/form";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { estimateProductDelivery, type ProductDeliveryEstimate } from "@/lib/actions/delivery-estimate";
import { addToCart } from "@/lib/actions/orders";
import { php, qty, unitWord } from "@/lib/format";
import { unitPriceFor } from "@/lib/pricing";
import type { Product } from "@/lib/types";

/** Add to cart on the product page. The server re-checks MOQ, options and stock; these checks only give feedback. */
export function AddToCart({ product }: { product: Product }) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();
  const [variantId, setVariantId] = useState("");
  const [quantity, setQuantity] = useState(String(product.moq));
  // Delivery estimate for the quantity it was asked for; null result = error (show nothing, the cart prices the order).
  const [delivery, setDelivery] = useState<{ q: number; res: ProductDeliveryEstimate | null } | null>(null);
  const latest = useRef(0);

  const variants = product.variants ?? [];
  const tiers = product.priceTiers ?? [];
  const hidden = product.status !== "approved" || (product.indicativePriceCentavos === null && tiers.length === 0);
  const q = Number(quantity);
  const qtyOk = Number.isInteger(q) && q >= product.moq;

  useEffect(() => {
    if (hidden || !qtyOk) return;
    const id = ++latest.current;
    const timer = setTimeout(async () => {
      let res: ProductDeliveryEstimate | null = null;
      try {
        const r = await estimateProductDelivery(product.id, q);
        if (r.ok) res = r;
      } catch {}
      if (id === latest.current) setDelivery({ q, res });
    }, 400);
    return () => clearTimeout(timer);
  }, [hidden, qtyOk, q, product.id]);

  if (hidden) return null;

  const variant = variants.find((v) => v.id === variantId);
  const delta = variant?.priceDeltaCentavos ?? 0;
  const stock = variants.length > 0 ? (variant?.stock ?? null) : (product.stock ?? null);
  const unit = qtyOk ? unitPriceFor(product.indicativePriceCentavos, tiers, q, delta) : null;

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (variants.length > 0 && !variantId) {
      toast.error("Choose an option.");
      return;
    }
    if (!qtyOk) {
      toast.error(`Minimum order is ${qty(product.moq)} ${product.unit}.`);
      return;
    }
    startTransition(async () => {
      let res;
      try {
        res = await addToCart({ productId: product.id, variantId, quantity: q });
      } catch {
        toast.error("Could not reach the server. Check your connection and try again.");
        return;
      }
      if (res.ok) {
        toast.success(res.existed ? `Already in your cart. Cart quantity set to ${qty(q)}.` : "Added to cart");
        router.refresh();
      } else if (res.unauthenticated) {
        router.push(`/login?next=${encodeURIComponent(pathname)}`);
      } else {
        toast.error(res.error);
      }
    });
  }

  return (
    <form onSubmit={onSubmit} data-no-dirty className="flex flex-col gap-3 border-t pt-3">
      {variants.length > 0 && (
        <Field label="Option" name="variant">
          <NativeSelect id="variant" value={variantId} onChange={(e) => setVariantId(e.target.value)}>
            <option value="">Choose an option</option>
            {variants.map((v) => (
              <option key={v.id} value={v.id}>
                {v.priceDeltaCentavos === 0
                  ? v.name
                  : `${v.name} (${v.priceDeltaCentavos > 0 ? "+" : ""}${php(v.priceDeltaCentavos)})`}
              </option>
            ))}
          </NativeSelect>
        </Field>
      )}
      <Field label="Quantity" name="quantity" hint={`MOQ: ${qty(product.moq)} ${unitWord(product.moq, product.unit)}`}>
        <Input
          id="quantity"
          type="number"
          inputMode="numeric"
          min={product.moq}
          step={1}
          value={quantity}
          onChange={(e) => setQuantity(e.target.value)}
        />
      </Field>
      <p className="text-sm">
        {!qtyOk
          ? `Enter at least ${qty(product.moq)} ${product.unit}.`
          : unit === null
            ? "Price on request for this quantity."
            : `${php(unit)} per unit · ${php(unit * q)} total`}
      </p>
      <div aria-live="polite" className="text-sm text-muted-foreground">
        {qtyOk && (delivery?.q !== q ? <p>Checking delivery...</p> : delivery.res && <DeliveryNote d={delivery.res} q={q} unit={product.unit} next={pathname} />)}
      </div>
      {stock !== null && (
        <p className={qtyOk && q > stock ? "text-sm text-amber-700" : "text-sm text-muted-foreground"}>{qty(stock)} in stock</p>
      )}
      <div className="flex gap-2">
        <Button type="submit" disabled={pending} className="flex-1">
          Add to Cart
        </Button>
        <Link href="/buyer/cart" className={buttonVariants({ variant: "outline" })}>
          View Cart
        </Link>
      </div>
    </form>
  );
}

/** Delivery to the buyer's default address at this quantity, and where the vehicle steps up. Display only. */
function DeliveryNote({ d, q, unit, next }: { d: ProductDeliveryEstimate; q: number; unit: string; next: string }) {
  const nextParam = encodeURIComponent(next);
  switch (d.kind) {
    case "estimate": {
      const last = d.steps.at(-1);
      return (
        <>
          <p>
            {d.amountCentavos === null
              ? `Delivery to ${d.city} by ${d.vehicle}: price not set yet`
              : `Delivery to ${d.city}: about ${php(d.amountCentavos)} by ${d.vehicle}`}
          </p>
          {d.rough && <p>Rough: this listing has no packing details yet.</p>}
          {last && (
            <details className="mt-1">
              <summary className="cursor-pointer">Delivery by Quantity</summary>
              <ul className="mt-1 flex flex-col gap-0.5">
                {d.steps.map((s) => (
                  <li key={s.fromQty} className={q >= s.fromQty && q <= s.toQty ? "font-semibold" : undefined}>
                    {qty(s.fromQty)}–{qty(s.toQty)} {unit}: {s.vehicle} ·{" "}
                    {s.amountCentavos === null ? "price not set yet" : `about ${php(s.amountCentavos)}`}
                  </li>
                ))}
                <li>
                  Over {qty(last.toQty)} {unit}: too big for one courier trip; ask for a quote.
                </li>
              </ul>
            </details>
          )}
        </>
      );
    }
    case "too_big": {
      const last = d.steps.at(-1);
      return (
        <p>
          Too big for one courier trip at this quantity.
          {last && ` One trip carries up to ${qty(last.toQty)} ${unit}.`} Ask the supplier for a delivery quote.
        </p>
      );
    }
    case "not_courier":
      return <p>Delivered by the supplier. Ask for a delivery quote.</p>;
    case "needs_address":
      return d.signedIn ? (
        <p>
          Add and pin your default address to see delivery prices.{" "}
          <Link href={`/buyer/addresses?next=${nextParam}`} className="underline">
            My Addresses
          </Link>
        </p>
      ) : (
        <p>
          <Link href={`/login?next=${nextParam}`} className="underline">
            Sign in to see delivery prices
          </Link>
        </p>
      );
    default:
      return null;
  }
}
