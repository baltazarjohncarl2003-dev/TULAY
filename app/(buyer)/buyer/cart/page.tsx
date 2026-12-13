import { requireRole } from "@/lib/auth";
import { testCheckoutAvailable } from "@/lib/payments";
import { Notice, PageHeader } from "@/components/common";
import { getCart, getCheckoutOptions, getOpenCheckout } from "@/lib/data/orders";
import { getNumberSettings } from "@/lib/data/settings";
import { CartClient } from "./cart-client";

export const metadata = { title: "Your Cart" };

export default async function CartPage() {
  await requireRole("buyer");
  const enabled = testCheckoutAvailable();
  const [lines, options, settings, openCheckout] = await Promise.all([
    getCart(),
    getCheckoutOptions(),
    getNumberSettings(["checkout_ttl_minutes"]),
    enabled ? getOpenCheckout() : null,
  ]);
  // Generated after the await (Cache Components rule). One key per page load, reused on retries.
  const idempotencyKey = crypto.randomUUID();
  return (
    <>
      <PageHeader title="Your Cart" />
      {lines.length > 0 && <div className="mb-4"><Notice tone={enabled ? "info" : "warn"}>
        {enabled ? "Test checkout only. No real payment will be taken." : "Online checkout is unavailable. Your cart is saved. Contact support for help."}
      </Notice></div>}
      <CartClient enabled={enabled} lines={lines} idempotencyKey={idempotencyKey} options={options} holdMinutes={settings.checkout_ttl_minutes} openCheckout={openCheckout} />
    </>
  );
}
