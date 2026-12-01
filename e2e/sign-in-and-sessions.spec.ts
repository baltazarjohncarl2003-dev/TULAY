import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { signIn } from "./auth";

// Security audit 2026-12-01, batch 2, against the local dev server and local Supabase (Mailpit on 54424).
// Needs a fresh `supabase db reset`; it changes buyer3's password (the reset restores it).
const MAILPIT = "http://127.0.0.1:54424";

test.describe.configure({ timeout: 180_000 });
test.use({ navigationTimeout: 60_000 });
test.skip(({ isMobile }) => isMobile, "One run is enough.");

/** RFC 6238 code for the seed admin's local-only authenticator key (supabase/seed.sql). */
function seedAdminCode(): string {
  const key = /'([A-Z2-7]{32})'\s*\nfrom auth\.users where email = 'admin@tulay\.test'/.exec(
    readFileSync(join(process.cwd(), "supabase", "seed.sql"), "utf8"),
  )?.[1];
  if (!key) throw new Error("Seed admin authenticator key not found in supabase/seed.sql");
  let bits = "";
  for (const ch of key) bits += "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(ch).toString(2).padStart(5, "0");
  const secret = Buffer.from(bits.match(/.{8}/g)!.map((b) => parseInt(b, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000)));
  const h = createHmac("sha1", secret).update(counter).digest();
  const n = (h.readUInt32BE(h[h.length - 1] & 15) & 0x7fffffff) % 1_000_000;
  return String(n).padStart(6, "0");
}

test("signed-out visitors get no workspace page, only a redirect to sign in", async ({ request }) => {
  for (const path of ["/buyer/orders", "/buyer/cart", "/supplier", "/supplier/products", "/admin"]) {
    const res = await request.get(path, { maxRedirects: 0 });
    expect(res.status(), path).toBe(307);
    const to = new URL(res.headers().location, "http://localhost:3000");
    expect(to.pathname + "?" + to.searchParams.toString()).toBe(`/login?next=${encodeURIComponent(path)}`);
    expect(await res.text()).not.toMatch(/My Orders|No orders yet|<h1/);
  }
});

test("sign-in never ends on another site", async ({ page }) => {
  await page.goto("/login?next=" + encodeURIComponent("/.//example.org/landing"));
  await page.getByLabel("Your business email").fill("buyer2@tulay.test");
  await page.getByLabel("Password", { exact: true }).fill(/crypt\('([^']+)'/.exec(readFileSync(join(process.cwd(), "supabase", "seed.sql"), "utf8"))![1]);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
  expect(new URL(page.url()).hostname).toBe("localhost");
});

test("/auth/confirm refuses a post from another site", async ({ request }) => {
  const res = await request.post("/auth/confirm", {
    headers: { origin: "https://evil.example" },
    form: { token_hash: "x", type: "email" },
    maxRedirects: 0,
  });
  expect(res.status()).toBe(403);
});

test("the seed admin opens the admin area with its authenticator", async ({ page }) => {
  await signIn(page, "admin@tulay.test");
  await expect(page).toHaveURL(/\/mfa/);
  await expect(page.getByRole("button", { name: /set up/i })).toHaveCount(0); // has a factor: code entry only
  await page.getByLabel(/code/i).fill(seedAdminCode());
  await page.getByRole("button", { name: /verify/i }).click();
  await page.waitForURL(/\/admin/);
});

test("password reset by email link still works, and sends a password-changed email", async ({ page, request }) => {
  const email = "buyer3@tulay.test";
  await request.delete(`${MAILPIT}/api/v1/messages`);
  await page.goto("/login?forgot=1");
  await page.getByLabel("Your business email").fill(email);
  await page.getByRole("button", { name: "Send reset link" }).click();

  let link = "";
  await expect(async () => {
    const list = await (await request.get(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:${email} subject:Reset`)}`)).json();
    const id = list.messages?.[0]?.ID;
    expect(id).toBeTruthy();
    const html: string = (await (await request.get(`${MAILPIT}/api/v1/message/${id}`)).json()).HTML;
    link = /href="([^"]*\/auth\/continue[^"]*)"/.exec(html)![1].replaceAll("&amp;", "&");
  }).toPass({ timeout: 20_000 });

  // The email's button page posts to /auth/confirm from this site: the Origin check lets it through.
  await page.goto(new URL(link).pathname + new URL(link).search);
  await page.getByRole("button", { name: "Continue" }).click();
  await page.waitForURL(/\/reset-password/);
  await page.getByLabel("Password", { exact: true }).fill("NewPass1234");
  await page.getByLabel("Confirm password").fill("NewPass1234");
  await page.getByRole("button", { name: "Save new password" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/reset-password"));

  await expect(async () => {
    const list = await (await request.get(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:${email} subject:"password was changed"`)}`)).json();
    expect(list.messages?.length).toBeGreaterThan(0);
  }).toPass({ timeout: 20_000 });
});
