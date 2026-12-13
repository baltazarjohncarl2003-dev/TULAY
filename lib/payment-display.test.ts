import { describe, expect, it } from "vitest";
import { PAYMENT_METHOD_LABEL, PAYMENT_METHODS, paymentMethodSchema } from "./payment-display";

describe("payment display", () => {
  it("lists QR Ph first, in one order", () => {
    expect(PAYMENT_METHODS).toEqual(["qrph", "card", "ewallet", "online_banking"]);
    expect(PAYMENT_METHOD_LABEL.qrph).toBe("QR Ph (scan with any bank or e-wallet app)");
  });

  it("accepts only known methods", () => {
    expect(paymentMethodSchema.safeParse("ewallet").success).toBe(true);
    expect(paymentMethodSchema.safeParse("cod").success).toBe(false);
  });
});
