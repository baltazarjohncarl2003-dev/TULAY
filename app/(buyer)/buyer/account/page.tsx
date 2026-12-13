import { AccountForm } from "@/components/account-form";
import { PageHeader } from "@/components/common";
import { getMyProfile } from "@/lib/data/account";

export const metadata = { title: "Account" };

export default async function Page() {
  const profile = await getMyProfile();
  return (
    <>
      <PageHeader eyebrow="Account" title="Account" />
      <AccountForm profile={profile} role="buyer" section="personal" />
    </>
  );
}
