import Link from "next/link";
import { EmptyState } from "@/components/common";
import { buttonVariants } from "@/components/ui/button";

// Renders inside the seller layout, so the workspace frame stays on screen.
export default function SupplierNotFound() {
  return (
    <>
      <EmptyState as="h1" title="Page Not Found">
        <p>This page doesn&apos;t exist in your seller workspace, or the link is out of date.</p>
        <div className="flex flex-wrap justify-center gap-2">
          <Link href="/supplier" className={buttonVariants()}>
            Go to Seller Overview
          </Link>
          <Link href="/supplier/orders" className={buttonVariants({ variant: "outline" })}>
            Sales Orders
          </Link>
        </div>
      </EmptyState>
    </>
  );
}
