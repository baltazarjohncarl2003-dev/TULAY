"use client";

import Link from "next/link";
import "./globals.css";
import { Button, buttonVariants } from "@/components/ui/button";

// Replaces the root layout, so it must render its own html and body.
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en-PH">
      <body className="flex min-h-full flex-col">
        {/* No root layout here, so no metadata title either. */}
        <title>Something Went Wrong · BUYSON</title>
        <main id="main" className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-center gap-4 px-4 py-16 text-center">
          <h1 className="text-title tracking-tight">Something went wrong</h1>
          <p className="text-sm text-muted-foreground">
            Please try again. If it keeps happening, <Link href="/contact" className="text-primary underline">contact BUYSON support</Link>.
          </p>
          {error.digest && <p className="text-xs text-muted-foreground">Reference: {error.digest}</p>}
          <div className="flex flex-wrap justify-center gap-2">
            <Button onClick={() => reset()}>Try Again</Button>
            <Link href="/" className={buttonVariants()}>
              Go Home
            </Link>
          </div>
        </main>
      </body>
    </html>
  );
}
