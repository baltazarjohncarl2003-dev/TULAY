import type { AdminSubRole } from "@/lib/auth";
import type { Role } from "@/lib/types";

/**
 * `roles`: admin sub-roles that may use the page (super_admin always may); omitted means every admin.
 * `match`: other path prefixes that belong to this item (detail pages living outside its href).
 */
export type NavItem = { href: string; label: string; roles?: AdminSubRole[]; newTab?: boolean; emphasis?: boolean; match?: string[] };
/** A sidebar group. A group with one item shows as a plain link. */
export type NavGroup = { label: string; items: NavItem[] };

/** The two workspaces one account moves between (admin is a separate, separately authorized context). */
export type Workspace = "buyer" | "supplier";

/** The words the shell shows for each side (docs/ui-audit/terminology.md). */
export const WORKSPACE_NAME: Record<Workspace, string> = { buyer: "Buyer workspace", supplier: "Seller workspace" };
export const SWITCH_LABEL: Record<Workspace, string> = {
  buyer: "Switch to Seller Workspace",
  supplier: "Switch to Buyer Workspace",
};

export const BUYER_NAV: NavGroup[] = [
  {
    label: "Browse",
    items: [
      { href: "/buyer", label: "Home" },
      { href: "/marketplace", label: "Products" },
      { href: "/suppliers", label: "Suppliers" },
      { href: "/search", label: "AI Mode" },
    ],
  },
  {
    label: "Quotes",
    items: [
      { href: "/buyer/rfqs", label: "My Quote Requests" },
      { href: "/buyer/rfqs/new", label: "Request Quotations" },
    ],
  },
  {
    label: "Purchases",
    items: [
      { href: "/buyer/orders", label: "My Purchases" },
      { href: "/buyer/claims", label: "Problems & Returns" },
      { href: "/buyer/cart", label: "Cart" },
    ],
  },
  {
    label: "Messages",
    items: [
      { href: "/buyer/messages", label: "Messages" },
      { href: "/buyer/notifications", label: "Notifications" },
    ],
  },
  {
    label: "Account",
    items: [
      { href: "/buyer/account", label: "Account" },
      { href: "/buyer/profile", label: "Business Details" },
      { href: "/buyer/addresses", label: "My Addresses" },
      { href: "/buyer/saved", label: "Saved" },
    ],
  },
];

export const SELLER_NAV: NavGroup[] = [
  {
    label: "Overview",
    items: [
      { href: "/supplier", label: "Overview" },
      { href: "/supplier/search", label: "Search" },
    ],
  },
  { label: "Products", items: [{ href: "/supplier/products", label: "Products" }] },
  {
    label: "Sales Orders",
    items: [
      { href: "/supplier/orders", label: "Sales Orders" },
      { href: "/supplier/claims", label: "Problems & Returns" },
    ],
  },
  {
    label: "Quotes",
    items: [
      // A quote request's own pages (/supplier/rfqs/[id], its quote form) open from Invitations.
      { href: "/supplier/invites", label: "Invitations", match: ["/supplier/rfqs"] },
      { href: "/supplier/requests", label: "Buyer Requests" },
      { href: "/supplier/quotes", label: "Quotes Sent" },
    ],
  },
  {
    label: "Messages",
    items: [
      { href: "/supplier/messages", label: "Messages" },
      { href: "/supplier/notifications", label: "Notifications" },
    ],
  },
  { label: "Finance", items: [{ href: "/supplier/payouts", label: "Payouts" }] },
  {
    label: "Business",
    items: [
      { href: "/supplier/profile", label: "Store Profile" },
      { href: "/supplier/addresses", label: "My Addresses" },
      { href: "/supplier/reviews", label: "Reviews" },
      { href: "/supplier/auto-matching", label: "Matching Preferences" },
      { href: "/supplier/account", label: "Account" },
    ],
  },
];

export const ADMIN_NAV: NavItem[] = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/products", label: "Review Products", roles: ["verifier"] },
  { href: "/admin/rfqs", label: "Quote Requests", roles: ["support"] },
  { href: "/admin/suppliers", label: "Supplier Reviews", roles: ["verifier"] },
  { href: "/admin/transactions", label: "Transactions", roles: ["support"] }, // selections are support-only (RLS)
  { href: "/admin/orders", label: "Orders", roles: ["finance", "support"] },
  { href: "/admin/claims", label: "Claims", roles: ["support", "finance"] },
  { href: "/admin/reviews", label: "Reviews", roles: ["support"] },
  { href: "/admin/shipments", label: "Shipments", roles: ["support", "finance"] },
  { href: "/admin/payments", label: "Payments", roles: ["finance", "support"] },
  { href: "/admin/payouts", label: "Payouts", roles: ["finance"] },
  { href: "/admin/ledger", label: "Ledger", roles: ["finance"] },
  { href: "/admin/users", label: "Users", roles: ["support"] },
  // Finance schedules commission and verifiers edit synonyms and banned terms on this page; it shows each only theirs.
  { href: "/admin/settings", label: "Settings", roles: ["finance", "verifier"] },
  { href: "/admin/delivery", label: "Delivery Rates", roles: ["super_admin"] },
  { href: "/admin/audit", label: "Audit Log", roles: ["super_admin"] },
  { href: "/admin/account", label: "My Account" },
  // The admin frame has no public header, so this is the way out to the storefront.
  { href: "/marketplace", label: "View Marketplace", newTab: true },
];

/** Every page a role's sidebar links to, flattened (tests and the admin filter use this). */
export const ROLE_NAV: Record<Role, NavItem[]> = {
  buyer: BUYER_NAV.flatMap((g) => g.items),
  supplier: SELLER_NAV.flatMap((g) => g.items),
  admin: ADMIN_NAV,
};

/** Phone bottom bar: one tab per destination. The seller's fifth tab ("More") opens the full menu instead. */
export type MobileTab = { label: string; href: string; group: string; icon: "home" | "quotes" | "purchases" | "messages" | "account" | "products" | "orders" };

export const MOBILE_TABS: Record<Workspace, MobileTab[]> = {
  buyer: [
    { label: "Browse", href: "/buyer", group: "Browse", icon: "home" },
    { label: "Quotes", href: "/buyer/rfqs", group: "Quotes", icon: "quotes" },
    { label: "Purchases", href: "/buyer/orders", group: "Purchases", icon: "purchases" },
    { label: "Messages", href: "/buyer/messages", group: "Messages", icon: "messages" },
    { label: "Account", href: "/buyer/account", group: "Account", icon: "account" },
  ],
  supplier: [
    { label: "Overview", href: "/supplier", group: "Overview", icon: "home" },
    { label: "Products", href: "/supplier/products", group: "Products", icon: "products" },
    { label: "Orders", href: "/supplier/orders", group: "Sales Orders", icon: "orders" },
    { label: "Quotes", href: "/supplier/invites", group: "Quotes", icon: "quotes" },
  ],
};

function matches(item: NavItem, pathname: string): number {
  // Longest prefix wins, so /buyer/rfqs/new does not also light up /buyer/rfqs.
  let best = -1;
  for (const p of [item.href, ...(item.match ?? [])]) {
    if (pathname === p || pathname.startsWith(p + "/")) best = Math.max(best, p.length);
  }
  return best;
}

/** The nav item and group for a path, or undefined when the path is in neither. */
export function activeNav(groups: NavGroup[], pathname: string): { group: NavGroup; item: NavItem } | undefined {
  let found: { group: NavGroup; item: NavItem } | undefined;
  let len = -1;
  for (const group of groups) {
    for (const item of group.items) {
      const m = matches(item, pathname);
      if (m > len) {
        len = m;
        found = { group, item };
      }
    }
  }
  return found;
}

export const SERVICES_HREF = "/marketplace?type=service";
export const POST_REQUEST_HREF = "/buyer/rfqs/new";
export const BUYER_REQUESTS_HREF = "/requests";

/** The public ribbon for guests. Signed-in buyers get BUYER_RIBBON; admins get neither request link. */
export const PUBLIC_NAV: NavItem[] = [
  { href: "/", label: "Home" },
  { href: "/search", label: "AI Mode", emphasis: true },
  { href: "/marketplace", label: "Products" },
  { href: SERVICES_HREF, label: "Services" },
  { href: "/suppliers", label: "Suppliers" },
  { href: POST_REQUEST_HREF, label: "Request Quotations" },
  { href: BUYER_REQUESTS_HREF, label: "Buyer Requests" },
  { href: "/how-it-works", label: "How It Works" },
];

/** The catalog ribbon inside the buyer workspace: no seller board, and the buyer's own quotes and purchases. */
export const BUYER_RIBBON: NavItem[] = [
  { href: "/search", label: "AI Mode", emphasis: true },
  { href: "/marketplace", label: "Products" },
  { href: SERVICES_HREF, label: "Services" },
  { href: "/suppliers", label: "Suppliers" },
  { href: POST_REQUEST_HREF, label: "Request Quotations" },
  { href: "/buyer/rfqs", label: "My Quote Requests" },
  { href: "/buyer/orders", label: "My Purchases" },
];

export type Audience = "guest" | "buyer" | "admin";

/** The ribbon for a visitor: Services only when one is live. */
export function publicNav(audience: Audience, hasServices: boolean): NavItem[] {
  const base =
    audience === "buyer"
      ? BUYER_RIBBON
      : PUBLIC_NAV.filter((n) => audience === "guest" || (n.href !== POST_REQUEST_HREF && n.href !== BUYER_REQUESTS_HREF));
  return base.filter((n) => hasServices || n.href !== SERVICES_HREF);
}
