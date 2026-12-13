import { expect, test, type Locator, type Page } from "@playwright/test";
import { signIn } from "./auth";

// Run against a disposable seeded database and local server.
// these journeys never save edits, submit applications, send messages or place orders.
test.describe.configure({ timeout: 180_000 });
test.use({ navigationTimeout: 60_000 });

type Workspace = "buyer" | "supplier";
const supplierEmail = "supplier1@tulay.test";
const buyerEmail = "buyer@tulay.test";
const workspaceSwitch = (page: Page) => page.locator("a[data-workspace-switch]");

test.beforeEach(async ({ baseURL }) => {
  expect(baseURL, "Seed journeys require the existing local Playwright baseURL").toBeTruthy();
  expect(["localhost", "127.0.0.1", "[::1]"]).toContain(new URL(baseURL!).hostname);
});

async function expectWorkspace(page: Page, side: Workspace) {
  const other = side === "buyer" ? "supplier" : "buyer";
  const shell = page.locator(`[data-workspace="${side}"]`);
  await expect(shell).toHaveCount(1);
  await expect(page.locator(`[data-workspace="${other}"]`)).toHaveCount(0);
  await expect(shell.locator("header").getByRole("link", { name: "BUYSON", exact: true })).toBeVisible();
  await expect(shell.locator("header").getByText(`${side === "buyer" ? "Buyer" : "Seller"} workspace`, { exact: true })).toBeVisible();
  await expect(workspaceSwitch(page)).toHaveCount(1);
  // Inspect hidden desktop/mobile links too, so a breakpoint cannot mask leakage.
  await expect(shell.locator(
    `a:not([data-workspace-switch])[href="/${other}"], a:not([data-workspace-switch])[href^="/${other}/"], a:not([data-workspace-switch])[href^="/${other}?"]`,
  )).toHaveCount(0);
  if (side === "supplier") {
    await expect(shell.getByRole("link", { name: /^Cart(?:,|$)/ })).toHaveCount(0);
    await expect(shell.getByRole("link", { name: /Request quotations|Post a request/i })).toHaveCount(0);
    await expect(shell.locator(
      'a[href="/marketplace"], a[href^="/marketplace?"], a[href^="/products/"], a[href="/suppliers"], a[href^="/suppliers/"], a[href="/categories"], a[href="/search"], a[href="/compare"], a[href="/requests"]',
    )).toHaveCount(0);
  } else {
    await expect(shell.getByRole("link", { name: /^Cart(?:,|$)/ })).toBeVisible();
  }
}

async function expectWithinViewport(page: Page, control: Locator) {
  await expect(control).toBeVisible();
  const bounds = await control.boundingBox();
  expect(bounds).not.toBeNull();
  const viewport = page.viewportSize()!;
  expect(bounds!.x).toBeGreaterThanOrEqual(0);
  expect(bounds!.y).toBeGreaterThanOrEqual(0);
  expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(viewport.width);
  expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(viewport.height);
}

test("switching rebuilds the shell and Back and refresh retain the route workspace", async ({ page }) => {
  await signIn(page, supplierEmail);
  await page.goto("/supplier/profile");
  const businessName = await page.locator("#main").getByLabel("Trading name", { exact: true }).inputValue();
  expect(businessName.trim()).not.toBe("");
  await expectWorkspace(page, "supplier");
  await expect(page.locator("header")).toContainText(businessName);
  await expect(workspaceSwitch(page)).toHaveText("Switch to Buyer workspace");
  await expect(workspaceSwitch(page)).toHaveAttribute("href", "/buyer");

  await workspaceSwitch(page).click();
  await expect(page).toHaveURL(/\/buyer$/);
  await expectWorkspace(page, "buyer");
  await expect(workspaceSwitch(page)).toHaveText("Switch to Seller workspace");
  await expect(workspaceSwitch(page)).toHaveAttribute("href", "/supplier");
  await page.reload();
  await expectWorkspace(page, "buyer");

  await page.goBack();
  await expect(page).toHaveURL(/\/supplier\/profile$/);
  await expectWorkspace(page, "supplier");
  await expect(page.locator("header")).toContainText(businessName);
  await page.reload();
  await expectWorkspace(page, "supplier");
  await expect(page.locator("#main").getByLabel("Trading name", { exact: true })).toHaveValue(businessName);
});

test("two tabs keep their own workspace when the other tab switches and refreshes", async ({ page, context }) => {
  await signIn(page, supplierEmail);
  await page.goto("/supplier/products");
  await expectWorkspace(page, "supplier");
  const otherTab = await context.newPage();
  try {
    await otherTab.goto("/buyer/account");
    await expectWorkspace(otherTab, "buyer");
    await page.reload();
    await expect(page).toHaveURL(/\/supplier\/products$/);
    await expectWorkspace(page, "supplier");

    await workspaceSwitch(otherTab).click();
    await expect(otherTab).toHaveURL(/\/supplier$/);
    await expectWorkspace(otherTab, "supplier");
    await workspaceSwitch(page).click();
    await expect(page).toHaveURL(/\/buyer$/);
    await expectWorkspace(page, "buyer");
    await otherTab.reload();
    await expect(otherTab).toHaveURL(/\/supplier$/);
    await expectWorkspace(otherTab, "supplier");

    await page.goBack();
    await expect(page).toHaveURL(/\/supplier\/products$/);
    await expectWorkspace(page, "supplier");
    await expect(otherTab).toHaveURL(/\/supplier$/);
  } finally {
    await otherTab.close();
  }
});

for (const side of ["buyer", "supplier"] as const) {
  test(`${side} account edits require Stay or Discard before switching`, async ({ page }) => {
    await signIn(page, supplierEmail);
    const accountPath = `/${side}/account`;
    const destination = side === "buyer" ? "/supplier" : "/buyer";
    await page.goto(accountPath);
    await expectWorkspace(page, side);
    const name = page.locator("#main form").getByLabel("Full name", { exact: true });
    const original = await name.inputValue();
    const draft = `${original} unsaved workspace draft`;
    await name.fill(draft);
    await workspaceSwitch(page).click();
    const dialog = page.getByRole("dialog", { name: "Discard unsaved changes?" });
    await expect(dialog).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`${accountPath}$`));
    await dialog.getByRole("button", { name: "Stay", exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await expect(name).toHaveValue(draft);
    await expectWorkspace(page, side);

    // An invalid required value is still an unsaved edit; switching must not submit it.
    await name.fill("");
    await workspaceSwitch(page).click();
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Discard changes", exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`${destination}$`));
    await expectWorkspace(page, side === "buyer" ? "supplier" : "buyer");

    await page.goto(accountPath);
    await expect(name).toHaveValue(original);
    // Restoring the original value must clear the dirty condition without a save.
    await name.fill(draft);
    await name.fill(original);
    await workspaceSwitch(page).click();
    await expect(page).toHaveURL(new RegExp(`${destination}$`));
    await expect(page.getByRole("dialog", { name: "Discard unsaved changes?" })).toHaveCount(0);
  });
}

test("a buyer can start onboarding but cannot enter protected seller destinations", async ({ page }) => {
  await signIn(page, buyerEmail);
  await page.goto("/buyer/account");
  await expectWorkspace(page, "buyer");
  await expect(workspaceSwitch(page)).toHaveText("Start selling");
  await expect(workspaceSwitch(page)).toHaveAttribute("href", "/supplier/profile");
  await workspaceSwitch(page).click();
  await expect(page).toHaveURL(/\/supplier\/profile$/);
  await expectWorkspace(page, "supplier");
  await expect(page.getByRole("heading", { name: "Store profile", exact: true })).toBeVisible();
  await expect(page.locator("#main").getByLabel("Trading name", { exact: true })).toHaveValue("");
  await expect(page.getByRole("button", { name: "Submit for review", exact: true })).toBeVisible();

  for (const destination of ["products", "orders", "quotes", "payouts", "requests", "invites"]) {
    await page.goto(`/supplier/${destination}`);
    await expect(page, destination).toHaveURL(/\/supplier$/);
    await expectWorkspace(page, "supplier");
    await expect(page.getByRole("heading", { name: "Start Selling on BUYSON", exact: true })).toBeVisible();
    await expect(page.locator('a[href="/supplier/products"], a[href="/supplier/orders"], a[href="/supplier/payouts"]')).toHaveCount(0);
  }
  await workspaceSwitch(page).click();
  await expect(page).toHaveURL(/\/buyer$/);
  await expect(workspaceSwitch(page)).toHaveText("Start selling");
});

test("store and product previews open read-only seller tabs without replacing the editor", async ({ page }) => {
  await signIn(page, supplierEmail);
  await page.goto("/supplier/profile");
  const businessName = await page.locator("#main").getByLabel("Trading name", { exact: true }).inputValue();
  const storeLink = page.getByRole("link", { name: /^Preview store/ });
  await expect(storeLink).toHaveAttribute("href", "/supplier/preview/store");
  await expect(storeLink).toHaveAttribute("target", "_blank");
  const storePopup = page.waitForEvent("popup");
  await storeLink.click();
  const store = await storePopup;
  try {
    await expect(store).toHaveURL(/\/supplier\/preview\/store$/);
    await expectWorkspace(store, "supplier");
    await expect(store.locator("#main")).toContainText(businessName);
    await expectReadOnlyPreview(store);
    await expect(page).toHaveURL(/\/supplier\/profile$/);
    await expectWorkspace(page, "supplier");
    await expect(page.locator("#main").getByLabel("Trading name", { exact: true })).toHaveValue(businessName);
  } finally {
    await store.close();
  }

  await page.goto("/supplier/products");
  const productLink = page.getByRole("link", { name: /^Preview product/ }).first();
  await expect(productLink).toHaveAttribute("target", "_blank");
  const href = await productLink.getAttribute("href");
  expect(href).toMatch(/^\/supplier\/preview\/product\/[0-9a-f-]+$/);
  const productTitle = (await page.locator("#main h3").first().innerText()).trim();
  expect(productTitle).not.toBe("");
  const productPopup = page.waitForEvent("popup");
  await productLink.click();
  const product = await productPopup;
  try {
    await expect(product).toHaveURL(new RegExp(`${href}$`));
    await expectWorkspace(product, "supplier");
    await expect(product.getByRole("heading", { name: productTitle, exact: true })).toBeVisible();
    await expectReadOnlyPreview(product);
    await expect(page).toHaveURL(/\/supplier\/products$/);
    await expect(page.getByRole("heading", { name: "My Product Listings", exact: true })).toBeVisible();
  } finally {
    await product.close();
  }
});

async function expectReadOnlyPreview(page: Page) {
  const main = page.locator("#main");
  await expect(main).toBeVisible();
  await expect(main.locator("form")).toHaveCount(0);
  await expect(main.locator("input:not([readonly]):not([disabled]), textarea:not([readonly]):not([disabled]), select:not([disabled])")).toHaveCount(0);
  await expect(main.getByRole("button", { name: /add to cart|buy now|checkout|send message|request (?:a )?quote|save|submit|delete|upload/i })).toHaveCount(0);
  await expect(main.locator('a[href^="/buyer/"], a[href="/buyer"]')).toHaveCount(0);
}

for (const width of [320, 390, 768, 1024, 1440]) {
  test(`workspace identity and navigation remain usable at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await signIn(page, supplierEmail);
    await page.goto("/supplier/profile");
    await expectWorkspace(page, "supplier");
    const businessName = await page.locator("#main").getByLabel("Trading name", { exact: true }).inputValue();
    const header = page.locator("[data-workspace] > header");
    await expect(header).toContainText(businessName);
    await expectWithinViewport(page, header.getByText("Seller workspace", { exact: true }));
    await expectWithinViewport(page, workspaceSwitch(page));
    await expectWithinViewport(page, header.getByRole("button", { name: "Account menu", exact: true }));
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);

    const mobileNav = page.getByRole("navigation", { name: "Workspace mobile", exact: true });
    const sellerNav = page.getByRole("navigation", { name: "Seller workspace", exact: true });
    if (width < 1024) {
      await expect(mobileNav).toBeVisible();
      await expect(sellerNav).toBeHidden();
      await expectWithinViewport(page, mobileNav.getByRole("link", { name: "Products", exact: true }));
      await mobileNav.getByRole("link", { name: "Products", exact: true }).click();
      await expect(page).toHaveURL(/\/supplier\/products$/);
      await mobileNav.getByRole("button", { name: "More", exact: true }).click();
      const tools = page.getByRole("dialog", { name: "Seller tools", exact: true });
      await expect(tools).toBeVisible();
      await expect(tools.locator('a[href^="/buyer"]')).toHaveCount(0);
      await tools.getByRole("link", { name: "Business", exact: true }).click();
      await expect(tools).toHaveCount(0);
    } else {
      await expect(mobileNav).toBeHidden();
      await expect(sellerNav).toBeVisible();
      await sellerNav.getByRole("link", { name: "Products", exact: true }).click();
      await expect(page).toHaveURL(/\/supplier\/products$/);
      await sellerNav.getByRole("link", { name: "Business", exact: true }).click();
    }
    await expect(page).toHaveURL(/\/supplier\/profile$/);
    await page.getByRole("button", { name: "Account menu", exact: true }).click();
    const account = page.getByRole("dialog", { name: "Account", exact: true });
    await expect(account).toContainText(`Selling as ${businessName}`);
    await expect(account.locator('a[href^="/buyer"]')).toHaveCount(0);
    await account.getByRole("link", { name: "Account", exact: true }).click();
    await expect(account).toHaveCount(0);
    await expect(page).toHaveURL(/\/supplier\/account$/);

    await workspaceSwitch(page).click();
    await expect(page).toHaveURL(/\/buyer$/);
    await expectWorkspace(page, "buyer");
    await expectWithinViewport(page, page.locator("header").getByText("Buyer workspace", { exact: true }));
    await expectWithinViewport(page, workspaceSwitch(page));
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    const buyerNav = width < 1024 ? mobileNav : page.getByRole("navigation", { name: "Buyer workspace", exact: true });
    await buyerNav.getByRole("link", { name: "Purchases", exact: true }).click();
    await expect(page).toHaveURL(/\/buyer\/orders$/);
    await page.getByRole("button", { name: "Account menu", exact: true }).click();
    await expect(account.locator('a[href^="/supplier"]')).toHaveCount(0);
    await account.getByRole("link", { name: "Personal details", exact: true }).click();
    await expect(account).toHaveCount(0);
    await expect(page).toHaveURL(/\/buyer\/account$/);
    await expect(page.locator("#main form").getByLabel("Full name", { exact: true })).toBeVisible();
    await expectWorkspace(page, "buyer");
  });
}
