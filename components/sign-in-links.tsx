"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { buttonVariants } from "@/components/ui/button";

/** The page to come back to after signing in; none for the home page and the sign-in pages themselves. */
export function returnPath(pathname: string, search: string): string | null {
  if (pathname === "/" || pathname === "/login" || pathname === "/register" || pathname === "/mfa") return null;
  return pathname + (search ? `?${search}` : "");
}

/** Header Sign in / Create Account for guests, keeping the current page as `next` (F-AUTH-001). Render inside Suspense. */
export function SignInLinks() {
  const back = returnPath(usePathname(), useSearchParams().toString());
  const q = back ? `next=${encodeURIComponent(back)}` : "";
  return (
    <div className="hidden items-center gap-2 md:flex">
      <Link href={q ? `/login?${q}` : "/login"} className={buttonVariants({ variant: "outline", size: "sm" }) + " whitespace-nowrap"}>
        Sign in
      </Link>
      <Link href={q ? `/register?${q}` : "/register"} className={buttonVariants({ size: "sm" }) + " whitespace-nowrap"}>
        Create Account
      </Link>
    </div>
  );
}
