"use client";

import Link from "next/link";
import { Button, buttonVariants } from "@/components/ui/button";

// Keeps the seller workspace frame on screen when a page fails to load.
export default function SupplierError({ error, retry }: { error: unknown; retry: () => void }) {
  const digest = error instanceof Error ? (error as Error & { digest?: string }).digest : undefined;
  return (
    <div role="alert" className="flex flex-col items-center gap-3 py-16 text-center">
      <h1 className="text-title tracking-tight">This Page Could Not Load</h1>
      <p className="text-sm text-muted-foreground">Check your connection and try again. If it keeps happening, contact BUYSON support.</p>
      {digest && <p className="text-xs text-muted-foreground">Reference: {digest}</p>}
      <div className="flex flex-wrap justify-center gap-2">
        <Button onClick={() => retry()}>Try Again</Button>
        <Link href="/supplier" className={buttonVariants({ variant: "outline" })}>
          Go to Seller Overview
        </Link>
      </div>
    </div>
  );
}
