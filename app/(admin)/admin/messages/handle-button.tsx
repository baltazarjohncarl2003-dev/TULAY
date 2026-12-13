"use client";

import { useServerAction } from "@/components/form";
import { Button } from "@/components/ui/button";
import { handleContactMessage } from "@/lib/actions/contact";

/** `name` is the sender, so each row's button has its own accessible name. */
export function HandleButton({ id, name }: { id: string; name: string }) {
  const { run, pending } = useServerAction();
  return (
    <Button size="sm" variant="outline" disabled={pending} onClick={() => run(() => handleContactMessage(id), "Marked handled")}>
      Mark Handled<span className="sr-only"> (message from {name})</span>
    </Button>
  );
}
