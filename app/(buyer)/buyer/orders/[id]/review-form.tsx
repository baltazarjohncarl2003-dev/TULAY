"use client";

import { useState } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { Field, useServerAction } from "@/components/form";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { postReview } from "@/lib/actions/claims";
import { fieldErrorsOf } from "@/lib/field-errors";

// Instant feedback only; postReview validates again.
const reviewInput = z.object({
  rating: z.coerce.number().int().min(1, "Pick 1 to 5 stars").max(5, "Pick 1 to 5 stars"),
  body: z.string().trim().max(2000, "Keep the review under 2000 characters"),
});

export function ReviewForm({ orderId }: { orderId: string }) {
  const { run, pending } = useServerAction();
  const [errors, setErrors] = useState<Record<string, string[] | undefined>>({});

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const check = reviewInput.safeParse({ rating: fd.get("rating") ?? "", body: String(fd.get("body") ?? "") });
    if (!check.success) {
      const fe = fieldErrorsOf(check.error.issues);
      setErrors(fe);
      e.currentTarget.querySelector<HTMLElement>(`[name="${fe.rating ? "rating" : "body"}"]`)?.focus();
      toast.error("Please fix the highlighted fields.");
      return;
    }
    setErrors({});
    run(() => postReview({ orderId, rating: check.data.rating, body: check.data.body }), "Thanks for your review");
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4 text-sm">
      <fieldset role="radiogroup" className="flex flex-col gap-2" aria-invalid={errors.rating ? true : undefined} aria-describedby={errors.rating ? "rating-error" : undefined}>
        <legend className="mb-1 font-medium">Your rating</legend>
        <div className="flex flex-wrap gap-4">
          {[1, 2, 3, 4, 5].map((n) => (
            <label key={n} className="flex items-center gap-1.5">
              <input
                type="radio"
                name="rating"
                value={n}
                className="size-4 accent-primary"
              />
              {`${n} ${n === 1 ? "star" : "stars"}`}
            </label>
          ))}
        </div>
        {errors.rating && (
          <p id="rating-error" className="text-xs text-destructive" role="alert">
            {errors.rating[0]}
          </p>
        )}
      </fieldset>

      <Field label="Comments (optional)" name="body" errors={errors}>
        <Textarea id="body" name="body" maxLength={2000} />
      </Field>

      <div>
        <Button type="submit" disabled={pending}>
          Submit Review
        </Button>
      </div>
    </form>
  );
}
