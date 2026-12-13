import { redirect } from "next/navigation";
import { Suspense } from "react";
import { LoginClient } from "./login-client";
import { getSessionUser, lastHomeFor } from "@/lib/auth";

export const metadata = { title: "Sign in" };

import { safeNextPath } from "@/lib/next-path";

type Props = { searchParams: Promise<{ next?: string | string[] }> };

async function Gate({ searchParams }: Props) {
  const user = await getSessionUser();
  if (user?.status === "active") redirect((user.role !== "admin" && safeNextPath((await searchParams).next)) || await lastHomeFor(user.role));
  return <LoginClient />;
}

export default function LoginPage(props: Props) {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col px-4 py-8 md:py-12">
      <Suspense fallback={null}>
        <Gate {...props} />
      </Suspense>
    </main>
  );
}
