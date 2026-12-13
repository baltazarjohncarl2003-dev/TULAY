import { expect, test } from "@playwright/test";
import { signIn } from "./auth";

// Owner decision 2026-12-08: a supplier changes a live listing's images at any time and the listing stays live.
// Needs a fresh `supabase db reset` and a dev server started after it.
test.describe.configure({ timeout: 180_000 });
test.use({ navigationTimeout: 60_000 });
test.skip(({ isMobile }) => isMobile, "One run is enough.");

// 1x1 transparent PNG.
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=", "base64");

test("supplier adds and removes an image on a live listing", async ({ page }) => {
  await signIn(page, "supplier1@tulay.test");
  await page.goto("/supplier/products");
  await page.waitForLoadState("networkidle");
  const row = page.locator("div.rounded-lg.border", { has: page.getByRole("heading", { name: /^DTF transfer sheets/ }) });
  const removes = await row.getByRole("button", { name: "Remove" }).count();

  await row.getByLabel("Add image").setInputFiles({ name: "new.png", mimeType: "image/png", buffer: PNG });
  await row.getByRole("button", { name: "Upload image" }).click();
  await expect(page.getByText("Image added")).toBeVisible({ timeout: 20_000 });
  await expect(row.getByRole("button", { name: "Remove" })).toHaveCount(removes + 1);

  await row.getByRole("button", { name: "Remove" }).last().click();
  await page.getByRole("dialog").getByRole("button", { name: "Remove Image" }).click(); // removing asks first
  await expect(page.getByText("Image removed")).toBeVisible({ timeout: 20_000 });
  await expect(row.getByRole("button", { name: "Remove" })).toHaveCount(removes);
  await expect(row.getByText("Approved", { exact: true })).toBeVisible(); // still live
});
