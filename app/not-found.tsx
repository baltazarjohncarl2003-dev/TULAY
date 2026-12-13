import Link from "next/link";
import { LogoMark } from "@/components/logo";
import { EmptyState } from "@/components/common";
import { buttonVariants } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main id="main" className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-center gap-6 px-4 py-12">
      <span className="flex items-center gap-2 text-2xl font-bold text-brand"><LogoMark className="h-9" />BUYSON</span>
      <EmptyState title="Page not found">
        <p>This link may be incorrect, or you may not have access.</p>
        <Link href="/login" className={buttonVariants()}>Return to your account</Link>
      </EmptyState>
    </main>
  );
}
