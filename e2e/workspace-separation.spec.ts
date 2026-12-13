import { expect, test, type Page } from "@playwright/test";
import { ROLE_NAV } from "../components/nav";
import { signIn } from "./auth";

// Owner's requirement (2026-12-04): the buying hub shows only buying pages and the selling hub only selling pages;
// the Switch button is the one way across. Needs a fresh `supabase db reset` and a dev server started after it.
test.describe.configure({ timeout: 300_000 });
test.use({ navigationTimeout: 60_000 });
test.skip(({ isMobile }) => isMobile, "One run is enough.");

type Hub = "buyer" | "supplier";

/** Links into a hub (not /buyers or /suppliers, which are public pages), leaving out the Switch button. */
const linksInto = (page: Page, hub: Hub) =>
  page.locator(`a[href="/${hub}"]:not([data-workspace-switch]), a[href^="/${hub}/"], a[href^="/${hub}?"]`);

/** Every page of the hub's menu, plus the two the top bar opens, has no link into the other hub. */
async function expectNoLinksInto(page: Page, hub: Hub, other: Hub) {
  const pages = [...ROLE_NAV[hub].map((n) => n.href).filter((h) => h.startsWith(`/${hub}`)), `/${hub}/messages`, `/${hub}/notifications`];
  for (const href of pages) {
    await page.goto(href);
    await page.waitForLoadState("networkidle");
    await expect(page.locator('#main [aria-busy="true"]'), `${href} finished loading`).toHaveCount(0);
    await expect(linksInto(page, other), `${href} links into the ${other} hub`).toHaveCount(0);
  }
}

test("each hub links only to its own pages until the user switches", async ({ page }) => {
  await signIn(page, "supplier1@tulay.test");

  await expectNoLinksInto(page, "supplier", "buyer");
  // The selling hub has no cart, and its Buyer Requests board stays inside the hub.
  await page.goto("/supplier/requests");
  await expect(page.getByRole("heading", { name: "Buyer Requests", level: 1 })).toBeVisible();
  await expect(page.getByRole("link", { name: /^Cart/ })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Post a request" })).toHaveCount(0);

  await page.locator("a[data-workspace-switch]").click();
  await page.waitForURL((url) => url.pathname === "/buyer");
  await expectNoLinksInto(page, "buyer", "supplier");

  // Coming back through a shared link stays on the side last used.
  await page.goto("/messages");
  await page.waitForURL((url) => url.pathname === "/buyer/messages");

  // A chat this seller starts as a buyer (with another verified seed supplier) lives only in the buying inbox.
  const text = `Separation check ${Date.now()}`;
  await page.goto("/suppliers");
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Message Supplier: Kahon Packaging Co." }).first().click();
  await page.getByRole("textbox", { name: "Message" }).fill(text);
  await page.getByRole("button", { name: "Send message" }).click();
  await expect(page.getByText(text, { exact: true })).toBeVisible();
  // The bubble shows at once; let the send (which also creates the conversation) finish before leaving the page.
  await page.waitForLoadState("networkidle");

  const chatRow = (p: Page) => p.getByRole("button", { name: /Kahon Packaging Co\./ });
  await page.goto("/buyer/messages");
  await page.waitForLoadState("networkidle");
  await expect(chatRow(page).first()).toBeVisible();
  await page.goto("/supplier/messages");
  await page.waitForLoadState("networkidle");
  await expect(page.getByRole("heading", { name: "Conversations" })).toBeVisible();
  await expect(chatRow(page)).toHaveCount(0);
});
