"use server";

import { redirect } from "next/navigation";
import { type ActionResult, parseInput } from "@/lib/action-result";
import { getSessionUser, lastHomeFor } from "@/lib/auth";
import { safeNextPath } from "@/lib/next-path";
import { createClient } from "@/lib/supabase/server";
import { mfaVerifySchema } from "@/lib/validation/forms";

export type EnrollResult = { ok: true; factorId: string; qrCode: string; secret: string } | { ok: false; error: string };

// Owner decision D1 (audit 2026-12-01): an account sets up its authenticator BEFORE it is granted an admin role
// (admin_grant_role checks it). So any signed-in account may enrol, except an admin without a verified factor:
// letting a password alone enrol one for an admin is trust-on-first-use.
const ADMIN_WITHOUT_FACTOR =
  "Admin accounts must have two-step verification set up before they get the admin role. Ask a super admin for help.";

/** Starts authenticator-app enrolment. Drops any half-finished factor first so retries don't pile up. */
export async function enrollTotp(): Promise<EnrollResult> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: "Sign in first." };
  const supabase = await createClient();
  const { data: factors } = await supabase.auth.mfa.listFactors();
  if (factors?.totp.length) return { ok: false, error: "An authenticator is already set up. Enter its code instead." };
  if (user.role === "admin") return { ok: false, error: ADMIN_WITHOUT_FACTOR };
  for (const f of factors?.all ?? []) {
    if (f.factor_type === "totp" && f.status === "unverified") await supabase.auth.mfa.unenroll({ factorId: f.id });
  }
  const { data, error } = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: "BUYSON" });
  if (error || !data) return { ok: false, error: "Could not start authenticator setup. Try again." };
  return { ok: true, factorId: data.id, qrCode: data.totp.qr_code, secret: data.totp.secret };
}

export async function verifyTotp(raw: Record<string, unknown>): Promise<ActionResult> {
  const input = parseInput(mfaVerifySchema, raw);
  if (!input.ok) return input;
  const user = await getSessionUser();
  if (!user) return { ok: false, error: "Sign in first." };
  const supabase = await createClient();
  if (user.role === "admin") {
    // Verifying an unverified factor would finish an enrolment; admins only sign in with an already verified one.
    const { data: factors } = await supabase.auth.mfa.listFactors();
    if (!factors?.totp.some((f) => f.id === input.data.factorId)) return { ok: false, error: ADMIN_WITHOUT_FACTOR };
  }
  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: input.data.factorId, code: input.data.code });
  if (error) return { ok: false, error: "That code is wrong or has expired." };
  // The deep link the user started from, if it is a safe local path; otherwise their home.
  redirect(safeNextPath(typeof raw.next === "string" ? raw.next : null) ?? (await lastHomeFor(user.role)));
}
