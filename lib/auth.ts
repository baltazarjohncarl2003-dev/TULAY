import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { hubFor, MODE_COOKIE, parseMode } from "@/lib/mode";
import { PATH_HEADER, safeNextPath } from "@/lib/next-path";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/supabase/database.types";

export type UserRole = Database["public"]["Enums"]["user_role"];

export type SessionUser = {
  id: string;
  email: string;
  role: UserRole;
  status: Database["public"]["Enums"]["account_status"];
  fullName: string;
  /** "aal2" once the user has passed MFA in this session. */
  aal: string | null;
  /** Admin sub-roles held (empty for non-admins). The database enforces them; the UI only hides what would fail. */
  subRoles: AdminSubRole[];
  /** Path in the public avatars bucket, or null. */
  avatarPath: string | null;
  /** The profile's business name ("" when not given). */
  businessName: string;
  /** The account's supplier (selling) record, any status; null until they apply. */
  supplier: { id: string; status: Database["public"]["Enums"]["supplier_status"]; businessName: string } | null;
};

export type AdminSubRole = Database["public"]["Enums"]["admin_sub_role"];

/** True when an admin may use a feature needing one of `roles` (super_admin may do everything). */
export function canAdmin(user: Pick<SessionUser, "subRoles">, ...roles: AdminSubRole[]): boolean {
  return user.subRoles.includes("super_admin") || roles.some((r) => user.subRoles.includes(r));
}

/** The user id inside a JWT, unverified (null when unreadable). */
function tokenSubject(token: string): string | null {
  try {
    const sub: unknown = JSON.parse(Buffer.from(token.split(".")[1] ?? "", "base64url").toString()).sub;
    return typeof sub === "string" ? sub : null;
  } catch {
    return null;
  }
}

/**
 * The signed-in user with everything pages ask about identity (profile, avatar, supplier record, admin roles),
 * verified against Supabase Auth (getClaims checks the JWT). One database read, once per request.
 */
export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  // Session checks read the clock (token expiry); mark the render as request-time first (Cache Components).
  await connection();
  const supabase = await createClient();
  // The profile read starts from the session token's own (unverified) user id instead of waiting for getClaims.
  // That is safe: the database verifies the token on the read (RLS), and the row is used only when getClaims
  // confirms the same user.
  const { data: s } = await supabase.auth.getSession();
  const sub = s.session ? tokenSubject(s.session.access_token) : null;
  if (!sub) return null;
  // The supplier comes from my_supplier(), not a profiles embed: that join runs on suppliers.owner_id, which signed-in
  // users may not read (audit 2026-12-01, D2). Same round trip, run in parallel.
  const [{ data }, { data: p }, { data: mine }] = await Promise.all([
    supabase.auth.getClaims(),
    supabase
      .from("profiles")
      .select("id, email, role, status, full_name, avatar_path, business_name, admin_roles(sub_role)")
      .eq("id", sub)
      .maybeSingle(),
    supabase.rpc("my_supplier").maybeSingle(),
  ]);
  const claims = data?.claims;
  if (!claims?.sub || claims.sub !== sub || !p) return null;
  return {
    id: p.id,
    email: p.email,
    role: p.role,
    status: p.status,
    fullName: p.full_name,
    aal: claims.aal ?? null,
    // Only admins hold sub-roles; never trust a row for anyone else.
    subRoles: p.role === "admin" ? p.admin_roles.map((r) => r.sub_role) : [],
    avatarPath: p.avatar_path,
    businessName: p.business_name ?? "",
    supplier: mine ? { id: mine.id, status: mine.status, businessName: mine.business_name } : null,
  };
});

/** The fake courier page is for the order's supplier or BUYSON support, never the buyer. */
export async function canPlayCourier(supplierId: string | undefined | null): Promise<boolean> {
  if (!supplierId) return false;
  const supabase = await createClient();
  const [{ data: mine }, { data: support }] = await Promise.all([
    supabase.rpc("my_supplier_id"),
    supabase.rpc("has_admin_role", { roles: ["support"] }),
  ]);
  return mine === supplierId || support === true;
}

export function homeFor(role: UserRole) {
  return `/${role}`;
}

/**
 * Home of the workspace this browser last used (buying or selling, the tulay_mode cookie), so signing in or coming
 * back never switches sides by itself. Falls back to the sign-up role's home; admins always get the admin home.
 */
export async function lastHomeFor(role: UserRole): Promise<string> {
  if (role === "admin") return homeFor(role);
  const mode = parseMode((await cookies()).get(MODE_COOKIE)?.value);
  return mode ? `/${hubFor(mode)}` : homeFor(role);
}

/**
 * Where a user goes right after a successful sign-in (password or email link). Suspended or profile-less
 * accounts are signed out again and get null. Admins always pass MFA first.
 */
export async function landingAfterSignIn(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
  next: unknown,
): Promise<string | null> {
  const { data: profile } = await supabase.from("profiles").select("role, status").eq("id", userId).single();
  if (!profile || profile.status !== "active") {
    await supabase.auth.signOut();
    return null;
  }
  return profile.role === "admin" ? "/mfa" : (safeNextPath(next) ?? (await lastHomeFor(profile.role)));
}

/**
 * Page/layout guard. Any non-admin account may use both the buyer and the supplier workspace (one account
 * buys and sells; selling itself is gated by supplier verification in the database). Admins use only the
 * admin workspace and also need an MFA (aal2) session; RLS enforces the same rules in the database.
 */
export async function requireRole(role: UserRole): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) {
    const next = safeNextPath((await headers()).get(PATH_HEADER));
    redirect(next ? `/login?next=${encodeURIComponent(next)}` : "/login");
  }
  if (user.status !== "active") redirect("/login?suspended=1");
  if ((role === "admin") !== (user.role === "admin")) redirect(await lastHomeFor(user.role));
  if (role === "admin" && user.aal !== "aal2") redirect("/mfa");
  return user;
}

/** Operational seller pages also guard their own data before fetching it.
 * A signup preference or a remembered mode is never proof of store ownership. */
export async function requireVerifiedSeller() {
  const user = await requireRole("supplier");
  if (user.supplier?.status !== "verified") redirect("/supplier");
  return user.supplier;
}
