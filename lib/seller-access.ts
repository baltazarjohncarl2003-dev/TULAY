import "server-only";
import { getSessionUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

/** Server Actions return an error to the current form on loss of access.
 * RPCs and RLS still decide resource ownership and lifecycle at write time. */
export async function verifiedStoreId() {
  const user = await getSessionUser();
  if (!user || user.status !== "active" || user.role === "admin") return null;
  return user.supplier?.status === "verified" ? user.supplier.id : null;
}

export async function ownsListing(productId: string, mediaPath?: string) {
  const store = await verifiedStoreId();
  if (!store || (mediaPath && !mediaPath.startsWith(store + "/" + productId + "/"))) return false;
  const client = await createClient();
  const { data, error } = await client.from("products").select("id")
    .eq("supplier_id", store).eq("id", productId).neq("status", "archived").maybeSingle();
  return !error && data?.id === productId;
}
