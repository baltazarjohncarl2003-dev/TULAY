"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  Boxes, CircleUserRound, Compass, FileText, LayoutDashboard, Menu, MessagesSquare,
  PackageCheck, Settings2, ShoppingBag, Wallet, type LucideIcon,
} from "lucide-react";
import { ROLE_NAV } from "@/components/nav";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { accountLinks, businessLinks, currentSection, sectionLinks } from "@/lib/workspaces";
import type { Side } from "@/lib/notifications";
import { cn } from "@/lib/utils";

const icons: Record<string, LucideIcon> = {
  Browse: Compass, Quotes: FileText, Purchases: ShoppingBag, Messages: MessagesSquare,
  Account: CircleUserRound, Overview: LayoutDashboard, Products: Boxes, "Sales Orders": PackageCheck,
  Finance: Wallet, Business: Settings2,
};

type NavProps = { side: Side; verified: boolean };

export function MarketNav({ side, verified }: NavProps) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const seller = side === "supplier";
  const items = ROLE_NAV[side].filter(item => !seller || verified || ["/supplier", "/supplier/profile"].includes(item.href));
  const section = currentSection(side, path);

  const links = (mobile: boolean) => (
    <>
      {items.slice(0, mobile && seller ? 4 : items.length).map(({ label, href }, index) => {
        const Icon = icons[label];
        return (
          <div key={href} className={mobile ? "min-w-0 flex-1" : ""}>
            {seller && !mobile && verified && (index === 1 || index === 5) && (
              <p className="mt-6 mb-2 px-3 text-micro font-semibold tracking-wider text-slate-300 uppercase">
                {index === 1 ? "Operations" : "Store"}
              </p>
            )}
            <Link href={href} prefetch={false} aria-current={href === section ? "page" : undefined}
              className={cn("flex items-center font-medium transition-colors",
                mobile ? "min-h-15 flex-col justify-center gap-1 text-micro text-muted-foreground aria-[current=page]:font-bold aria-[current=page]:text-primary"
                  : seller ? "min-h-11 gap-3 rounded-lg px-3 text-sm text-slate-200 hover:bg-white/10 aria-[current=page]:bg-white aria-[current=page]:font-semibold aria-[current=page]:text-ink"
                  : "min-h-12 gap-2 border-b-[3px] border-transparent px-4 text-sm text-muted-foreground hover:text-foreground aria-[current=page]:border-primary aria-[current=page]:font-semibold aria-[current=page]:text-primary")}>
              <Icon aria-hidden className="size-5" />
              {mobile && label === "Sales Orders" ? "Orders" : label}
            </Link>
          </div>
        );
      })}
    </>
  );

  return (
    <>
      {seller ? (
        <aside className="hidden w-60 shrink-0 bg-ink p-4 lg:block">
          <nav aria-label="Seller workspace" className="sticky top-24 flex max-h-[calc(100dvh-7rem)] flex-col gap-1 overflow-y-auto p-1">
            {links(false)}
          </nav>
        </aside>
      ) : (
        <nav aria-label="Buyer workspace" className="hidden border-t bg-background lg:block">
          <div className="mx-auto flex max-w-7xl items-center gap-3 px-4">{links(false)}
            <Link href="/search" className="ml-auto inline-flex min-h-11 items-center text-sm font-medium hover:underline">AI Mode</Link>
            {path !== "/buyer" && <Link href="/buyer/rfqs/new" className="ml-2 inline-flex min-h-11 items-center font-semibold text-primary hover:underline">Request quotations</Link>}
          </div>
        </nav>
      )}
      <nav aria-label="Workspace mobile" className="workspace-bottom fixed inset-x-0 bottom-0 z-40 flex border-t bg-background pb-[env(safe-area-inset-bottom)] lg:hidden">
        {links(true)}
        {seller && (
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger className={cn("flex min-w-0 flex-1 flex-col items-center justify-center gap-1 text-micro font-medium",
              !items.slice(0,4).some(i => i.href === section) && "font-bold text-primary")}>
              <Menu aria-hidden className="size-5" />More
            </DialogTrigger>
            <DialogContent>
              <DialogTitle>Seller tools</DialogTitle>
              <nav className="flex flex-col" aria-label="More seller tools">
                {[...items.slice(4), { href: "/supplier/account", label: "Account" }, { href: "/supplier/help", label: "Seller help" }].map(item => (
                  <Link key={item.href} href={item.href} onClick={() => setOpen(false)}
                    className="flex min-h-11 items-center rounded-lg px-2 font-medium hover:bg-muted">{item.label}</Link>
                ))}
              </nav>
            </DialogContent>
          </Dialog>
        )}
      </nav>
    </>
  );
}

export function SectionNav({ side, verified }: NavProps) {
  const path = usePathname();
  const links = side === "supplier" && !verified ? [] : sectionLinks(currentSection(side, path));
  if (!links.length || path === "/buyer" || path.includes("/orders/") || path.includes("/rfqs/") || path === "/buyer/cart") return null;
  return (
    <nav aria-label="Related pages" className="mb-5 flex flex-wrap gap-1 border-b">
      {links.map(([href, label]) => (
        <Link key={href} href={href} aria-current={href === path ? "page" : undefined}
          className="inline-flex min-h-11 items-center border-b-2 border-transparent px-3 text-sm font-medium text-muted-foreground hover:text-foreground aria-[current=page]:border-primary aria-[current=page]:text-primary">{label}</Link>
      ))}
    </nav>
  );
}

export function AccountMenu({ side, verified, name, children }: NavProps & { name: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const list = side === "buyer" ? accountLinks : verified ? businessLinks : businessLinks.filter((_, i) => [0, 4, 5].includes(i));
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger aria-label="Account menu" className="grid size-11 shrink-0 place-items-center rounded-full hover:bg-muted">
        <CircleUserRound aria-hidden className="size-6" />
      </DialogTrigger>
      <DialogContent>
        <DialogTitle>Account</DialogTitle>
        <p className="break-words font-medium">{side === "buyer" ? "Buying" : "Selling"} as {name}</p>
        <nav aria-label="Account settings" className="flex flex-col">
          {list.map(([href, label]) => <Link key={href} href={href} className="flex min-h-11 items-center rounded-md px-2 hover:bg-muted" onClick={() => setOpen(false)}>{label}</Link>)}
        </nav>
        {children}
      </DialogContent>
    </Dialog>
  );
}
