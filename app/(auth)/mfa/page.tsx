import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getSessionUser, lastHomeFor } from "@/lib/auth";
import { safeNextPath } from "@/lib/next-path";
import { createClient } from "@/lib/supabase/server";
import { MfaClient } from "./mfa-client";

export const metadata = { title: "Two-Step Verification" };

type Search = { searchParams: Promise<{ next?: string }> };

export default function MfaPage({ searchParams }: Search) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col px-4 py-8 md:py-12">
      <Suspense fallback={null}>
        <MfaGate searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

/**
 * Admins must pass an authenticator-app check every session before the admin area opens. Any other account may set
 * up an authenticator here, which it must do before it can be given an admin role (actions.ts).
 */
async function MfaGate({ searchParams }: Search) {
  const [user, { next: raw }] = await Promise.all([getSessionUser(), searchParams]);
  const next = safeNextPath(raw);
  if (!user) redirect(next ? `/login?next=${encodeURIComponent(next)}` : "/login");
  if (user.aal === "aal2") redirect(next ?? (await lastHomeFor(user.role)));
  const supabase = await createClient();
  const { data } = await supabase.auth.mfa.listFactors();
  return <MfaClient factorId={data?.totp[0]?.id ?? null} isAdmin={user.role === "admin"} next={next} />;
}
