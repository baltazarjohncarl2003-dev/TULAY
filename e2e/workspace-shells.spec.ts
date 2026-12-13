import { expect, test, type Page } from "@playwright/test";
import { signIn } from "./auth";

// Stage B of the workspace redesign (docs/ui-audit/nav-map.md): every signed-in page says which workspace it is,
// at phone and desktop width; the labelled switch is the only way across and asks before dropping unsaved edits;
// the URL, not the last-used side, decides the frame. Needs a fresh `supabase db reset` and the dev server.
test.describe.configure({ timeout: 180_000 });
test.use({ navigationTimeout: 60_000 });

const label = (page: Page) => page.locator("[data-workspace-label]").first();
const shot = (page: Page, name: string) =>
  page.screenshot({ path: `test-results/workspace-shells/${name}-${page.viewportSize()?.width}.png`, fullPage: false });

async function openAccountMenu(page: Page) {
  await page.getByRole("button", { name: /^Account menu:/ }).click();
}

test("buyer workspace is labelled at every width and offers Start Selling to a non-seller", async ({ page }) => {
  await signIn(page, "buyer@tulay.test");
  await page.goto("/buyer");
  await expect(label(page)).toBeVisible();
  await expect(label(page)).toHaveText(/Buyer workspace/);
  await expect(page.locator('header a[href="/buyer"]').first()).toBeVisible(); // logo stays in the workspace
  await shot(page, "buyer-home");

  await openAccountMenu(page);
  const start = page.getByRole("menuitem", { name: "Start Selling" });
  await expect(start).toBeVisible();
  await shot(page, "buyer-account-menu");
  await start.click();
  await page.waitForURL((url) => url.pathname === "/supplier");
  await expect(label(page)).toHaveText(/Seller workspace/);
  await expect(page.getByRole("link", { name: /^Cart/ })).toHaveCount(0);
});

test("seller workspace names the store and switches back through the labelled control", async ({ page, isMobile }) => {
  await signIn(page, "supplier1@tulay.test");
  await page.goto("/supplier/orders");
  await expect(label(page)).toHaveText(/Seller workspace.*PrintHaus Manila/);
  await expect(page.getByRole("link", { name: /^Cart/ })).toHaveCount(0);
  await shot(page, "seller-orders");

  if (isMobile) {
    // Phones: the More tab opens every seller page.
    await page.getByRole("button", { name: "More" }).click();
    await expect(page.getByRole("link", { name: "Payouts" })).toBeVisible();
    await shot(page, "seller-more");
    await page.keyboard.press("Escape");
  }

  await openAccountMenu(page);
  await page.getByRole("menuitem", { name: "Switch to Buyer Workspace" }).click();
  await page.waitForURL((url) => url.pathname === "/buyer");
  await expect(label(page)).toHaveText(/Buyer workspace/);
});

test("catalog pages use the buyer frame when signed in and the public frame for guests", async ({ page, isMobile }) => {
  await page.goto("/marketplace");
  await expect(page.locator("[data-workspace-label]")).toHaveCount(0);
  if (!isMobile) await expect(page.getByRole("link", { name: "Sign in" }).first()).toBeVisible();

  await signIn(page, "supplier1@tulay.test"); // a seller browsing is buying
  await page.goto("/marketplace");
  await expect(label(page)).toHaveText(/Buyer workspace/);
  if (!isMobile) {
    const main = page.getByRole("navigation", { name: "Main" });
    await expect(main.getByRole("link", { name: "Buyer Requests" })).toHaveCount(0);
    await expect(main.getByRole("link", { name: "My Purchases" })).toBeVisible();
  } else {
    await expect(page.getByRole("navigation", { name: "Buyer workspace tabs" })).toBeVisible();
  }
  await shot(page, "catalog-signed-in");
});

test("switching with unsaved edits asks first; Stay keeps the edits", async ({ page }) => {
  await signIn(page, "buyer@tulay.test");
  await page.goto("/buyer/profile");
  const field = page.locator("#main form input[type=text], #main form input:not([type])").first();
  await field.fill("Unsaved edit check");

  await openAccountMenu(page);
  await page.getByRole("menuitem", { name: "Start Selling" }).click();
  const dialog = page.getByRole("dialog", { name: "Leave without saving?" });
  await expect(dialog).toBeVisible();
  await shot(page, "dirty-switch");
  await dialog.getByRole("button", { name: "Stay" }).click();
  await expect(page).toHaveURL(/\/buyer\/profile$/);
  await expect(field).toHaveValue("Unsaved edit check");

  await openAccountMenu(page);
  await page.getByRole("menuitem", { name: "Start Selling" }).click();
  await page.getByRole("dialog", { name: "Leave without saving?" }).getByRole("button", { name: "Discard Changes and Switch" }).click();
  await page.waitForURL((url) => url.pathname === "/supplier");
});

test("untouched forms switch at once, without asking", async ({ page }) => {
  await signIn(page, "supplier1@tulay.test");
  for (const [from, to, item] of [
    ["/buyer/profile", "/supplier", "Switch to Seller Workspace"],
    ["/supplier/profile", "/buyer", "Switch to Buyer Workspace"],
  ] as const) {
    await page.goto(from);
    await page.waitForLoadState("networkidle");
    await openAccountMenu(page);
    await page.getByRole("menuitem", { name: item }).click();
    await page.waitForURL((url) => url.pathname === to);
  }
});

test("at 320 px the header fits: label and controls do not overlap, no sideways scroll", async ({ page, isMobile }) => {
  test.skip(!isMobile, "Phone width only.");
  await page.setViewportSize({ width: 320, height: 720 });
  await signIn(page, "supplier1@tulay.test");
  for (const path of ["/buyer", "/supplier/orders", "/marketplace", "/"]) {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    await expect(label(page)).toBeVisible();
    // The words stay inside the label (a shrunken label lets text spill over its neighbours).
    expect(await label(page).evaluate((el) => el.scrollWidth - el.clientWidth), `${path} label text overflows`).toBeLessThanOrEqual(1);
    const boxes = await page.locator("header").first().evaluate((header) => {
      const els = [header.querySelector("[data-workspace-label]"), ...header.querySelectorAll("a, button")];
      return els
        .filter((el): el is Element => !!el && (el as HTMLElement).offsetParent !== null)
        .map((el) => {
          const r = el.getBoundingClientRect();
          return { name: el.getAttribute("aria-label") ?? el.textContent?.trim() ?? "", top: r.top, left: r.left, right: r.right, bottom: r.bottom };
        })
        .filter((b) => b.right > b.left && b.bottom > b.top);
    });
    const overlaps: string[] = [];
    for (let i = 0; i < boxes.length; i++)
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i], b = boxes[j];
        if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) overlaps.push(`${a.name} × ${b.name}`);
      }
    expect(overlaps, `${path} header overlaps`).toEqual([]);
    // The home page carousel overflow is F-PUB-042 (Stage E); every other page must fit.
    if (path !== "/") expect(await page.evaluate(() => document.documentElement.scrollWidth), `${path} scrolls sideways`).toBeLessThanOrEqual(320);
    await shot(page, `fit-${path.replaceAll("/", "_") || "home"}`);
  }
});

test("two tabs keep their own workspace", async ({ page, context }) => {
  await signIn(page, "supplier1@tulay.test");
  await page.goto("/buyer/orders");
  const other = await context.newPage();
  await other.goto("/supplier/orders");
  await expect(label(other)).toHaveText(/Seller workspace/);
  await page.reload();
  await expect(label(page)).toHaveText(/Buyer workspace/);
  await other.close();
});

test("signed-in links to sign-in or sign-up go where they were headed", async ({ page }) => {
  await signIn(page, "buyer@tulay.test");
  await page.goto("/login?next=%2Fbuyer%2Forders");
  await page.waitForURL((url) => url.pathname === "/buyer/orders");
  await page.goto("/login?next=https%3A%2F%2Fevil.example%2F");
  await page.waitForURL((url) => url.pathname === "/buyer" || url.pathname === "/supplier");
  await page.goto("/register?role=supplier");
  await page.waitForURL((url) => url.pathname === "/supplier");
});

test("a missing record keeps the workspace frame", async ({ page }) => {
  await signIn(page, "supplier1@tulay.test");
  await page.goto("/supplier/orders/00000000-0000-4000-8000-000000000000");
  await expect(page.getByRole("heading", { name: "Page Not Found", level: 1 })).toBeVisible();
  await expect(label(page)).toHaveText(/Seller workspace/);
  await page.goto("/buyer/orders/00000000-0000-4000-8000-000000000000");
  await expect(page.getByRole("heading", { name: "Page Not Found", level: 1 })).toBeVisible();
  await expect(label(page)).toHaveText(/Buyer workspace/);
  await shot(page, "buyer-not-found");
  // A mistyped address, not only a missing record.
  await page.goto("/supplier/no-such-page");
  await expect(page.getByRole("heading", { name: "Page Not Found", level: 1 })).toBeVisible();
  await expect(label(page)).toHaveText(/Seller workspace/);
});
