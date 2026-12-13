"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

function useSellerHelp() {
  return usePathname().startsWith("/supplier/help/");
}

/** Preserve the route's workspace throughout the shared help and policy text. */
export function HelpLink({ href, ...props }: { href: string; children: React.ReactNode; className?: string }) {
  return <Link {...props} href={useSellerHelp() ? "/supplier/help" + href : href} />;
}

export function HelpContent(props: { className: string; children: React.ReactNode }) {
  return useSellerHelp() ? <div {...props} /> : <main {...props} />;
}
