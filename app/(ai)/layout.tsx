import { DiscoveryShell } from "@/components/discovery-shell";

export default function Layout({ children }: { children: React.ReactNode }) {
  return <DiscoveryShell ai>{children}</DiscoveryShell>;
}
