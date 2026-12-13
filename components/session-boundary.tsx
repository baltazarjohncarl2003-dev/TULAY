"use client";

import { useEffect } from "react";
import { createClient } from "@/lib/supabase/client";

/** Invalidate the router's private state when another tab changes accounts.
 * A workspace switch never triggers a sign-in or writes an identity preference here. */
export function SessionBoundary({ identity }: { identity: string | null }) {
  useEffect(() => {
    const client = createClient();
    let leaving = false;
    function invalidate() {
      if (leaving) return;
      leaving = true;
      document.body.inert = true;
      document.body.style.visibility = "hidden";
      window.location.reload();
    }
    let probe: AbortController | undefined;
    async function verify() {
      if (leaving || document.visibilityState !== "visible") return;
      probe?.abort();
      const request = new AbortController();
      probe = request;
      try {
        const response = await fetch("/api/workspace-session", { cache: "no-store", signal: request.signal });
        if (!response.ok) return;
        const { key } = await response.json();
        if (!request.signal.aborted && key !== identity) invalidate();
      } catch {
        // A failed connection cannot establish an identity change. Retry on focus.
      }
    }
    const { data } = client.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT" || event === "SIGNED_IN" || event === "INITIAL_SESSION") {
        if ((session?.user.id ?? null) !== (identity?.split("/")[0] ?? null)) {
          if (identity) invalidate();
          else void verify();
        }
      }
    });
    function restored(event: PageTransitionEvent) {
      if (event.persisted) invalidate();
    }
    window.addEventListener("pageshow", restored);
    window.addEventListener("focus", verify);
    document.addEventListener("visibilitychange", verify);
    const timer = identity ? window.setInterval(verify, 60_000) : undefined;
    return () => {
      probe?.abort();
      window.clearInterval(timer);
      window.removeEventListener("focus", verify);
      document.removeEventListener("visibilitychange", verify);
      data.subscription.unsubscribe();
      window.removeEventListener("pageshow", restored);
    };
  }, [identity]);
  return null;
}
