import { z } from "zod";
import type { PaymentMethod } from "@/lib/payments/types";

/** One wording and one order for the checkout payment methods on every page (QR Ph is the default). */
export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = {
  qrph: "QR Ph (scan with any bank or e-wallet app)",
  card: "Card",
  ewallet: "GCash / Maya (e-wallet)",
  online_banking: "Online banking",
};

export const PAYMENT_METHODS = Object.keys(PAYMENT_METHOD_LABEL) as PaymentMethod[];

/** Parses a payment method picked in a form; the server validates it again. */
export const paymentMethodSchema = z.enum(PAYMENT_METHODS as [PaymentMethod, ...PaymentMethod[]]);
