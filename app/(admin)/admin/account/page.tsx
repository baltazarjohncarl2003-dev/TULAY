import { AccountForm } from "@/components/account-form";
import { Notice, PageHeader } from "@/components/common";
import { requireRole } from "@/lib/auth";
import { getMyProfile } from "@/lib/data/account";
import { sentence } from "@/lib/format";

export const metadata = { title: "My Account" };

export default async function Page() {
  const [user, profile] = await Promise.all([requireRole("admin"), getMyProfile()]);
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="My Account" />
      <Notice>
        Your admin roles:{" "}
        <strong>{user.subRoles.length ? user.subRoles.map(sentence).join(", ") : "none yet. Ask a super admin to grant one."}</strong>
      </Notice>
      <AccountForm profile={profile} role="admin" section="personal" />
    </div>
  );
}
