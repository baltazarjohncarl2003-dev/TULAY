"use server";

import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { redirect } from "next/navigation";
import { DEV_ACCOUNTS, devLoginAllowed, type DevAccount } from "@/lib/dev-login";
import { createClient } from "@/lib/supabase/server";

// The seed password and the admin's authenticator key live only in supabase/seed.sql (local test data).
function seed(): string {
  return readFileSync(join(process.cwd(), "supabase", "seed.sql"), "utf8");
}

/** RFC 6238 code for the seed admin's local-only authenticator key. */
function seedAdminCode(sql: string): string {
  const key = /'([A-Z2-7]{32})'\s*\nfrom auth\.users where email = 'admin@tulay\.test'/.exec(sql)?.[1];
  if (!key) throw new Error("Seed admin authenticator key not found in supabase/seed.sql");
  let bits = "";
  for (const ch of key) bits += "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(ch).toString(2).padStart(5, "0");
  const secret = Buffer.from(bits.match(/.{8}/g)!.map((b) => parseInt(b, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000)));
  const h = createHmac("sha1", secret).update(counter).digest();
  return String(((h.readUInt32BE(h[h.length - 1] & 15) & 0x7fffffff) % 1_000_000)).padStart(6, "0");
}

export async function devSignIn(formData: FormData): Promise<void> {
  if (!devLoginAllowed()) throw new Error("Quick sign-in is only for the local dev server");
  const who = String(formData.get("account")) as DevAccount;
  const account = DEV_ACCOUNTS[who];
  if (!account) throw new Error("Unknown account");
  const sql = seed();
  const password = /crypt\('([^']+)'/.exec(sql)?.[1];
  if (!password) throw new Error("Seed password not found in supabase/seed.sql");

  const supabase = await createClient();
  await supabase.auth.signOut();
  const { error } = await supabase.auth.signInWithPassword({ email: account.email, password });
  if (error) throw new Error(`Sign-in failed: ${error.message}. Run \`supabase db reset\` to restore the seed accounts.`);
  if (who === "superAdmin") {
    const { data: factors } = await supabase.auth.mfa.listFactors();
    const factor = factors?.totp.find((f) => f.status === "verified");
    if (!factor) throw new Error("The seed admin has no authenticator; run `supabase db reset`.");
    const { error: mfaError } = await supabase.auth.mfa.challengeAndVerify({ factorId: factor.id, code: seedAdminCode(sql) });
    if (mfaError) throw new Error(`Authenticator step failed: ${mfaError.message}`);
  }
  redirect(account.home);
}
