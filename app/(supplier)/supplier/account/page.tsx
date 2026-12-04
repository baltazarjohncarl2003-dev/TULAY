import { AccountForm } from "@/components/account-form";
import { getMyProfile } from "@/lib/data/account";
import { mySupplierId } from "@/lib/data/supplier";

export const metadata = { title: "My Account" };

export default async function Page() {
  const [profile, supplierId] = await Promise.all([getMyProfile(), mySupplierId()]);
  return <AccountForm profile={profile} role="supplier" supplierId={supplierId ?? undefined} />;
}
