import "server-only";

/**
 * One-click sign-in for the local seed accounts. Only when the dev server runs against the local Supabase
 * (`next dev` and a localhost database URL): never on a deployment, preview included.
 */
export function devLoginAllowed(): boolean {
  if (process.env.NODE_ENV !== "development") return false;
  try {
    const host = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").hostname;
    return host === "127.0.0.1" || host === "localhost";
  } catch {
    return false;
  }
}

export const DEV_ACCOUNTS = {
  buyer: { email: "buyer@tulay.test", label: "Buyer", detail: "Buyer workspace", home: "/buyer" },
  seller: { email: "supplier1@tulay.test", label: "Seller", detail: "Seller workspace · PrintHaus Manila (verified)", home: "/supplier" },
  newSeller: { email: "supplier@tulay.test", label: "Seller, no store yet", detail: "Has not applied to sell", home: "/supplier" },
  superAdmin: { email: "admin@tulay.test", label: "Super Admin", detail: "Admin, with the seed authenticator", home: "/admin" },
} as const;

export type DevAccount = keyof typeof DEV_ACCOUNTS;
