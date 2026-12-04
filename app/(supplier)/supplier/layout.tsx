import { Suspense } from "react";
import { RoleGuard } from "@/components/role-guard";
import { adoptAvatarAsLogo } from "@/lib/supplier-logo";

export const metadata = { robots: { index: false } };

export default function SupplierLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <RoleGuard role="supplier">{children}</RoleGuard>
      <Suspense>
        <AdoptAvatarAsLogo />
      </Suspense>
    </>
  );
}

/** Gives a supplier without a logo its owner's profile picture, once; renders nothing and never holds up the page. */
async function AdoptAvatarAsLogo() {
  await adoptAvatarAsLogo();
  return null;
}
