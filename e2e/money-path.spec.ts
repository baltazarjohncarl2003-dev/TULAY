import { expect, test, type Page } from "@playwright/test";
import { signIn } from "./auth";

// Security audit 2026-12-01, batch 1, through the real UI on the fakes (PAYMENT_PROVIDER=fake, COURIER_PROVIDER=fake):
// Add to Cart works with and without an option, twice each; checkout shows a live delivery quote; cancelling a paid
// order sends the refund. Needs a fresh `supabase db reset` AND a dev server started after it: the catalog cache keeps
// the old seed's variant ids (new random ids every reset), so a stale product page sends a variant that no longer exists.
const PLAIN = "c1000000-0000-4000-8000-000000000002"; // DTF transfer sheets: no options, supplier1 has a pickup pin
const WITH_OPTIONS = "c1000000-0000-4000-8000-000000000001"; // Cotton crew-neck shirt: has options

test.describe.configure({ timeout: 180_000 });
test.use({ navigationTimeout: 60_000 });
test.skip(({ isMobile }) => isMobile, "One run is enough.");

async function add(page: Page, productId: string, quantity: string, option?: boolean) {
  await page.goto(`/products/${productId}`);
  await page.waitForLoadState("networkidle"); // the form is a client component: use it once hydrated
  if (option) await page.getByLabel("Option").selectOption({ index: 1 });
  await page.getByLabel("Quantity").fill(quantity);
  await page.getByRole("button", { name: "Add to Cart" }).click();
}

test("add to cart with and without an option, twice each", async ({ page }) => {
  await signIn(page, "buyer2@tulay.test");
  await add(page, PLAIN, "5");
  await expect(page.getByText("Added to cart")).toBeVisible();
  await add(page, PLAIN, "7");
  await expect(page.getByText("Already in your cart. Cart quantity set to 7.")).toBeVisible();
  await add(page, WITH_OPTIONS, "24", true);
  await expect(page.getByText("Added to cart")).toBeVisible();
  await add(page, WITH_OPTIONS, "30", true);
  await expect(page.getByText("Already in your cart. Cart quantity set to 30.")).toBeVisible();

  await page.goto("/buyer/cart");
  await expect(page.getByRole("spinbutton", { name: /^Quantity for DTF transfer sheets/ })).toHaveValue("7");
  await expect(page.getByRole("spinbutton", { name: /^Quantity for Cotton crew-neck shirt/ })).toHaveValue("30");
});

test("checkout shows a held delivery price, and cancelling the paid order sends the refund", async ({ page }) => {
  await signIn(page, "buyer@tulay.test");
  await add(page, PLAIN, "5");
  await expect(page.getByText("Added to cart")).toBeVisible();
  await page.goto("/buyer/cart");
  // The fake courier has no live prices, so the rate card estimates it (docs/delivery/estimates.md); Lalamove gives a live one.
  await expect(page.getByText(/(Live Lalamove price|BUYSON estimate), held until/)).toBeVisible({ timeout: 20_000 });

  await page.getByRole("button", { name: "Proceed to payment" }).click();
  await page.waitForURL(/\/pay\/fake\//);
  await page.getByRole("button", { name: "Pay now (simulate success)" }).click();
  await page.waitForURL(/\/buyer\/orders/);

  await page.goto("/buyer/orders");
  await page.getByRole("link", { name: /DTF transfer sheets|ORD-/ }).first().click();
  await page.getByRole("button", { name: "Cancel order" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Cancel order" }).click();
  await expect(page.getByText("Order cancelled; refund sent")).toBeVisible({ timeout: 20_000 });
});
