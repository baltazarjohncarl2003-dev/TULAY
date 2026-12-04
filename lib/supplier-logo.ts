import "server-only";
import { unstable_rethrow } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

// A supplier's logo follows its owner's profile picture (owner, 2026-12-04). The logo is a copy in the
// supplier-logos bucket, not a link to the avatar: an avatar URL carries the owner's user id, which is private.

type Client = Awaited<ReturnType<typeof createClient>>;

/**
 * Points the supplier at a file already in supplier-logos/<supplier id>/, then deletes the folder's other files.
 * Returns an error message, or null. Callers in server actions refresh the catalog cache themselves.
 */
export async function saveSupplierLogo(supabase: Client, supplierId: string, storagePath: string): Promise<string | null> {
  const { data, error } = await supabase.from("suppliers").update({ logo_path: storagePath }).eq("id", supplierId).select("id");
  if (error) return error.message;
  if (!data.length) return "This account is suspended. Contact BUYSON support.";
  // The new logo is already saved, so a failed cleanup is logged, not shown to the user.
  const bucket = supabase.storage.from("supplier-logos");
  const { data: files, error: listError } = await bucket.list(supplierId);
  const stale = (files ?? []).map((f) => `${supplierId}/${f.name}`).filter((p) => p !== storagePath);
  const { error: removeError } = stale.length ? await bucket.remove(stale) : { error: null };
  if (listError || removeError) console.error("saveSupplierLogo: old logos not cleaned up", listError ?? removeError);
  return null;
}

/** Copies a profile picture (avatars/<user id>/<file>) into the supplier's logo folder and saves it as the logo. */
export async function copyAvatarToLogo(supabase: Client, supplierId: string, avatarPath: string): Promise<string | null> {
  const to = `${supplierId}/${crypto.randomUUID()}.${avatarPath.split(".").pop()}`;
  const { error } = await supabase.storage.from("avatars").copy(avatarPath, to, { destinationBucket: "supplier-logos" });
  if (error) return error.message;
  return saveSupplierLogo(supabase, supplierId, to);
}

/**
 * Gives the caller's supplier its owner's profile picture as a logo when it has none yet (pictures set before
 * logos existed). Runs once per supplier: after it succeeds the logo is set. The catalog picks it up within a minute.
 */
export async function adoptAvatarAsLogo(): Promise<void> {
  try {
    const user = await getSessionUser();
    if (!user?.supplier || !user.avatarPath) return;
    const supabase = await createClient();
    const { data } = await supabase.from("suppliers").select("logo_path").eq("id", user.supplier.id).maybeSingle();
    if (!data || data.logo_path) return;
    const error = await copyAvatarToLogo(supabase, user.supplier.id, user.avatarPath);
    if (error) console.error("adoptAvatarAsLogo:", error);
  } catch (e) {
    unstable_rethrow(e); // Next.js's own signals (dynamic rendering, redirects) must pass through
    console.error("adoptAvatarAsLogo:", e); // a missed logo must never break the workspace
  }
}
