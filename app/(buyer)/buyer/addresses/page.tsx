import Link from "next/link";
import { PageHeader } from "@/components/common";
import { buttonVariants } from "@/components/ui/button";
import { listMyAddresses, listProvinces } from "@/lib/data/orders";
import { safeNextPath } from "@/lib/next-path";
import { AddressBook } from "./address-book";

export const metadata = { title: "Delivery Addresses" };

export default async function AddressesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [addresses, provinces, sp] = await Promise.all([listMyAddresses(), listProvinces(), searchParams]);
  // Pages that send buyers here mid-checkout pass ?next= so they can return.
  const next = safeNextPath(sp.next);
  return (
    <>
      <PageHeader
        eyebrow="Account"
        title="Delivery Addresses"
        actions={
          next && (
            <Link href={next} className={buttonVariants({ variant: "outline", size: "sm" })}>
              ← Back
            </Link>
          )
        }
      />
      <AddressBook addresses={addresses} provinces={provinces} />
    </>
  );
}
