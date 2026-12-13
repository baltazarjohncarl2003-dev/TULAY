import type { SessionUser } from "./auth";
import type { Side } from "./notifications";

/** Only a change detector. Resource authorization is always checked independently. */
export function sessionKey(user: SessionUser | null): string | null {
  if (!user || user.status !== "active") return null;
  return [user.id, user.role, user.supplier?.id, user.supplier?.status, user.role === "admin" ? user.aal : ""].join("/");
}

export function currentSection(side: Side, path: string): string {
  const segment = path.split("/")[2] ?? "";
  if (side === "buyer") {
    if (!path.startsWith("/buyer/")) return "/buyer";
    if (["cart", "claims", "orders"].includes(segment)) return "/buyer/orders";
    if (["messages", "rfqs"].includes(segment)) return "/buyer/" + segment;
    return "/buyer/account";
  }
  if (["rfqs", "requests", "invites"].includes(segment)) return "/supplier/quotes";
  if (segment === "claims") return "/supplier/orders";
  if (["auto-matching", "reviews", "account", "help", "notifications"].includes(segment)) return "/supplier/profile";
  return segment ? "/supplier/" + segment : "/supplier";
}

export function switchTarget(side: Side, hasStore: boolean) {
  if (side === "supplier") return { href: "/buyer", label: "Switch to Buyer workspace" };
  return hasStore
    ? { href: "/supplier", label: "Switch to Seller workspace" }
    : { href: "/supplier/profile", label: "Start selling" };
}

export const accountLinks = [
  ["/buyer/account", "Personal details"], ["/buyer/profile", "Business profile"],
  ["/buyer/addresses", "Delivery addresses"], ["/buyer/saved", "Saved items"],
  ["/buyer/notifications", "Notifications"], ["/help", "Buyer help"],
] as const;

export const businessLinks = [
  ["/supplier/profile", "Store profile"], ["/supplier/profile#ninjavan", "Pickup address"],
  ["/supplier/auto-matching", "Request matching"], ["/supplier/reviews", "Reviews"],
  ["/supplier/account", "Account"], ["/supplier/help", "Seller help"],
] as const;

export function sectionLinks(section: string): readonly (readonly [string, string])[] {
  switch (section) {
    case "/buyer/account": return accountLinks;
    case "/buyer/orders": return [["/buyer/orders", "My purchases"], ["/buyer/claims", "Claims"]];
    case "/buyer/rfqs": return [["/buyer/rfqs", "Quotes received"], ["/buyer/rfqs/new", "Request quotations"]];
    case "/buyer": return [["/marketplace", "Products"], ["/suppliers", "Suppliers"], ["/categories", "Categories"], ["/search", "AI Mode"]];
    case "/supplier/quotes": return [["/supplier/quotes", "Quotes sent"], ["/supplier/invites", "Invitations"], ["/supplier/requests", "Buyer requests"]];
    case "/supplier/orders": return [["/supplier/orders", "Sales orders"], ["/supplier/claims", "Claims"]];
    case "/supplier/profile": return businessLinks;
    default: return [];
  }
}
