import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowLeftIcon, ArrowLeftRightIcon, BellIcon, LogOutIcon, MessageSquareIcon, ShoppingCartIcon, StoreIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";
import { LogoMark } from "@/components/logo";
import { MessagesMenu } from "@/components/messages-menu";
import { ROLE_NAV } from "@/components/nav";
import { WorkspaceNav } from "@/components/workspace-nav";
import { signOut } from "@/app/(auth)/login/actions";
import { canAdmin, getSessionUser } from "@/lib/auth";
import { avatarUrl } from "@/lib/data/account";
import { countUnreadNotifications } from "@/lib/data/notifications";
import { getCart } from "@/lib/data/orders";
import type { Role } from "@/lib/types";

const ICON_LINK = cn(buttonVariants({ variant: "ghost", size: "icon" }), "relative [&_svg:not([class*='size-'])]:size-6");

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

async function NotificationsLink({ role }: { role: Role }) {
  // Each hub counts its own side; admins count everything.
  const unread = await countUnreadNotifications(role === "admin" ? null : role).catch(() => 0);
  return (
    <Link href={`/${role}/notifications`} aria-label={`Notifications, ${unread} unread`} className={ICON_LINK}>
      <BellIcon aria-hidden />
      {unread > 0 && <span aria-hidden className="absolute top-1.5 right-1.5 size-2.5 rounded-full bg-destructive ring-2 ring-background" />}
    </Link>
  );
}

const BAR_LINK =
  "inline-flex items-center gap-1 rounded-full px-2 py-1 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground";

/** The selling hub's way to see its own public page. Only a verified business has one. */
async function StorefrontLink() {
  const supplier = (await getSessionUser())?.supplier;
  if (supplier?.status !== "verified") return null;
  return (
    <Link href={`/suppliers/${supplier.id}`} className={BAR_LINK}>
      <StoreIcon aria-hidden="true" className="size-4" />
      <span className="sr-only md:not-sr-only">View my storefront</span>
    </Link>
  );
}

function AccountLinkView({ role, name, avatar }: { role: Role; name: string; avatar: string | null }) {
  return (
    <Link href={`/${role}/account`} aria-label={`My account: ${name}`} className="flex items-center gap-2 text-sm">
      {avatar ? (
        <Image src={avatar} alt="" width={32} height={32} className="size-8 rounded-full object-cover" />
      ) : (
        <span className="grid size-8 place-items-center rounded-full bg-primary font-semibold text-primary-foreground">
          {name.slice(0, 1).toUpperCase()}
        </span>
      )}
      <span className="hidden max-w-48 truncate lg:inline">{name}</span>
    </Link>
  );
}

async function AccountLink({ role }: { role: Role }) {
  const user = await getSessionUser();
  // Selling mode speaks as the business, not the person.
  const name = (role === "supplier" && (user?.supplier?.businessName || user?.businessName)) || user?.fullName || user?.email || "My account";
  return <AccountLinkView role={role} name={name} avatar={avatarUrl(user?.avatarPath ?? null)} />;
}

/** Admin pages the admin's sub-roles cannot use are hidden; the database still enforces them. */
async function AdminNav({ variant }: { variant: "mobile" | "sidebar" }) {
  const user = await getSessionUser();
  return <WorkspaceNav nav={ROLE_NAV.admin.filter((n) => !n.roles || (user !== null && canAdmin(user, ...n.roles)))} variant={variant} />;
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

function Nav({ role, variant }: { role: Role; variant: "mobile" | "sidebar" }) {
  if (role !== "admin") return <WorkspaceNav nav={ROLE_NAV[role]} variant={variant} />;
  return (
    <Suspense fallback={<WorkspaceNav nav={ROLE_NAV.admin.filter((n) => !n.roles)} variant={variant} />}>
      <AdminNav variant={variant} />
    </Suspense>
  );
}

/**
 * Signed-in layout: top bar + role sidebar (horizontal scroller on mobile). The frame reads no request data, so it
 * paints at once; counts, avatar and name stream in. Refreshes with router.refresh().
 */
export function WorkspaceShell({ role, children }: { role: Role; children: React.ReactNode }) {
  return (
    <div className="flex min-h-full flex-1 flex-col">
      <header className="sticky top-0 z-40 border-b bg-background/95 backdrop-blur">
        <div className="flex h-14 items-center gap-2 px-4 sm:gap-3">
          {/* Each hub's logo stays in that hub: only the Switch button changes sides. */}
          <Link href={role === "admin" ? "/" : `/${role}`} className="flex items-center gap-1.5 text-xl font-extrabold tracking-tight text-brand">
            <LogoMark className="h-8" />
            <span className="sr-only lg:not-sr-only">BUYSON</span>
          </Link>
          {role === "supplier" ? (
            // The marketplace is for buying; the selling hub links to its own public page instead.
            <Suspense fallback={null}>
              <StorefrontLink />
            </Suspense>
          ) : (
            <Link href="/marketplace" className={BAR_LINK}>
              <ArrowLeftIcon aria-hidden="true" className="size-4" />
              <span className="sr-only md:not-sr-only">Back to Marketplace</span>
            </Link>
          )}
          <span className="hidden rounded-full bg-accent px-2 py-0.5 text-xs font-medium capitalize text-accent-foreground sm:inline">
            {role} hub
          </span>
          <div className="ml-auto flex items-center gap-1 sm:gap-2">
            {/* Below sm, Switch and Log Out go icon-only (labels stay for screen readers) so the bar fits a 375 px phone. */}
            {role !== "admin" && (
              // Red pill to start selling, green pill to go back to buying (owner's spec).
              <Link
                href={role === "buyer" ? "/supplier" : "/buyer"}
                data-workspace-switch
                className={cn(
                  "inline-flex h-8 items-center gap-1.5 rounded-full border-2 bg-white px-2 text-sm font-semibold whitespace-nowrap transition-colors sm:px-3",
                  role === "buyer"
                    ? "border-primary text-primary hover:bg-primary/10"
                    : "border-success text-success hover:bg-success/10",
                )}
              >
                <ArrowLeftRightIcon aria-hidden="true" className="size-4 sm:hidden" />
                <span className="sr-only sm:not-sr-only">{role === "buyer" ? "Switch to Selling" : "Switch to Buying"}</span>
              </Link>
            )}
            {/* The cart is for buying only. */}
            {role === "buyer" && (
              <Suspense
                fallback={
                  <Link href="/buyer/cart" aria-label="Cart" className={ICON_LINK}>
                    <ShoppingCartIcon aria-hidden />
                  </Link>
                }
              >
                <CartLink />
              </Suspense>
            )}
            {role !== "admin" ? (
              <MessagesMenu href={`/${role}/messages`} variant="workspace" triggerClassName={ICON_LINK} side={role} />
            ) : (
              <Suspense fallback={null}>
                <AdminMessagesLink />
              </Suspense>
            )}
            <Suspense
              fallback={
                <Link href={`/${role}/notifications`} aria-label="Notifications" className={ICON_LINK}>
                  <BellIcon aria-hidden />
                </Link>
              }
            >
              <NotificationsLink role={role} />
            </Suspense>
            <Suspense fallback={<AccountLinkView role={role} name="My account" avatar={null} />}>
              <AccountLink role={role} />
            </Suspense>
            <form action={signOut}>
              <button type="submit" className={buttonVariants({ variant: "outline", size: "sm" })}>
                <LogOutIcon aria-hidden="true" className="sm:hidden" />
                <span className="sr-only sm:not-sr-only">Log Out</span>
              </button>
            </form>
          </div>
        </div>
        <Nav role={role} variant="mobile" />
      </header>
      <div className="flex flex-1">
        <aside className="hidden w-60 shrink-0 border-r bg-muted/30 p-3 lg:block">
          <Nav role={role} variant="sidebar" />
        </aside>
        <main id="main" tabIndex={-1} className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 sm:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
