import { sessionKey } from "@/lib/workspaces";
import Link from "next/link";
import { Suspense } from "react";
import { BellIcon, LogOutIcon, MessageSquareIcon, Search, ShoppingCartIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";
import { LogoMark } from "@/components/logo";
import { MessagesMenu } from "@/components/messages-menu";
import { ROLE_NAV } from "@/components/nav";
import { HeaderSearch } from "@/components/header-search";
import { AccountMenu, MarketNav, SectionNav } from "@/components/market-nav";
import { WorkspaceNav } from "@/components/workspace-nav";
import { WorkspaceSwitch } from "@/components/workspace-switch";
import { SessionBoundary } from "@/components/session-boundary";
import { signOut } from "@/app/(auth)/login/actions";
import { canAdmin, type SessionUser } from "@/lib/auth";
import { hasUnreadNotifications } from "@/lib/data/notifications";
import { getCart } from "@/lib/data/orders";
import type { Role } from "@/lib/types";

const ICON_LINK = "relative inline-flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-muted [&_svg]:size-5";

async function CartLink() {
  const lines = await getCart().then((c) => c.length, () => 0);
  return (
    <Link href="/buyer/cart" aria-label={lines > 0 ? `Cart, ${lines} ${lines === 1 ? "line" : "lines"}` : "Cart"} className={ICON_LINK}>
      <ShoppingCartIcon aria-hidden />
      {lines > 0 && (
        <span className="absolute -top-0.5 -right-0.5 grid min-w-4 place-items-center rounded-full bg-primary px-1 text-micro leading-4 font-semibold text-primary-foreground">
          {lines > 99 ? "99+" : lines}
        </span>
      )}
    </Link>
  );
}

async function NotificationsLink({ role }: { role: Role }) {
  // Each hub counts its own side; admins count everything.
  const unread = await hasUnreadNotifications(role === "admin" ? null : role).catch(() => null);
  return (
    <Link href={`/${role}/notifications`} aria-label={unread ? "Notifications, unread updates" : "Notifications"} className={ICON_LINK}>
      <BellIcon aria-hidden />
      {unread && <span aria-hidden className="absolute top-1.5 right-1.5 size-2.5 rounded-full bg-destructive ring-2 ring-background" />}
    </Link>
  );
}


function Brand({ href }: { href: string }) {
  return (
    <Link href={href} className="inline-flex min-h-11 shrink-0 items-center gap-1.5 text-xl font-extrabold tracking-tight text-brand sm:text-2xl">
      <LogoMark className="h-7 sm:h-9" />BUYSON
    </Link>
  );
}

function Logout() {
  return (
    <form action={signOut}>
      <button type="submit" className={cn(buttonVariants({ variant: "outline" }), "min-h-11")}>
        <LogOutIcon aria-hidden />Log Out
      </button>
    </form>
  );
}

type Props = { user: SessionUser; children: React.ReactNode };

function AdminShell({ user, children }: Props) {
  const nav = ROLE_NAV.admin.filter(n => !n.roles || canAdmin(user, ...n.roles));
  return (
    <div className="flex min-h-full flex-1 flex-col">
      <SessionBoundary identity={sessionKey(user)} />
      <header className="sticky top-0 z-40 border-b bg-background">
        <div className="flex flex-wrap items-center gap-2 px-4 py-2">
          <Brand href="/admin" /><strong className="mr-auto">Admin</strong>
          {canAdmin(user, "support") && <Link href="/admin/messages" aria-label="Messages" className={ICON_LINK}><MessageSquareIcon /></Link>}
          <NotificationsLink role="admin" /><Link href="/admin/account">Account</Link><Logout />
        </div>
        <WorkspaceNav nav={nav} variant="mobile" />
      </header>
      <div className="flex flex-1">
        <aside className="hidden w-60 shrink-0 border-r bg-muted/30 p-3 lg:block"><WorkspaceNav nav={nav} variant="sidebar" /></aside>
        <main id="main" tabIndex={-1} className="mx-auto min-w-0 flex-1 px-4 py-6">{children}</main>
      </div>
    </div>
  );
}

function SellerSearch() {
  return (
    <form role="search" action="/supplier/search" className="flex min-h-11 w-full items-center gap-2 rounded-xl border border-input bg-background pl-3 focus-within:ring-2 focus-within:ring-ring">
      <input required type="search" name="q" maxLength={100} aria-label="Search products, sales orders or quotes" placeholder="Products, orders or quotes" className="min-w-0 flex-1 text-sm outline-none" />
      <button aria-label="Search store" type="submit" className={ICON_LINK}><Search aria-hidden /></button>
    </form>
  );
}

export function WorkspaceShell({ role, user, children, discovery = false }: Props & { role: Role; discovery?: boolean }) {
  if (role === "admin") return <AdminShell user={user}>{children}</AdminShell>;
  const seller = role === "supplier";
  const verified = user.supplier?.status === "verified";
  const name = (seller && user.supplier?.businessName) || user.fullName || user.email;
  const help = seller ? "/supplier/help" : "/help";
  const side = { side: role, verified };
  const content = discovery ? (
    <div id="main" tabIndex={-1} className="flex min-w-0 flex-1 flex-col">{children}</div>
  ) : (
    <main id="main" tabIndex={-1} className="flex-1 px-4 py-5 sm:py-7 lg:px-6">
      <SectionNav {...side} />
      {children}
    </main>
  );
  return (
    <div data-workspace={role} className="workspace flex min-w-0 flex-1 flex-col bg-surface pb-16 lg:pb-0">
      <SessionBoundary identity={sessionKey(user)} />
      <header className="workspace-header sticky top-0 z-40 border-b bg-background">
        <div className={cn("mx-auto grid w-full grid-cols-[1fr_auto] items-center gap-x-2 px-2 py-1 sm:px-4 lg:flex lg:min-h-20 lg:gap-4", !seller && "max-w-7xl")}>
          <Brand href={seller ? "/supplier" : "/buyer"} />
          <div className="col-span-2 row-start-2 flex min-w-0 items-center justify-between gap-1 border-t lg:contents">
            <div className="min-w-0 pl-1 text-meta font-semibold text-ink lg:max-w-52 lg:border-l lg:pl-4 lg:text-sm">
              <span className="whitespace-nowrap">{seller ? "Seller" : "Buyer"} workspace</span>
              {seller && <span className="line-clamp-2 text-meta font-medium wrap-anywhere text-muted-foreground" title={name}> · {user.supplier?.businessName || "Store setup"}</span>}
            </div>
            <div className="lg:order-3"><WorkspaceSwitch side={role} hasStore={!!user.supplier} /></div>
          </div>
          {(!seller || verified) && (
            <div className="col-span-2 row-start-3 mb-1 min-w-0 flex-1 lg:mb-0">
              {seller ? <SellerSearch /> : <HeaderSearch className="w-full" />}
            </div>
          )}
          <div className="ml-auto flex min-w-0 items-center lg:order-4">
            {!seller && <Suspense fallback={<Link className={ICON_LINK} href="/buyer/cart" aria-label="Cart"><ShoppingCartIcon /></Link>}><CartLink /></Suspense>}
            {(!seller || verified) && <MessagesMenu name={name} viewerId={user.id} key={role + user.id} href={`/${role}/messages`} variant={seller ? "site" : "workspace"} triggerClassName={cn(ICON_LINK, seller && "w-16 text-micro")} side={role} />}
            <Suspense fallback={<Link className={ICON_LINK} href={`/${role}/notifications`} aria-label="Notifications"><BellIcon /></Link>}>
              <NotificationsLink role={role} />
            </Suspense>
            <AccountMenu {...side} name={name}><Logout /></AccountMenu>
          </div>
        </div>
        {!seller && <MarketNav {...side} />}
      </header>
      <div className="flex min-w-0 flex-1">
        {seller && <MarketNav {...side} />}
        <div className={cn("mx-auto flex min-w-0 flex-1 flex-col", seller ? "max-w-6xl" : "max-w-7xl")}>
          {content}
          <footer className="mx-4 mt-auto flex flex-wrap items-center gap-x-5 border-t py-3 text-meta font-medium text-muted-foreground">
            <Link className="py-3 hover:underline" href={help}>{seller ? "Seller" : "Buyer"} help</Link>
            {["Contact", "Privacy", "Terms", "Returns"].map(label => (
              <Link key={label} className="py-3 hover:underline" href={`${seller ? "/supplier/help" : ""}/${label.toLowerCase()}`}>{label}</Link>
            ))}
          </footer>
        </div>
      </div>
    </div>
  );
}
