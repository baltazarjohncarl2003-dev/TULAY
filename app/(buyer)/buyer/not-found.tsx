import Link from "next/link";
import { EmptyState } from "@/components/common";
import { buttonVariants } from "@/components/ui/button";

// Renders inside the buyer layout, so the workspace frame stays on screen.
export default function BuyerNotFound() {
  return (
    <>
      <EmptyState as="h1" title="Page Not Found">
        <p>This page doesn&apos;t exist in your buyer workspace, or the link is out of date.</p>
        <div className="flex flex-wrap justify-center gap-2">
          <Link href="/buyer" className={buttonVariants()}>
            Go to Buyer Home
          </Link>
          <Link href="/buyer/orders" className={buttonVariants({ variant: "outline" })}>
            My Purchases
          </Link>
        </div>
      </EmptyState>
    </>
  );
}
