import "server-only";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";

/**
 * Service-role client for server-only database functions: the payment webhook and refund settlement
 * (confirm_payment, fail_payment, complete_refund), courier bookings, contact messages, and the automatic check
 * of buyer requests (system_review_rfq). Never use it for reads a user asks for.
 * The key comes from the environment and never reaches the browser.
 */
export function createAdminClient() {
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!key) throw new Error("SUPABASE_SECRET_KEY is not set");
  return createClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
