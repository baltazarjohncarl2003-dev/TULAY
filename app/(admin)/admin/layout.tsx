import { RoleGuard } from "@/components/role-guard";

// Admin tab titles say "Admin" so they are not confused with the buyer and seller pages of the same name.
export const metadata = { title: { default: "BUYSON Admin", template: "%s · BUYSON Admin" }, robots: { index: false } };

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <RoleGuard role="admin">{children}</RoleGuard>;
}
