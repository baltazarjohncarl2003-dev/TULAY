import { expect, test } from "@playwright/test";
import { signIn } from "./auth";

// Stage D (docs/ui-audit/nav-map.md): seller search covers only the seller's own store, and Preview Store is a
// labelled preview that only the store's owner sees. Needs a fresh `supabase db reset` and the dev server.
test.describe.configure({ timeout: 180_000 });
test.use({ navigationTimeout: 60_000 });
test.skip(({ isMobile }) => isMobile, "One run is enough.");

const PRINTHAUS = "b1000000-0000-4000-8000-000000000001";

test("seller search finds this store's products and never another store's", async ({ page }) => {
  await signIn(page, "supplier1@tulay.test");
  await page.goto("/supplier");
  await page.getByRole("searchbox", { name: /Search your products/ }).fill("cotton");
  await page.keyboard.press("Enter");
  await page.waitForURL(/\/supplier\/search\?q=cotton/);
  const products = page.getByRole("region", { name: /^Products/ });
  await expect(products.getByRole("link", { name: "Cotton crew-neck shirt with 1-colour print" })).toBeVisible();
  await expect(page.locator("[data-workspace-label]")).toHaveText(/Seller workspace/);

  // Kahon Packaging's magnetic-lid gift box is in the marketplace, but not in this store.
  await page.goto("/supplier/search?q=magnetic");
  await expect(page.getByRole("heading", { name: /No results for/ })).toBeVisible();
  // Wildcards are text, not patterns.
  await page.goto("/supplier/search?q=%25%25");
  await expect(page.getByRole("heading", { name: /No results for/ })).toBeVisible();
});

test("Preview Store opens a labelled preview for the owner only", async ({ page }) => {
  await signIn(page, "supplier1@tulay.test");
  await page.goto("/supplier");
  await page.getByRole("button", { name: /^Account menu:/ }).click();
  const preview = page.getByRole("menuitem", { name: /Preview Store/ });
  await expect(preview).toHaveAttribute("target", "_blank");
  await expect(preview).toHaveAttribute("href", `/suppliers/${PRINTHAUS}?preview=1`);

  await page.goto(`/suppliers/${PRINTHAUS}?preview=1`);
  await expect(page.getByText("Preview of your store.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Ask for a Quote" })).toHaveCount(0);

  // Without the preview flag the owner still gets no buy or quote controls on their own store and listings (F-PUB-013).
  await page.goto(`/suppliers/${PRINTHAUS}`);
  await expect(page.getByRole("link", { name: "Ask for a Quote" })).toHaveCount(0);
  await page.locator('#products a[href^="/products/"]:not([aria-hidden])').first().click();
  await expect(page.getByText("This is your listing.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Add to Cart" })).toHaveCount(0);

  // Someone else opening the same link sees the normal store page.
  await page.context().clearCookies();
  await signIn(page, "buyer@tulay.test");
  await page.goto(`/suppliers/${PRINTHAUS}?preview=1`);
  await expect(page.getByText("Preview of your store.")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Ask for a Quote" })).toBeVisible();
});

test("Listing History: a deleted listing is archived and can be restored", async ({ page }) => {
  await signIn(page, "supplier1@tulay.test");
  await page.goto("/supplier/products");
  const card = page.locator("div.rounded-lg.border", { has: page.getByRole("heading", { name: "DTF transfer sheets, gang sheet 22×60 in", level: 3 }) });
  await card.getByRole("button", { name: "Delete Listing" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete Listing" }).click();
  await expect(card).toHaveCount(0);

  const history = page.getByRole("region", { name: "Listing History" }).or(page.locator("section", { has: page.getByRole("heading", { name: "Listing History" }) }));
  await history.first().getByRole("link", { name: /^Archived/ }).click();
  await page.waitForURL(/history=archived/);
  await page.getByRole("button", { name: /^Restore/ }).first().click();
  await page.getByRole("dialog").getByRole("button", { name: "Restore" }).click();
  await expect(page.getByText("Listing restored")).toBeVisible();
  await page.goto("/supplier/products");
  await expect(page.getByRole("heading", { name: "DTF transfer sheets, gang sheet 22×60 in", level: 3 })).toBeVisible();
});
