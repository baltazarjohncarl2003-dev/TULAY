"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { Notice } from "@/components/common";
import { Field, useServerAction, useServerForm } from "@/components/form";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type { ActionResult } from "@/lib/action-result";
import { safeNextPath } from "@/lib/next-path";
import { forgotPasswordSchema, signInSchema, signUpSchema } from "@/lib/validation/forms";
import { finishSignIn, requestPasswordReset, resendConfirmation } from "./actions";

const TOO_MANY = "Too many attempts. Wait a minute and try again.";

// Sign-in and sign-up run in the browser so Supabase's per-IP limits count each person, not our server.
async function signIn(raw: Record<string, unknown>, next: string | null): Promise<ActionResult> {
  const input = signInSchema.safeParse(raw);
  if (!input.success) return { ok: false, error: "Please fix the highlighted fields." };
  const { createClient } = await import("@/lib/supabase/client");
  const { data, error } = await createClient().auth.signInWithPassword(input.data);
  if (error?.code === "email_not_confirmed") {
    return { ok: false, error: "Confirm your email first. Open the link we sent to your inbox." };
  }
  if (error?.status === 429) return { ok: false, error: TOO_MANY };
  if (error || !data.user) return { ok: false, error: "Wrong email or password." };
  return finishSignIn(next);
}

async function signUp(raw: Record<string, unknown>): Promise<ActionResult> {
  const input = signUpSchema.safeParse(raw);
  if (!input.success) return { ok: false, error: "Please fix the highlighted fields." };
  const { email, password, name, role } = input.data;
  // The handle_new_user trigger reads full_name and role; /auth/confirm sends the person on to `next`.
  const { createClient } = await import("@/lib/supabase/client");
  const { error } = await createClient().auth.signUp({
    email,
    password,
    options: { data: { full_name: name, role, next: safeNextPath(raw.next) ?? "", accepted_terms_at: new Date().toISOString() } },
  });
  if (error?.code === "weak_password") {
    return { ok: false, error: "Choose a stronger password.", fieldErrors: { password: [error.message] } };
  }
  if (error?.status === 429) return { ok: false, error: TOO_MANY };
  // An already-registered email gets no error from Supabase (no account enumeration); the UI says "check your email" either way.
  if (error) return { ok: false, error: "We could not create the account. Try again." };
  return { ok: true };
}

type Mode = "signin" | "signup" | "forgot";

const COPY: Record<Mode, { title: string; blurb: string }> = {
  signin: { title: "Welcome Back", blurb: "Sign in with your email and password." },
  signup: { title: "Let’s Get You Growing", blurb: "Create your BUYSON account. We’ll email you a link to confirm it." },
  forgot: { title: "Reset Your Password", blurb: "Enter your email and we’ll send you a link to set a new password." },
};

const linkClass = "font-medium text-primary underline-offset-4 hover:underline";

export function LoginClient() {
  const params = useSearchParams();
  const mode: Mode = params.get("new") === "1" ? "signup" : params.get("forgot") === "1" ? "forgot" : "signin";
  const role = params.get("role") === "supplier" ? "supplier" : "buyer";
  const next = params.get("next");
  // The email the confirm / reset link went to; set once the server accepted the form.
  const [sentTo, setSentTo] = useState<string | null>(null);
  // Set when sign-in failed because the email is not confirmed yet: offers to send the link again.
  const [unconfirmed, setUnconfirmed] = useState<string | null>(null);
  const keepNext = next ? `next=${encodeURIComponent(next)}` : "";
  const resend = useServerAction();

  const showSent = (action: typeof signUp) => async (raw: Record<string, unknown>) => {
    const res = await action(raw);
    if (res?.ok) setSentTo(String(raw.email ?? "").trim());
    return res;
  };
  const signInForm = useServerForm(
    signInSchema,
    async (raw) => {
      const res = await signIn(raw, next);
      setUnconfirmed(res && !res.ok && res.error.startsWith("Confirm your email") ? String(raw.email ?? "").trim() : null);
      return res;
    },
    "Signed in",
  );
  const signUpForm = useServerForm(signUpSchema, showSent((raw) => signUp({ ...raw, next })), "Check your email");
  const forgotForm = useServerForm(forgotPasswordSchema, showSent(requestPasswordReset), "Check your email");

  return (
    <div className="grid flex-1 gap-6 md:grid-cols-2 md:items-stretch">
      <section className="flex flex-col gap-3 rounded-xl bg-primary p-6 text-primary-foreground sm:p-8">
        <p className="max-w-sm text-lg font-medium">
          Find suppliers, compare quotes, and build business partnerships in the
          Philippines.
        </p>
      </section>

      <div className="flex flex-col gap-4">
        <Card>
          <CardHeader className="gap-2">
            <h1 className="text-title tracking-tight">{sentTo ? "Check Your Email" : COPY[mode].title}</h1>
            <CardDescription>
              {sentTo ? (
                <>
                  {mode === "signup"
                    ? "We sent a confirmation link to "
                    : "If an account uses this email, we sent a reset link to "}
                  <strong className="text-foreground">{sentTo}</strong>. Open it to continue.
                </>
              ) : (
                COPY[mode].blurb
              )}
            </CardDescription>
          </CardHeader>

          <CardContent className="flex flex-col gap-4">
            {params.get("suspended") === "1" && (
              <Notice tone="warn">
                This account is suspended.{" "}
                <Link href="/contact" className={linkClass}>
                  Contact BUYSON support
                </Link>
                .
              </Notice>
            )}
            {params.get("link") === "expired" && (
              <Notice tone="warn">That link is invalid or has expired. Sign in, or request a new reset link.</Notice>
            )}

            {sentTo ? (
              <Button variant="outline" className="w-full" onClick={() => setSentTo(null)}>
                Use a Different Email
              </Button>
            ) : mode === "signin" ? (
              <form onSubmit={signInForm.onSubmit} noValidate className="flex flex-col gap-4">
                <EmailField errors={signInForm.errors} />
                <Field label="Password" name="password" errors={signInForm.errors}>
                  <Input id="password" name="password" type="password" autoComplete="current-password" maxLength={50} />
                </Field>
                <Link href={`/login?forgot=1${keepNext ? `&${keepNext}` : ""}`} className={`-mt-2 self-end text-sm ${linkClass}`}>
                  Forgot password?
                </Link>
                <Button type="submit" className="w-full" disabled={signInForm.pending}>
                  Sign In
                </Button>
                {unconfirmed && (
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full"
                    disabled={resend.pending}
                    onClick={() => resend.run(() => resendConfirmation({ email: unconfirmed }), "Confirmation link sent")}
                  >
                    Send the Confirmation Link Again
                  </Button>
                )}
              </form>
            ) : mode === "signup" ? (
              <form onSubmit={signUpForm.onSubmit} noValidate className="flex flex-col gap-4">
                <Field label="Your full name" name="name" errors={signUpForm.errors}>
                  <Input id="name" name="name" autoComplete="name" maxLength={100} placeholder="e.g. Alex Reyes" />
                </Field>
                <EmailField errors={signUpForm.errors} />
                <NewPasswordFields errors={signUpForm.errors} />
                {/* The role was picked on /register; one account can buy and sell, so it is not asked again. */}
                <input type="hidden" name="role" value={role} />
                <p className="text-sm text-muted-foreground">
                  {role === "supplier"
                    ? "You’re starting as a supplier. The same account can also buy."
                    : "You’re starting as a buyer. The same account can start selling later."}{" "}
                  <Link href={`/register${keepNext ? `?${keepNext}` : ""}`} className={linkClass}>
                    Change
                  </Link>
                </p>
                <TermsCheckbox error={signUpForm.errors.acceptTerms?.[0]} />
                <Button type="submit" className="w-full" disabled={signUpForm.pending}>
                  Create Account
                </Button>
              </form>
            ) : (
              <form onSubmit={forgotForm.onSubmit} noValidate className="flex flex-col gap-4">
                <EmailField errors={forgotForm.errors} />
                <Button type="submit" className="w-full" disabled={forgotForm.pending}>
                  Send Reset Link
                </Button>
              </form>
            )}

            <p className="text-sm">
              {mode === "signin" ? (
                <>
                  New to BUYSON?{" "}
                  <Link href={`/register${keepNext ? `?${keepNext}` : ""}`} className={linkClass}>
                    Create an account
                  </Link>
                </>
              ) : (
                <>
                  {mode === "signup" ? "Already have an account? " : "Remembered it? "}
                  <Link href={`/login${keepNext ? `?${keepNext}` : ""}`} className={linkClass}>
                    Sign In
                  </Link>
                </>
              )}
            </p>
          </CardContent>
        </Card>

        {process.env.NODE_ENV !== "production" && (
          <div className="rounded-lg border border-dashed p-4 text-sm">
            <p className="font-medium">Local test accounts</p>
            <p className="mt-1 text-muted-foreground">
              buyer@tulay.test, supplier@tulay.test, admin@tulay.test, password Tulay1234. Confirm and reset emails
              arrive in Mailpit at http://127.0.0.1:54424.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

type Errors = Record<string, string[] | undefined>;

/** Not a `Field`: the label wraps the checkbox, so the error is tied to the checkbox itself. */
function TermsCheckbox({ error }: { error?: string }) {
  const newTab = <span className="sr-only"> (opens in a new tab)</span>;
  return (
    <div className="flex flex-col gap-1.5">
      <label className="flex items-start gap-2 text-sm">
        <input
          id="acceptTerms"
          name="acceptTerms"
          type="checkbox"
          className="mt-1 size-4 accent-primary"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "acceptTerms-error" : undefined}
        />
        <span>
          I agree to the{" "}
          <Link href="/terms" target="_blank" className={linkClass}>
            Terms{newTab}
          </Link>{" "}
          and the{" "}
          <Link href="/privacy" target="_blank" className={linkClass}>
            Privacy Policy{newTab}
          </Link>
          . The terms are still being finalised; we will ask you to accept the final version before it takes effect.
        </span>
      </label>
      {error && (
        <p id="acceptTerms-error" className="text-xs text-destructive" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

function EmailField({ errors }: { errors: Errors }) {
  return (
    <Field label="Your business email" name="email" errors={errors}>
      <Input id="email" name="email" type="email" autoComplete="email" placeholder="you@business.com" />
    </Field>
  );
}

/** Password + confirm, shared with the reset-password page. */
export function NewPasswordFields({ errors }: { errors: Errors }) {
  return (
    <>
      <Field label="Password" name="password" errors={errors} hint="8 to 50 characters, with at least one letter and one number.">
        <Input id="password" name="password" type="password" autoComplete="new-password" maxLength={50} />
      </Field>
      <Field label="Confirm password" name="confirmPassword" errors={errors}>
        <Input id="confirmPassword" name="confirmPassword" type="password" autoComplete="new-password" maxLength={50} />
      </Field>
    </>
  );
}
