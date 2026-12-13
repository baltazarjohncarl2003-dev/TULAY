import type { Database } from "@/lib/supabase/database.types";

export type SellerStatus = Database["public"]["Enums"]["supplier_status"];

/**
 * Why a seller cannot use a selling feature yet, in one wording for every seller page (F-SEL-008), with the one
 * action that moves them forward. null: verified, nothing to say. `none`: the account never applied.
 * Display only: the database enforces each state.
 */
export function sellerGate(status: SellerStatus | "none"): { title: string; text: string; action: { label: string; href: string } } | null {
  switch (status) {
    case "verified":
      return null;
    case "none":
      return {
        title: "Start selling first",
        text: "Apply to sell on BUYSON to list products, quote on buyer requests and receive orders.",
        action: { label: "Start Application", href: "/supplier/profile" },
      };
    // pending covers both "documents still missing" and "all in, waiting for BUYSON", so it fits both.
    case "pending":
      return {
        title: "Your store is not verified yet",
        text: "If any of the four required documents is missing, upload it on your Store Profile. Once all four are in, BUYSON reviews your application and you can sell after it is verified.",
        action: { label: "View Application", href: "/supplier/profile" },
      };
    case "under_review":
      return {
        title: "Your application is being reviewed",
        text: "BUYSON is checking your documents. You can sell once your business is verified.",
        action: { label: "View Application", href: "/supplier/profile" },
      };
    case "rejected":
      return {
        title: "Your application was not approved",
        text: "See the reason on your store profile, fix it and submit again.",
        action: { label: "Edit and Resubmit", href: "/supplier/profile" },
      };
    case "suspended":
      return {
        title: "Your store is suspended",
        text: "You cannot list products, quote or take new orders while your store is suspended. Contact BUYSON support to find out why.",
        action: { label: "Contact Support", href: "/contact" },
      };
    case "restricted":
      return {
        title: "Your store is restricted",
        text: "You cannot list products, quote or take new orders while your store is restricted. Contact BUYSON support to find out what to fix.",
        action: { label: "Contact Support", href: "/contact" },
      };
  }
}
