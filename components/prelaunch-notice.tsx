import { SITE } from "@/lib/site";

/** One line on pages that describe payments, delivery and payouts, while those are not live yet (owner Q4, 2026-12-14). */
export function PrelaunchNotice() {
  if (!SITE.prelaunch) return null;
  return (
    <p role="note" className="border-b border-amber-300 bg-amber-50 px-4 py-2 text-center text-sm text-amber-900">
      {SITE.prelaunch}
    </p>
  );
}
