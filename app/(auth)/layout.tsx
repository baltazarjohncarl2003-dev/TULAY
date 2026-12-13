import Link from "next/link";
import { LogoMark } from "@/components/logo";

export const metadata = { robots: { index: false } };

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <header className="border-b px-4 py-4">
        <Link href="/" className="mx-auto flex w-fit items-center gap-2 text-2xl font-extrabold tracking-tight text-brand">
          <LogoMark className="h-9" />BUYSON
        </Link>
      </header>
      <div id="main" tabIndex={-1} className="flex flex-1 flex-col bg-surface">{children}</div>
      <footer className="flex justify-center gap-6 border-t py-5 text-sm">
        <Link href="/privacy">Privacy</Link><Link href="/terms">Terms</Link><Link href="/contact">Contact support</Link>
      </footer>
    </>
  );
}
