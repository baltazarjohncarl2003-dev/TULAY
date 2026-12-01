import { expect, test } from "@playwright/test";
import { signIn } from "./auth";

// Security audit 2026-12-01, finding 9: an approved listing's images are locked (no Remove), but the normal way to
// change them still works: edit the listing (it goes back to review), then upload and remove images.
// Needs a fresh `supabase db reset` and a dev server started after it.
test.describe.configure({ timeout: 180_000 });
test.use({ navigationTimeout: 60_000 });
test.skip(({ isMobile }) => isMobile, "One run is enough.");

// 1x1 transparent PNG.
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=", "base64");

test("supplier replaces the images of an approved listing through review", async ({ page }) => {
  await signIn(page, "supplier1@tulay.test");
  await page.goto("/supplier/products");
  await page.waitForLoadState("networkidle");
  const row = page.locator("div.rounded-lg.border", { has: page.getByRole("heading", { name: /^DTF transfer sheets/ }) });
  await expect(row.getByText("Edit the listing to change its images.")).toBeVisible();
  await expect(row.getByRole("button", { name: "Remove" })).toHaveCount(0);

  await row.getByRole("button", { name: "Edit" }).click();
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(row.getByRole("button", { name: "Upload image" })).toBeVisible({ timeout: 20_000 }); // back in review

  await row.getByLabel("Add image").setInputFiles({ name: "new.png", mimeType: "image/png", buffer: PNG });
  await row.getByRole("button", { name: "Upload image" }).click();
  await expect(page.getByText("Image added")).toBeVisible({ timeout: 20_000 });
  await expect(row.getByRole("button", { name: "Remove" })).toHaveCount(1);

  await row.getByRole("button", { name: "Remove" }).click();
  await expect(page.getByText("Image removed")).toBeVisible({ timeout: 20_000 });
  await expect(row.getByRole("button", { name: "Remove" })).toHaveCount(0);
});
