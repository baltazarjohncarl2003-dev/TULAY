"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTransition } from "react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { respondToBoardRequest } from "@/lib/actions/board";

/**
 * The board's action for one request. On the seller's own Buyer Requests page it stays inside the seller workspace;
 * on the public board (buyer frame when signed in) every label names the seller workspace it leads to.
 * The database decides whether a signed-in account may quote.
 */
export function RespondButton({
  rfqId,
  responded,
  isSupplier,
}: {
  rfqId: string;
  responded: boolean | null;
  isSupplier: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const inSellerWorkspace = usePathname().startsWith("/supplier");
  const where = inSellerWorkspace ? "" : " in Seller Workspace";

  if (responded === null) {
    return (
      <Link href="/login?next=/requests" className={buttonVariants({ size: "sm" })}>
        Sign In to Quote
      </Link>
    );
  }
  // A request this store already joined stays reachable, even if the store can no longer quote.
  if (responded) {
    return (
      <Link href={`/supplier/rfqs/${rfqId}`} className={buttonVariants({ variant: "outline", size: "sm" })}>
        {inSellerWorkspace ? "Open Quote Request" : "Open in Seller Workspace"}
      </Link>
    );
  }
  // Inside the seller workspace the page already explains why this store cannot quote (sellerGate notice).
  if (!isSupplier && inSellerWorkspace) return null;
  if (!isSupplier) {
    // One account buys and sells: onboarding is in the seller workspace, not the marketing page.
    return (
      <Link href="/supplier" className={buttonVariants({ variant: "outline", size: "sm" })}>
        Start Selling to Quote
      </Link>
    );
  }

  function onClick() {
    startTransition(async () => {
      let res;
      try {
        res = await respondToBoardRequest(rfqId);
      } catch {
        toast.error("Could not reach the server. Check your connection and try again.");
        return;
      }
      if (res.ok) {
        toast.success("Added to your Invitations");
        router.push(`/supplier/rfqs/${rfqId}/quote`);
      } else {
        toast.error(res.error);
      }
    });
  }

  return (
    <Button size="sm" disabled={pending} onClick={onClick}>
      Start a Quote{where}
    </Button>
  );
}
