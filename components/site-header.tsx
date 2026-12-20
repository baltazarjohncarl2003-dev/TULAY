import { MessageSquareIcon, ShoppingCartIcon, UserIcon } from "lucide-react";
import Link from "next/link";
import { cache, Suspense } from "react";
import { HeaderSearch } from "@/components/header-search";
import { LogoMark } from "@/components/logo";
import { MegaMenu } from "@/components/mega-menu";
import { MessagesMenu } from "@/components/messages-menu";
import { BottomNavLinks, MainNavLinks, MobileMenu, type BottomTab, type NavLink } from "@/components/mobile-menu";
import { BUYER_NAV, BUYER_RIBBON, MOBILE_TABS, POST_REQUEST_HREF, publicNav, WORKSPACE_NAME, type Audience } from "@/components/nav";
import { WorkspaceBottomBar } from "@/components/workspace-nav";
import { Notifications, SessionAccountMenu, WorkspaceLabel } from "@/components/workspace-shell";
import { SignInLinks } from "@/components/sign-in-links";
import { SwitchGuard } from "@/components/workspace-switch";
import { liveCategories } from "@/lib/categories";
import { getSessionUser } from "@/lib/auth";
import { countLiveByCategory, getCatalogOverview } from "@/lib/data/catalog";
import { getCart } from "@/lib/data/orders";
import { isSet, setOr, SITE } from "@/lib/site";

/** Static-shell ribbon: only the links guests and buyers share, so neither sees the other's links flash. */
const STATIC_NAV = publicNav("guest", false).filter((n) => BUYER_RIBBON.some((b) => b.href === n.href));

/**
 * Who the public pages are framed for. Signed-in accounts other than admins browse the catalog inside the buyer
 * workspace (owner's decision, 2026-12-13): buyer label, buyer menu, cart. Selling happens in /supplier only.
 */
const sessionAudience = cache(async (): Promise<Audience> => {
  const user = await getSessionUser();
  return !user ? "guest" : user.role === "admin" ? "admin" : "buyer";
});

/** The ribbon for this request: Services only when one is live. */
const visitorNav = cache(async () => {
  const [audience, hasServices] = await Promise.all([
    sessionAudience(),
    // On a failed read, keep Services visible (like the mega menu shows every category) and say so in the logs.
    getCatalogOverview()
      .then((o) => o.hasServices)
      .catch((e: unknown) => {
        console.error("Header: catalog read failed; showing Services", e);
        return true;
      }),
  ]);
  return publicNav(audience, hasServices);
});

async function LiveMainNav() {
  return <MainNavLinks items={await visitorNav()} />;
}

const UTILITY_LINKS: Record<Exclude<Audience, "buyer">, NavLink[]> = {
  guest: [
    { href: "/buyers", label: "For Buyers" },
    { href: "/sell", label: "Sell on BUYSON" },
    { href: "/contact", label: "Contact Us" },
    { href: "/login", label: "Sign In" },
    { href: "/register", label: "Create Account" },
  ],
  admin: [
    { href: "/admin", label: "Admin" },
    { href: "/contact", label: "Contact Us" },
  ],
};

const ICON_ITEM = "hidden flex-col items-center gap-0.5 text-micro leading-none text-muted-foreground hover:text-foreground md:flex";

/** Guests' phone tabs. Messages and Account lead to sign-in. */
const GUEST_TABS: BottomTab[] = [
  { key: "home", label: "Home", href: "/" },
  { key: "categories", label: "Categories", href: "/categories" },
  { key: "request", label: "Get Quotes", href: POST_REQUEST_HREF },
  { key: "messages", label: "Messages", href: "/login" },
  { key: "account", label: "Account", href: "/login" },
];

/** Signed out: Sign In and Create Account, keeping the current page to come back to. */
function AuthButtons() {
  return (
    <Suspense fallback={null}>
      <SignInLinks />
    </Suspense>
  );
}

/** Cart link with a line count (shown on phones too: the bottom bar has no cart tab). */
async function CartLink() {
  const lines = await getCart().then((c) => c.length, () => 0);
  return (
    <Link
      href="/buyer/cart"
      aria-label={lines > 0 ? `Cart, ${lines} ${lines === 1 ? "line" : "lines"}` : "Cart"}
      className="relative inline-flex size-11 items-center justify-center gap-2 rounded-full text-primary transition-colors hover:bg-primary/10 md:w-auto md:border-2 md:border-primary md:px-4 md:text-sm md:font-semibold md:hover:bg-primary md:hover:text-primary-foreground"
    >
      <ShoppingCartIcon className="size-6" aria-hidden="true" />
      <span className="hidden md:inline">Cart</span>
      {lines > 0 && (
        <span className="absolute -top-1.5 -right-1.5 min-w-4 rounded-full bg-primary px-1 py-0.5 text-center text-micro font-semibold text-primary-foreground ring-2 ring-background">
          {lines}
        </span>
      )}
    </Link>
  );
}

/** Right side of the bar for this visitor. */
async function SessionActions() {
  const audience = await sessionAudience();
  if (audience === "guest") return <AuthButtons />;
  if (audience === "admin") {
    return (
      <>
        <Link href="/admin/messages" className={ICON_ITEM}>
          <MessageSquareIcon className="size-5" aria-hidden="true" />
          Messages
        </Link>
        <Link href="/admin" className={ICON_ITEM}>
          <UserIcon className="size-5" aria-hidden="true" />
          Admin
        </Link>
      </>
    );
  }
  return (
    <>
      <CartLink />
      <div className="hidden md:block">
        <MessagesMenu href="/buyer/messages" variant="site" triggerClassName={ICON_ITEM} side="buyer" />
      </div>
      <Notifications role="buyer" />
      <SessionAccountMenu role="buyer" />
    </>
  );
}

/** Buyer workspace label beside the logo, for signed-in buyers only. */
async function SessionLabel() {
  return (await sessionAudience()) === "buyer" ? <WorkspaceLabel role="buyer" /> : null;
}

function LogoLink({ href }: { href: string }) {
  return (
    // The word is hidden on phones, so the link carries its own name there.
    <Link href={href} aria-label={href === "/" ? "BUYSON home" : "BUYSON, Buyer workspace home"} className="flex shrink-0 items-center gap-2 text-xl font-extrabold tracking-tight text-brand md:h-12 md:text-2xl lg:text-5xl">
      <LogoMark className="h-9 lg:h-12" />
      <span className="hidden sm:inline">BUYSON</span>
    </Link>
  );
}

/** The buyer workspace's logo goes to the buyer home; guests and admins go to the public home. */
async function SessionLogo() {
  return <LogoLink href={(await sessionAudience()) === "buyer" ? "/buyer" : "/"} />;
}

/** Phone menu for guests and admins. Signed-in buyers use the bottom bar and the account menu instead. */
async function SessionMenu() {
  const [audience, nav] = await Promise.all([sessionAudience(), visitorNav()]);
  return audience === "buyer" ? null : <MobileMenu navItems={nav} utilityLinks={UTILITY_LINKS[audience]} />;
}

function GuestBottomBar() {
  return (
    <nav aria-label="Mobile" className="fixed inset-x-0 bottom-0 z-40 h-16 border-t bg-background md:hidden">
      <BottomNavLinks items={GUEST_TABS} />
    </nav>
  );
}

/** Guests get the public tabs; signed-in buyers the buyer workspace's own tab bar; admins none. */
async function SessionBottomBar() {
  const audience = await sessionAudience();
  if (audience === "buyer") {
    return <WorkspaceBottomBar tabs={MOBILE_TABS.buyer} groups={BUYER_NAV} label={WORKSPACE_NAME.buyer} more={false} hideFrom="md" />;
  }
  return audience === "guest" ? <GuestBottomBar /> : null;
}

/** Falls back to every category when the catalog can't be read (CI builds with no database, a Supabase hiccup). */
async function LiveMegaMenu() {
  const counts = await countLiveByCategory().catch(() => null);
  return <MegaMenu categories={counts ? liveCategories(counts) : undefined} />;
}

/** Search suggestions name only categories with live listings (F-SHR-041); every category until the counts load. */
async function LiveHeaderSearch({ className }: { className: string }) {
  const counts = await countLiveByCategory().catch(() => null);
  return <HeaderSearch className={className} categories={counts ? liveCategories(counts) : undefined} />;
}

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b bg-background">
      {/* md+: the search fills the space between logo and icons, all vertically centered. */}
      <div className="mx-auto flex h-16 w-full max-w-7xl items-center gap-2 px-3 sm:gap-4 sm:px-4 md:grid md:h-20 md:grid-cols-[auto_minmax(0,1fr)_auto] md:items-center md:gap-8">
        <div className="flex min-w-0 items-center gap-2">
          <Suspense fallback={<LogoLink href="/" />}>
            <SessionLogo />
          </Suspense>
          <Suspense fallback={null}>
            <SessionLabel />
          </Suspense>
        </div>
        <Suspense fallback={<HeaderSearch className="hidden w-full md:flex" />}>
          <LiveHeaderSearch className="hidden w-full md:flex" />
        </Suspense>
        <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-3 md:ml-0 md:h-12">
          <Suspense fallback={null}>
            <SessionMenu />
          </Suspense>
          {/* No fallback: a signed-in visitor must not see Sign in flash before the session is read. */}
          <Suspense fallback={null}>
            <SessionActions />
          </Suspense>
        </div>
      </div>
      <div className="px-4 pb-2 md:hidden">
        <Suspense fallback={<HeaderSearch className="w-full" />}>
          <LiveHeaderSearch className="w-full" />
        </Suspense>
      </div>
      <div className="hidden h-12 border-t md:block">
        <div className="relative mx-auto flex h-full w-full max-w-7xl items-center gap-6 px-4">
          <Suspense fallback={<MegaMenu />}>
            <LiveMegaMenu />
          </Suspense>
          {/* Tablets (md to lg) can't fit every link: the row scrolls sideways; the hamburger is phone-only. */}
          <nav
            aria-label="Main"
            className="flex min-w-0 items-center gap-6 self-stretch overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            <Suspense fallback={<MainNavLinks items={STATIC_NAV} />}>
              <LiveMainNav />
            </Suspense>
          </nav>
        </div>
      </div>
      <SwitchGuard />
    </header>
  );
}

export function MobileBottomNav() {
  return (
    <Suspense fallback={null}>
      <SessionBottomBar />
    </Suspense>
  );
}

const FOOTER_LINKS: { heading: string; links: { href: string; label: string }[] }[] = [
  {
    heading: "Customer Service",
    links: [
      { href: "/help", label: "Help Centre" },
      { href: "/how-it-works", label: "How It Works" },
      { href: "/returns", label: "Returns and Refunds" },
      { href: "/how-we-verify", label: "How We Verify Suppliers" },
      { href: "/buyer/orders", label: "Track a Purchase" },
      { href: "/contact", label: "Contact Us" },
    ],
  },
  {
    heading: "About BUYSON",
    links: [
      { href: "/about", label: "About Us" },
      { href: "/buyers", label: "Why Buy on BUYSON" },
      { href: "/marketplace", label: "Explore Products" },
      { href: "/suppliers", label: "Find Suppliers" },
      { href: "/categories", label: "Browse Categories" },
    ],
  },
  {
    heading: "For Sellers",
    links: [
      { href: "/sell", label: "Sell on BUYSON" },
      { href: "/requests", label: "Buyer Requests" },
      { href: "/supplier", label: "Seller Workspace" },
    ],
  },
  {
    heading: "Legal",
    links: [
      { href: "/privacy", label: "Privacy Policy" },
      { href: "/terms", label: "Terms and Conditions" },
      { href: "/contact?topic=privacy", label: "Data Privacy Requests" },
    ],
  },
];

export function SiteFooter() {
  return (
    <footer className="mt-auto bg-ink pb-16 text-ink-foreground md:pb-0">
      <div className="mx-auto grid w-full max-w-7xl gap-8 px-4 py-10 sm:grid-cols-2 lg:grid-cols-[1.5fr_repeat(4,1fr)]">
        <div className="flex flex-col gap-2 text-sm">
          <Link href="/" className="flex items-center gap-2 text-xl font-extrabold tracking-tight text-white">
            <LogoMark className="h-9" />
            BUYSON
          </Link>
          <p className="opacity-70">{SITE.tagline}</p>
        </div>
        {FOOTER_LINKS.map((col) => (
          <nav key={col.heading} aria-label={col.heading} className="flex flex-col gap-2 text-sm">
            <h2 className="font-semibold">{col.heading}</h2>
            {col.links.map((l) => (
              <Link key={l.label} href={l.href} prefetch={false} className="opacity-70 hover:opacity-100">
                {l.label}
              </Link>
            ))}
          </nav>
        ))}
      </div>
      <div className="border-t border-white/15">
        <div className="mx-auto flex w-full max-w-7xl flex-col gap-1 px-4 py-4 text-xs opacity-70 sm:flex-row sm:justify-between">
          <span>© 2026 {setOr(SITE.legalName, SITE.name)}. All rights reserved.</span>
          <span>
            We process personal data under the Data Privacy Act of 2012 (RA 10173).
            {isSet(SITE.dpoEmail) && ` DPO: ${SITE.dpoEmail}`}
          </span>
        </div>
      </div>
    </footer>
  );
}
