import { RoleGuard } from "@/components/role-guard";

export const metadata = { robots: { index: false } };

export default function BuyerLayout({ children }: { children: React.ReactNode }) {
  return <RoleGuard role="buyer">{children}</RoleGuard>;
}
