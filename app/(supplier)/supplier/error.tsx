"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function WorkspaceError({ reset }: { reset: () => void }) {
  return (
    <section role="alert" className="rounded-xl border bg-card p-6">
      <h1 className="text-title">This page could not load</h1>
      <p className="my-4">Try loading the page again. Check your connection if the problem continues.</p>
      <div className="flex flex-wrap items-center gap-4">
        <Button onClick={reset}>Try again</Button>
        <Link className="underline" href="/supplier/help">Seller help</Link>
      </div>
    </section>
  );
}
