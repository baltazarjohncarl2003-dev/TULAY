import { RoleGuard } from "@/components/role-guard";

export const metadata = { title: { default: "BUYSON Seller Center", template: "%s · BUYSON Seller Center" }, robots: { index: false } };

export default function SupplierLayout({ children }: { children: React.ReactNode }) {
  return (
    <RoleGuard role="supplier">
      {children}
    </RoleGuard>
  );
}
