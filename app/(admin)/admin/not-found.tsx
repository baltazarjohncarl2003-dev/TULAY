import Link from "next/link";
import { EmptyState } from "@/components/common";
import { buttonVariants } from "@/components/ui/button";

// Renders inside the admin layout, so the admin shell stays on screen.
export default function AdminNotFound() {
  return (
    <>
      <EmptyState as="h1" title="Page Not Found">
        <p>This admin page doesn&apos;t exist, or your admin role can&apos;t open it.</p>
        <Link href="/admin" className={buttonVariants()}>
          Go to Admin Overview
        </Link>
      </EmptyState>
    </>
  );
}
