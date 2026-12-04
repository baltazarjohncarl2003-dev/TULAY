import { randomUUID } from "node:crypto";
import { loadEnvConfig } from "@next/env";
import { expect, test } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { seedPassword, signIn } from "./auth";

// A supplier's logo follows its owner's profile picture (owner, 2026-12-04), including pictures set before
// logos existed. Needs a fresh `supabase db reset` and a dev server started after it.
test.describe.configure({ timeout: 180_000 });
test.use({ navigationTimeout: 60_000 });
test.skip(({ isMobile }) => isMobile, "One run is enough.");

loadEnvConfig(process.cwd());

// 1x1 transparent PNG.
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=", "base64");

/** The seeded supplier's own Supabase session (RLS applies), its user id and supplier id. */
async function sessionOf(email: string) {
  const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    auth: { persistSession: false },
  });
  const { data, error } = await supabase.auth.signInWithPassword({ email, password: seedPassword() });
  if (error) throw error;
  const { data: supplierId } = await supabase.rpc("my_supplier_id");
  const logoPath = async () =>
    (await supabase.from("suppliers").select("logo_path").eq("id", supplierId!).single()).data?.logo_path ?? null;
  return { supabase, userId: data.user.id, supplierId: supplierId!, logoPath };
}

test("a new profile picture becomes the company logo on the storefront", async ({ page }) => {
  const { supplierId } = await sessionOf("supplier3@tulay.test");
  await signIn(page, "supplier3@tulay.test");
  await page.goto("/supplier/account");
  await page.waitForLoadState("networkidle"); // the file input does nothing until the page is interactive
  await page.getByLabel("Change profile picture").setInputFiles({ name: "me.png", mimeType: "image/png", buffer: PNG });
  await expect(page.getByText("Profile picture updated")).toBeVisible({ timeout: 20_000 });

  await page.goto(`/suppliers/${supplierId}`);
  await expect(page.locator(`header img[src*="supplier-logos"]`)).toHaveCount(1);
});

test("a profile picture set before logos existed becomes the logo on the next workspace visit", async ({ page }) => {
  const { supabase, userId, supplierId, logoPath } = await sessionOf("supplier2@tulay.test");
  expect(await logoPath()).toBeNull();
  // The picture as it was saved before logos existed: an avatar file and avatar_path, no logo.
  const avatarPath = `${userId}/${randomUUID()}.png`;
  expect((await supabase.storage.from("avatars").upload(avatarPath, PNG, { contentType: "image/png" })).error).toBeNull();
  expect((await supabase.from("profiles").update({ avatar_path: avatarPath }).eq("id", userId)).error).toBeNull();

  // A visitor has the storefront cached from before.
  await page.goto(`/suppliers/${supplierId}`);
  await expect(page.locator(`header img[src*="supplier-logos"]`)).toHaveCount(0);

  await signIn(page, "supplier2@tulay.test");
  await page.goto("/supplier");
  await expect.poll(logoPath, { timeout: 20_000 }).toMatch(new RegExp(`^${supplierId}/`));

  // The copy refreshed the catalog, so the storefront shows the logo at once.
  await page.goto(`/suppliers/${supplierId}`);
  await expect(page.locator(`header img[src*="supplier-logos"]`)).toHaveCount(1);
});
