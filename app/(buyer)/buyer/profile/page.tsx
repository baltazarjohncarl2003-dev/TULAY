import { AccountForm } from "@/components/account-form";
import { PageHeader } from "@/components/common";
import { getMyProfile } from "@/lib/data/account";

export const metadata = { title: "Business Details" };

export default async function Page() {
  const profile = await getMyProfile();
  return (
    <>
      <PageHeader eyebrow="Account" title="Business Details" />
      <AccountForm profile={profile} role="buyer" section="business" />
    </>
  );
}
