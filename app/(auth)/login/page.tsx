import { redirect } from "next/navigation";
import { Suspense } from "react";
import { LoginClient } from "./login-client";
import { getSessionUser, lastHomeFor } from "@/lib/auth";
import { safeNextPath } from "@/lib/next-path";

export const metadata = { title: "Sign In" };

type Search = { searchParams: Promise<{ next?: string; forgot?: string; new?: string }> };

/** Already signed in: go where the link was going (a safe local path), else to the workspace last used. */
async function Gate({ searchParams }: Search) {
  const [user, { next, forgot, new: signUp }] = await Promise.all([getSessionUser(), searchParams]);
  // The forgot-password screen stays open for a signed-in user: an expired reset link lands here (F-AUTH-005).
  if (user?.status === "active" && (forgot !== "1" || signUp === "1")) redirect(safeNextPath(next) ?? (await lastHomeFor(user.role)));
  return <LoginClient />;
}

export default function LoginPage({ searchParams }: Search) {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col px-4 py-8 md:py-12">
      <Suspense fallback={null}>
        <Gate searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
