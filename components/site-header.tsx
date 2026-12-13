import Link from "next/link";
import { Suspense } from "react";
import { HeaderSearch } from "@/components/header-search";
import { LogoMark } from "@/components/logo";
import { MegaMenu } from "@/components/mega-menu";
import { BottomNavLinks, MainNavLinks, MobileMenu, type BottomTab, type NavLink } from "@/components/mobile-menu";
import { buttonVariants } from "@/components/ui/button";
import { POST_REQUEST_HREF, publicNav } from "@/components/nav";
import { liveCategories } from "@/lib/categories";
import { countLiveByCategory, getCatalogOverview } from "@/lib/data/catalog";
import { isSet, setOr, SITE } from "@/lib/site";

const STATIC_NAV = publicNav(null, false);
async function visitorNav() {
  const services = await getCatalogOverview().then(data => data.hasServices, () => false);
  return publicNav(null, services);
}

async function LiveMainNav() {
  return <MainNavLinks items={await visitorNav()} />;
}

const UTILITY_LINKS: NavLink[] = [
  { href: "/buyers", label: "For Buyers" },
  { href: "/sell", label: "Sell on BUYSON" },
  { href: "/contact", label: "Contact Us" },
];


const SIGNED_OUT = { utility: [{ href: "/login", label: "Sign in" }, { href: "/register", label: "Create Account" }] };
const tabs: BottomTab[] = [
  { key: "home", label: "Home", href: "/" },
  { key: "categories", label: "Categories", href: "/categories" },
  { key: "request", label: "Post Request", href: POST_REQUEST_HREF },
  { key: "messages", label: "Messages", href: "/login?next=/buyer/messages" },
  { key: "account", label: "Account", href: "/login?next=/buyer/account" },
];

function AuthButtons() {
  return (
    <div className="hidden items-center gap-2 md:flex">
      <Link href="/login" className={buttonVariants({ variant: "outline", size: "sm" }) + " whitespace-nowrap"}>
        Sign in
      </Link>
      <Link href="/register" className={buttonVariants({ size: "sm" }) + " whitespace-nowrap"}>
        Create Account
      </Link>
    </div>
  );
}


async function SessionMenu() {
  return <MobileMenu navItems={await visitorNav()} utilityLinks={[...UTILITY_LINKS, ...SIGNED_OUT.utility]} />;
}

async function LiveMegaMenu() {
  const counts = await countLiveByCategory().catch(() => null);
  return <MegaMenu categories={counts ? liveCategories(counts) : undefined} />;
}

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b bg-background">
      {/* md+: the search fills the space between logo and icons, all vertically centered. */}
      <div className="mx-auto flex h-16 w-full max-w-7xl items-center gap-4 px-4 md:grid md:h-20 md:grid-cols-[auto_minmax(0,1fr)_auto] md:items-center md:gap-8">
        <Link
          href="/"
          className="flex items-center gap-2 text-xl font-extrabold tracking-tight text-brand md:h-12 md:text-2xl lg:text-5xl"
        >
          <LogoMark className="h-9 lg:h-12" />
          BUYSON
        </Link>
        <HeaderSearch className="hidden w-full md:flex" />
        <div className="ml-auto flex items-center gap-3 md:ml-0 md:h-12">
          <Suspense
            fallback={<MobileMenu navItems={STATIC_NAV} utilityLinks={[...UTILITY_LINKS, ...SIGNED_OUT.utility]} />}
          >
            <SessionMenu />
          </Suspense>
          <AuthButtons />
        </div>
      </div>
      <div className="px-4 pb-2 md:hidden">
        <HeaderSearch className="w-full" />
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
    </header>
  );
}

export function MobileBottomNav() {
  return (
    <nav aria-label="Mobile" className="fixed inset-x-0 bottom-0 z-40 h-16 border-t bg-background md:hidden">
      <BottomNavLinks items={tabs} />
    </nav>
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
      { href: "/buyer/orders", label: "Order Tracking" },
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
    heading: "For Suppliers",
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
