"use client";

import { useRouter } from "next/navigation";
import { cloneElement, isValidElement, useState, useTransition } from "react";
import { toast } from "sonner";
// Type only: pages that just use Field or NativeSelect must not load zod.
import type { z } from "zod";
import type { ActionResult } from "@/lib/action-result";
import { fieldErrorsOf } from "@/lib/field-errors";
import { cn } from "@/lib/utils";
import { Label } from "@/components/ui/label";

type Errors = Record<string, string[] | undefined>;

/** FormData -> plain object; repeated names (checkbox groups) become arrays. */
function formToObject(fd: FormData) {
  const raw: Record<string, unknown> = {};
  for (const [k, v] of fd.entries()) raw[k] = k in raw ? ([] as unknown[]).concat(raw[k], v) : v;
  return raw;
}

/**
 * Validates in the browser for instant feedback, then sends the raw fields to a Server Action,
 * which validates again and saves. Refreshes the page data on success.
 */
export function useServerForm<S extends z.ZodType>(
  schema: S,
  action: (raw: Record<string, unknown>) => Promise<ActionResult>,
  successMessage: string,
  onDone?: () => void,
) {
  const router = useRouter();
  const [errors, setErrors] = useState<Errors>({});
  const [pending, startTransition] = useTransition();
  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const raw = formToObject(new FormData(e.currentTarget));
    const result = schema.safeParse(raw);
    if (!result.success) {
      setErrors(fieldErrorsOf(result.error.issues));
      toast.error("Please fix the highlighted fields.");
      return;
    }
    startTransition(async () => {
      let res: ActionResult | undefined;
      try {
        res = await action(raw);
      } catch {
        // Network failure or a thrown server error: keep the page and the typed values.
        toast.error("Could not reach the server. Check your connection and try again.");
        return;
      }
      if (!res) return; // the action redirected
      if (!res.ok) {
        setErrors(res.fieldErrors ?? {});
        toast.error(res.error);
        return;
      }
      setErrors({});
      if (res.notice) toast.warning(res.notice);
      else toast.success(successMessage);
      onDone?.();
      router.refresh();
    });
  }
  return { errors, onSubmit, pending };
}

/** Runs a Server Action from a button (approve, suspend...) with toasts and a pending flag. */
export function useServerAction() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  function run(action: () => Promise<ActionResult>, successMessage: string, onDone?: () => void) {
    startTransition(async () => {
      let res: ActionResult | undefined;
      try {
        res = await action();
      } catch {
        toast.error("Could not reach the server. Check your connection and try again.");
        return;
      }
      if (!res) return; // the action redirected
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      if (res.notice) toast.warning(res.notice);
      else toast.success(successMessage);
      onDone?.();
      router.refresh();
    });
  }
  return { run, pending };
}

export function Field({
  label,
  name,
  errors,
  hint,
  className,
  children,
  id = name,
}: {
  label: string;
  name: string;
  /** Control id when the same field name repeats on a page (one form per row); defaults to name. */
  id?: string;
  errors?: Errors;
  hint?: string;
  className?: string;
  children: React.ReactNode;
}) {
  const err = errors?.[name]?.[0];
  const errId = `${id}-error`;
  const hintId = `${id}-hint`;
  const describedBy = err ? errId : hint ? hintId : undefined;
  // Links the control to its error or hint. Keeps any aria-describedby the child already sets.
  const control = isValidElement<{ "aria-describedby"?: string; "aria-invalid"?: boolean }>(children)
    ? cloneElement(children, {
        "aria-invalid": err ? true : undefined,
        "aria-describedby": [children.props["aria-describedby"], describedBy].filter(Boolean).join(" ") || undefined,
      })
    : children;
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <Label htmlFor={id}>{label}</Label>
      {control}
      {hint && !err && (
        <p id={hintId} className="text-xs text-muted-foreground">
          {hint}
        </p>
      )}
      {err && (
        <p id={errId} className="text-xs text-destructive" role="alert">
          {err}
        </p>
      )}
    </div>
  );
}

/** Native select styled like shadcn inputs (accessible, works on mobile). */
export function NativeSelect({ className, ...props }: React.ComponentProps<"select">) {
  return (
    <select
      className={cn(
        "h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-base outline-none md:text-sm focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30",
        className,
      )}
      {...props}
    />
  );
}
