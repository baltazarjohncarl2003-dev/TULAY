"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { COMPARE_KEY, COMPARE_MAX, useIdList } from "@/lib/saved";

export function CompareTray() {
  const { ids, clear } = useIdList(COMPARE_KEY);
  const onSearch = usePathname().startsWith("/search"); // the AI Mode composer sits where the tray would
  if (ids.length === 0 || onSearch) return null;
  return (
    <div
      role="region"
      aria-label="Compare products"
      className="compare-tray fixed bottom-16 left-1/2 z-40 flex w-max max-w-[95vw] -translate-x-1/2 flex-wrap items-center justify-center gap-3 rounded-full border bg-card px-4 py-2 text-sm shadow-lg md:bottom-4"
    >
      <span>
        {ids.length} of {COMPARE_MAX} selected
      </span>
      <Link href={`/compare?ids=${ids.map(encodeURIComponent).join(",")}`} className="inline-flex min-h-11 items-center font-medium text-primary hover:underline">
        Compare
      </Link>
      <button type="button" onClick={clear} className="min-h-11 text-muted-foreground hover:underline">
        Clear
      </button>
    </div>
  );
}
