import Link from "next/link";
import { Suspense } from "react";
import { AddToCart } from "@/components/add-to-cart";
import { buttonVariants } from "@/components/ui/button";
import { getSessionUser } from "@/lib/auth";
import type { Product } from "@/lib/types";

function BuyerActions({ product, rfqHref }: { product: Product; rfqHref: string }) {
  return (
    <>
      <AddToCart product={product} />
      <Link href={rfqHref} className={buttonVariants()}>
        Ask for a Quote
      </Link>
    </>
  );
}

async function ViewerActions({ product, rfqHref }: { product: Product; rfqHref: string }) {
  const viewer = await getSessionUser();
  // The database refuses both (money.sql: admins and own listings cannot be bought); don't offer them (F-PUB-013).
  if (viewer?.role === "admin") {
    return <p className="text-sm text-muted-foreground">Staff view: admin accounts cannot buy or ask for quotes.</p>;
  }
  if (viewer?.supplier?.id === product.supplierId) {
    return (
      <div className="flex flex-col gap-2 text-sm">
        <p>This is your listing. Buyers see Add to Cart and Ask for a Quote here.</p>
        <Link href="/supplier/products" className={buttonVariants({ variant: "outline" })}>
          Open Products in Seller Workspace
        </Link>
      </div>
    );
  }
  return <BuyerActions product={product} rfqHref={rfqHref} />;
}

/** Product page buy and quote controls, for the viewer: buyers and guests get them; admins and the listing's own store do not. */
export function ListingActions({ product, rfqHref }: { product: Product; rfqHref: string }) {
  return (
    <div className="flex flex-col gap-2">
      {/* A quiet placeholder, not live buttons: admins and owners must not see them flash, and a choice made in a
          fallback would be lost when the real form mounts. */}
      <Suspense fallback={<div aria-hidden="true" className="h-24 animate-pulse rounded-md bg-muted" />}>
        <ViewerActions product={product} rfqHref={rfqHref} />
      </Suspense>
    </div>
  );
}
