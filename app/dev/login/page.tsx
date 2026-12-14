import { notFound } from "next/navigation";
import { DEV_ACCOUNTS, devLoginAllowed, type DevAccount } from "@/lib/dev-login";
import { devSignIn } from "./actions";

export const metadata = { title: "Quick Sign In (local)" };

/** Local development only: one click signs in a seed account (lib/dev-login.ts). */
export default function DevLoginPage() {
  if (!devLoginAllowed()) notFound();
  return (
    <main id="main" className="mx-auto flex w-full max-w-md flex-1 flex-col gap-4 px-4 py-12">
      <h1 className="text-title tracking-tight">Quick Sign In</h1>
      <p className="text-sm text-muted-foreground">
        Local development only. Signs you in as a seed account from <code>supabase/seed.sql</code>; the super admin also
        passes the authenticator step automatically.
      </p>
      <ul className="flex flex-col gap-3">
        {(Object.keys(DEV_ACCOUNTS) as DevAccount[]).map((key) => {
          const a = DEV_ACCOUNTS[key];
          return (
            <li key={key}>
              <form action={devSignIn}>
                <input type="hidden" name="account" value={key} />
                <button
                  type="submit"
                  className="flex min-h-11 w-full flex-col items-start rounded-lg border bg-card px-4 py-3 text-left hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  <span className="font-semibold">{a.label}</span>
                  <span className="text-sm text-muted-foreground">
                    {a.email} · {a.detail}
                  </span>
                </button>
              </form>
            </li>
          );
        })}
      </ul>
    </main>
  );
}
