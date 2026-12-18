import { getSessionUser } from "@/lib/auth";
import { listMyAddresses, listProvinces } from "@/lib/data/orders";
import { getMyNinjaVan } from "@/lib/data/supplier";
import { safeNextPath } from "@/lib/next-path";
import { AddressBook } from "./address-book";

export const metadata = { title: "My Addresses" };

export default async function AddressesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const userP = getSessionUser();
  const isVerifiedP = userP.then((u) => u?.supplier?.status === "verified");
  const [addresses, provinces, sp, isVerifiedSupplier, pickup] = await Promise.all([
    listMyAddresses(),
    listProvinces(),
    searchParams,
    isVerifiedP,
    isVerifiedP.then((v) => (v ? getMyNinjaVan().then((n) => n.pickup) : null)),
  ]);
  return (
    <AddressBook
      addresses={addresses}
      provinces={provinces}
      isVerifiedSupplier={isVerifiedSupplier}
      pickupAddressId={pickup?.address_id ?? null}
      // Pages that send buyers here mid-checkout pass ?next= so they can return.
      backHref={safeNextPath(sp.next)}
    />
  );
}
