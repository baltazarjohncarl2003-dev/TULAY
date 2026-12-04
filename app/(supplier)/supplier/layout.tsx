import { LogoSync } from "@/components/logo-sync";
import { RoleGuard } from "@/components/role-guard";

export const metadata = { robots: { index: false } };

export default function SupplierLayout({ children }: { children: React.ReactNode }) {
  return (
    <RoleGuard role="supplier">
      <LogoSync />
      {children}
    </RoleGuard>
  );
}
