import Link from "next/link";
import { Suspense } from "react";
import { BellIcon, MessageSquareIcon, ShieldCheckIcon, ShoppingBagIcon, ShoppingCartIcon, StoreIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";
import { AccountMenu, type AccountMenuLink } from "@/components/account-menu";
import { LogoMark } from "@/components/logo";
import { MessagesMenu } from "@/components/messages-menu";
import { ADMIN_NAV, BUYER_NAV, MOBILE_TABS, SELLER_NAV, SWITCH_LABEL, WORKSPACE_NAME, type NavGroup } from "@/components/nav";
import { WorkspaceBottomBar, WorkspaceSidebar, WorkspaceSubnav } from "@/components/workspace-nav";
import { SwitchGuard, WorkspaceSwitchLink } from "@/components/workspace-switch";
import { canAdmin, getSessionUser, type SessionUser } from "@/lib/auth";
import { avatarUrl } from "@/lib/data/account";
import { countUnreadNotifications } from "@/lib/data/notifications";
import { getCart } from "@/lib/data/orders";
import type { Role } from "@/lib/types";

const ICON_LINK = cn(buttonVariants({ variant: "ghost", size: "icon" }), "relative size-11 [&_svg:not([class*='size-'])]:size-6");

// Each piece that reads the session streams in on its own; a failed count or name never takes down the page.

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

function CartLinkFallback() {
  return (
    <Link href="/buyer/cart" aria-label="Cart" className={ICON_LINK}>
      <ShoppingCartIcon aria-hidden />
    </Link>
  );
}

async function NotificationsLink({ role }: { role: Role }) {
  // Each workspace counts its own side; admins count everything.
  const unread = await countUnreadNotifications(role === "admin" ? null : role).catch(() => 0);
  return (
    <Link href={`/${role}/notifications`} aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"} className={ICON_LINK}>
      <BellIcon aria-hidden />
      {unread > 0 && <span aria-hidden className="absolute top-1.5 right-1.5 size-2.5 rounded-full bg-destructive ring-2 ring-background" />}
    </Link>
  );
}

/** Seller phone "More" tab marker: the bell sits under More there (F-SHR-044). */
async function MoreUnread() {
  const unread = await countUnreadNotifications("supplier").catch(() => 0);
  if (!unread) return null;
  return (
    <>
      <span aria-hidden className="absolute top-2 right-[calc(50%-1rem)] size-2.5 rounded-full bg-destructive ring-2 ring-background" />
      <span className="sr-only">, {unread} unread notifications</span>
    </>
  );
}

export function Notifications({ role }: { role: Role }) {
  return (
    <Suspense
      fallback={
        <Link href={`/${role}/notifications`} aria-label="Notifications" className={ICON_LINK}>
          <BellIcon aria-hidden />
        </Link>
      }
    >
      <NotificationsLink role={role} />
    </Suspense>
  );
}

/** The store name the seller workspace speaks as. */
function storeName(user: SessionUser | null): string {
  return user?.supplier?.businessName || user?.businessName || "";
}

/** Where the switch goes and what it says. An account that has never applied to sell is offered Start Selling. */
export function switchFor(role: "buyer" | "supplier", user: SessionUser | null): { href: string; label: string } {
  if (role === "supplier") return { href: "/buyer", label: SWITCH_LABEL.supplier };
  return { href: "/supplier", label: user && !user.supplier ? "Start Selling" : SWITCH_LABEL.buyer };
}

const ACCOUNT_LINKS: Record<Role, AccountMenuLink[]> = {
  buyer: [
    { href: "/buyer/account", label: "Account" },
    { href: "/buyer/profile", label: "Business Details" },
    { href: "/buyer/addresses", label: "My Addresses" },
    { href: "/buyer/saved", label: "Saved" },
    { href: "/help", label: "Help" },
  ],
  supplier: [
    { href: "/supplier/account", label: "Account" },
    { href: "/supplier/profile", label: "Store Profile" },
    { href: "/supplier/addresses", label: "My Addresses" },
    { href: "/help", label: "Help" },
  ],
  admin: [{ href: "/admin/account", label: "My Account" }],
};

function accountMenuProps(role: Role, user: SessionUser | null) {
  const person = user?.fullName || user?.email || "My account";
  const store = storeName(user);
  const links = [...ACCOUNT_LINKS[role]];
  // Only a verified store has a public page.
  if (role === "supplier" && user?.supplier?.status === "verified") {
    links.splice(2, 0, { href: `/suppliers/${user.supplier.id}?preview=1`, label: "Preview Store", newTab: true });
  }
  return {
    name: role === "supplier" && store ? store : person,
    avatar: avatarUrl(user?.avatarPath ?? null),
    caption: role === "admin" ? "BUYSON Admin" : role === "supplier" ? `Selling as ${store || person}` : `Buying as ${person}`,
    links,
    switchTo: role === "admin" ? null : switchFor(role, user),
  };
}

export async function SessionAccountMenu({ role }: { role: Role }) {
  return <AccountMenu {...accountMenuProps(role, await getSessionUser())} />;
}

export function AccountMenuSlot({ role }: { role: Role }) {
  return (
    // Until the account is known the menu cannot say Start Selling or Switch, so it is a placeholder, not a button.
    <Suspense
      fallback={
        <span aria-hidden="true" className="grid size-11 place-items-center">
          <span className="size-8 animate-pulse rounded-full bg-muted" />
        </span>
      }
    >
      <SessionAccountMenu role={role} />
    </Suspense>
  );
}

async function SessionSwitch({ role }: { role: "buyer" | "supplier" }) {
  const s = switchFor(role, await getSessionUser());
  return <WorkspaceSwitchLink {...s} className="hidden lg:inline-flex" />;
}

async function StoreSuffix() {
  const name = storeName(await getSessionUser());
  return name ? (
    <span className="truncate font-medium opacity-90">
      <span className="sr-only sm:not-sr-only">· </span>
      {name}
    </span>
  ) : null;
}

const LABEL_STYLE: Record<Role, string> = {
  buyer: "bg-primary/10 text-primary",
  supplier: "bg-success/10 text-success",
  admin: "bg-muted text-foreground",
};

/**
 * Which workspace this is, on screen at every width (owner's rule: buyer UI or seller UI, never unclear).
 * Phones stack the store name under the words; wider screens put it on one line.
 */
export function WorkspaceLabel({ role }: { role: Role }) {
  const Icon = role === "buyer" ? ShoppingBagIcon : role === "supplier" ? StoreIcon : ShieldCheckIcon;
  return (
    <p
      data-workspace-label={role}
      className={cn("flex min-w-0 items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-semibold sm:text-sm", LABEL_STYLE[role])}
    >
      <Icon aria-hidden="true" className="size-4 shrink-0" />
      <span className="flex min-w-0 flex-col leading-tight sm:flex-row sm:gap-1">
        {role === "buyer" ? (
          // Phones stack the two words so the label fits beside the cart, bell and account menu at 320 px.
          <span className="flex flex-col sm:flex-row sm:gap-1">
            <span>Buyer</span> <span>workspace</span>
          </span>
        ) : (
          <span className="whitespace-nowrap">{role === "admin" ? "BUYSON Admin" : WORKSPACE_NAME[role]}</span>
        )}
        {role === "supplier" && (
          <Suspense fallback={null}>
            <StoreSuffix />
          </Suspense>
        )}
      </span>
    </p>
  );
}

/** Admin pages the admin's sub-roles cannot use are hidden; the database still enforces them. */
async function AdminNav({ variant }: { variant: "subnav" | "sidebar" }) {
  const user = await getSessionUser();
  const groups = [{ label: "Admin", items: ADMIN_NAV.filter((n) => !n.roles || (user !== null && canAdmin(user, ...n.roles))) }];
  return variant === "sidebar" ? <WorkspaceSidebar groups={groups} label="Admin" /> : <WorkspaceSubnav groups={groups} label="Admin" />;
}

async function AdminMessagesLink() {
  const user = await getSessionUser();
  if (!user || !canAdmin(user, "support")) return null;
  return (
    <Link href="/admin/messages" aria-label="Messages" className={ICON_LINK}>
      <MessageSquareIcon aria-hidden />
    </Link>
  );
}

const GROUPS: Record<"buyer" | "supplier", NavGroup[]> = { buyer: BUYER_NAV, supplier: SELLER_NAV };
const ADMIN_FALLBACK = [{ label: "Admin", items: ADMIN_NAV.filter((n) => !n.roles) }];

function Nav({ role, variant }: { role: Role; variant: "subnav" | "sidebar" }) {
  if (role === "admin") {
    return (
      <Suspense
        fallback={
          variant === "sidebar" ? <WorkspaceSidebar groups={ADMIN_FALLBACK} label="Admin" /> : <WorkspaceSubnav groups={ADMIN_FALLBACK} label="Admin" />
        }
      >
        <AdminNav variant={variant} />
      </Suspense>
    );
  }
  const label = WORKSPACE_NAME[role];
  return variant === "sidebar" ? <WorkspaceSidebar groups={GROUPS[role]} label={label} /> : <WorkspaceSubnav groups={GROUPS[role]} label={label} />;
}

/**
 * Signed-in layout: top bar with the workspace label, grouped sidebar (lg+), and below lg the current
 * destination's pages under the bar plus a bottom tab bar. The frame reads no request data, so it paints at once;
 * counts, names and the avatar stream in. Each workspace's logo stays in that workspace: only the labelled switch
 * (top bar on wide screens, account menu everywhere) crosses to the other side.
 */
export function WorkspaceShell({ role, children }: { role: Role; children: React.ReactNode }) {
  // Admins' logo leads to the storefront (owner, 2026-12-14); Overview is in their sidebar.
  const home = role === "admin" ? "/" : `/${role}`;
  return (
    <div className="flex min-h-full flex-1 flex-col">
      <header className="sticky top-0 z-40 border-b bg-background/95 backdrop-blur">
        <div className="flex h-16 items-center gap-2 px-3 sm:gap-3 sm:px-4">
          <Link href={home} aria-label={role === "admin" ? "BUYSON home" : `BUYSON, ${WORKSPACE_NAME[role]} home`} className="flex shrink-0 items-center gap-1.5 text-xl font-extrabold tracking-tight text-brand">
            <LogoMark className="h-8" />
            <span aria-hidden="true" className="hidden xl:inline">
              BUYSON
            </span>
          </Link>
          <WorkspaceLabel role={role} />
          {role === "supplier" && (
            // Seller search covers this store only, never the marketplace (phones reach it under Overview).
            <form action="/supplier/search" method="get" role="search" aria-label="Your store" className="ml-2 hidden max-w-sm flex-1 lg:flex">
              <label htmlFor="store-search" className="sr-only">
                Search your products, sales orders and quote requests
              </label>
              <input
                id="store-search"
                name="q"
                type="search"
                maxLength={80}
                placeholder="Search your store"
                className="h-9 w-full rounded-full border bg-background px-4 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </form>
          )}
          <div className="ml-auto flex shrink-0 items-center gap-0.5 sm:gap-1">
            {role !== "admin" && (
              <Suspense fallback={null}>
                <SessionSwitch role={role} />
              </Suspense>
            )}
            {role === "buyer" && (
              <Suspense fallback={<CartLinkFallback />}>
                <CartLink />
              </Suspense>
            )}
            {role === "admin" ? (
              <Suspense fallback={null}>
                <AdminMessagesLink />
              </Suspense>
            ) : (
              // The buyer's bottom bar has a Messages tab; the seller's does not, so the seller keeps the icon on phones.
              <div className={role === "buyer" ? "hidden sm:block" : undefined}>
                <MessagesMenu href={`/${role}/messages`} variant="workspace" triggerClassName={ICON_LINK} side={role} />
              </div>
            )}
            {/* Seller phones: Notifications sits under More (bottom bar), which leaves room for the store name. */}
            <div className={role === "supplier" ? "hidden sm:block" : undefined}>
              <Notifications role={role} />
            </div>
            <AccountMenuSlot role={role} />
          </div>
        </div>
        <Nav role={role} variant="subnav" />
      </header>
      <div className="flex flex-1">
        <aside className="hidden w-60 shrink-0 border-r bg-muted/30 p-3 lg:block">
          <Nav role={role} variant="sidebar" />
        </aside>
        <main id="main" tabIndex={-1} className={cn("mx-auto w-full max-w-5xl flex-1 px-4 py-6 sm:py-8", role !== "admin" && "pb-24 lg:pb-8")}>
          {children}
        </main>
      </div>
      {role !== "admin" && (
        <WorkspaceBottomBar tabs={MOBILE_TABS[role]} groups={GROUPS[role]} label={WORKSPACE_NAME[role]}
          more={role === "supplier"}
          moreBadge={
            role === "supplier" ? (
              <Suspense fallback={null}>
                <MoreUnread />
              </Suspense>
            ) : undefined
          }
        />
      )}
      <SwitchGuard />
    </div>
  );
}
