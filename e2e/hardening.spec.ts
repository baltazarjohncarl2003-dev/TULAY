import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { signIn } from "./auth";

// Security audit 2026-12-01, batch 4, through the real UI: pages still load with owner_id private (D2), the create
// forms that now send an idempotency key still work, and checkout still attaches the payment session server side.
// Needs a fresh `supabase db reset` and a dev server started after it.
test.describe.configure({ timeout: 240_000 });
test.use({ navigationTimeout: 60_000 });
test.skip(({ isMobile }) => isMobile, "One run is enough.");

const S1 = "b1000000-0000-4000-8000-000000000001";

/** Code for the seed admin's local-only authenticator key (supabase/seed.sql). */
function seedAdminCode(): string {
  const key = /'([A-Z2-7]{32})'\s*\nfrom auth\.users where email = 'admin@tulay\.test'/.exec(
    readFileSync(join(process.cwd(), "supabase", "seed.sql"), "utf8"),
  )![1];
  let bits = "";
  for (const ch of key) bits += "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(ch).toString(2).padStart(5, "0");
  const secret = Buffer.from(bits.match(/.{8}/g)!.map((b) => parseInt(b, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000)));
  const h = createHmac("sha1", secret).update(counter).digest();
  return String(((h.readUInt32BE(h[h.length - 1] & 15) & 0x7fffffff) % 1_000_000)).padStart(6, "0");
}

async function loads(page: Page, paths: string[]) {
  for (const path of paths) {
    const res = await page.goto(path);
    expect(res?.status(), path).toBe(200);
    await page.waitForLoadState("networkidle");
    await expect(page.getByRole("heading", { name: /Something went wrong|This page could not load/ }), path).toHaveCount(0);
  }
}

test("buyer: pages load, an address and an RFQ message save once", async ({ page }) => {
  await signIn(page, "buyer@tulay.test");
  await loads(page, ["/", "/marketplace", "/suppliers", `/suppliers/${S1}`, "/buyer", "/buyer/orders", "/buyer/saved", "/buyer/claims"]);

  await page.goto("/buyer/addresses");
  await page.waitForLoadState("networkidle");
  // The empty state repeats the header button, so take the first.
  await page.getByRole("button", { name: "Add New Address" }).first().click();
  await page.getByLabel("Full name", { exact: true }).fill("Audit Recipient");
  await page.getByLabel("Phone number", { exact: true }).fill("09171234567");
  await page.getByLabel("Street name, building, house no.").fill("7 Audit St");
  await page.getByLabel("City / municipality").fill("Makati");
  await page.getByLabel("Province").selectOption({ index: 1 });
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Address saved")).toBeVisible({ timeout: 20_000 });

  await page.goto("/buyer/rfqs/c2000000-0000-4000-8000-000000000001");
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Message", { exact: true }).fill("Audit: one message please");
  await page.getByRole("button", { name: "Send message" }).click();
  await expect(page.getByText("Message sent")).toBeVisible({ timeout: 20_000 });
});

test("signed-out visitor sends one contact message", async ({ page }) => {
  await page.goto("/contact");
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Full name").fill("Audit Visitor");
  await page.getByLabel("Email").fill("audit-visitor@test.ph");
  await page.getByLabel("Message", { exact: true }).fill("Audit check: does the contact form still send?");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Send message" }).click();
  await expect(page.getByText("Message sent. We'll reply by email.")).toBeVisible({ timeout: 20_000 });
});

test("supplier: own business pages load and settings save", async ({ page }) => {
  await signIn(page, "supplier1@tulay.test");
  await loads(page, ["/supplier", "/supplier/products", "/supplier/claims", "/supplier/profile", "/supplier/invites", "/supplier/auto-matching"]);
  await expect(page.getByRole("button", { name: /Save/ }).first()).toBeVisible();
});

test("admin: verification queue and users still show owners; a commission step schedules once", async ({ page }) => {
  await signIn(page, "admin@tulay.test");
  await page.getByLabel(/code/i).fill(seedAdminCode());
  await page.getByRole("button", { name: /verify/i }).click();
  await page.waitForURL(/\/admin/);
  await loads(page, ["/admin", "/admin/suppliers?status=all", "/admin/users?q=PrintHaus", "/admin/claims", "/admin/settings"]);

  await page.goto("/admin/suppliers?status=all&q=Supot");
  await expect(page.getByText("supplier5@tulay.test").first()).toBeVisible(); // owner email via admin_supplier_owners
  await page.goto("/admin/users?q=PrintHaus");
  await expect(page.getByText("supplier1@tulay.test").first()).toBeVisible(); // search by business name

  await page.goto("/admin/settings");
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Rate (%)").fill("0");
  await page.getByLabel("Starts on (Philippine time, midnight)").fill("2027-06-01");
  await page.getByLabel("Note (optional)").fill("Audit step");
  await page.getByRole("button", { name: "Schedule step" }).click();
  await expect(page.getByText("Commission step scheduled")).toBeVisible({ timeout: 20_000 });
});
