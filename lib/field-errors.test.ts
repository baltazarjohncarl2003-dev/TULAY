import { describe, expect, it } from "vitest";
import { z } from "zod";
import { fieldErrorsOf } from "@/lib/field-errors";

describe("fieldErrorsOf", () => {
  it("matches z.flattenError's fieldErrors", () => {
    const schema = z
      .object({ name: z.string().min(2), qty: z.coerce.number().int().min(1), tags: z.array(z.string().min(1)) })
      .refine(() => false, { message: "form-level" });
    const r = schema.safeParse({ name: "a", qty: "0", tags: ["", "ok", ""] });
    expect(r.success).toBe(false);
    if (r.success) return;
    expect(fieldErrorsOf(r.error.issues)).toEqual(z.flattenError(r.error).fieldErrors);
  });
});
