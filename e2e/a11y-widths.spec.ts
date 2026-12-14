import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { signIn } from "./auth";

// Stage F (docs/ui-audit/verification.md): every main page of each workspace at the brief's five widths
// (320 px = 400% zoom of 1280, WCAG 1.4.10 reflow), with structural accessibility checks, plus keyboard checks.
// These are automated checks only; they are not a screen reader test. Needs a fresh `supabase db reset`.
test.describe.configure({ timeout: 600_000 });
test.use({ navigationTimeout: 60_000 });
test.skip(({ isMobile }) => isMobile, "Sets its own widths.");

const WIDTHS = [320, 390, 768, 1024, 1440];
const PRINTHAUS = "b1000000-0000-4000-8000-000000000001";

const PAGES = {
  guest: ["/", "/marketplace", `/suppliers/${PRINTHAUS}`, "/requests", "/login", "/register", "/contact", "/how-we-verify"],
  buyer: ["/buyer", "/buyer/orders", "/buyer/rfqs", "/buyer/cart", "/buyer/messages", "/buyer/account", "/buyer/addresses", "/marketplace"],
  seller: ["/supplier", "/supplier/products", "/supplier/orders", "/supplier/rfqs", "/supplier/payouts", "/supplier/profile", "/supplier/reviews", "/supplier/search?q=box"],
  admin: ["/admin", "/admin/orders", "/admin/payouts", "/admin/claims", "/admin/settings", "/admin/transactions", "/admin/rfqs"],
} as const;

/** RFC 6238 code for the seed admin's local-only authenticator key (supabase/seed.sql). */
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

/** Structural problems on the current page: sideways scroll, headings, landmarks, names, labels, alt text, target size. */
async function problems(page: Page, width: number): Promise<string[]> {
  return page.evaluate((width) => {
    const out: string[] = [];
    const shown = (el: Element) => {
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      const clipped = s.clip === "rect(0px, 0px, 0px, 0px)" || s.clipPath === "inset(50%)"; // sr-only: not a pointer target
      return r.width > 1 && r.height > 1 && s.visibility !== "hidden" && !clipped && !el.closest("[inert],[aria-hidden=true]");
    };
    const short = (el: Element) => (el.getAttribute("aria-label") || (el.textContent ?? "").trim() || el.outerHTML).slice(0, 80).replace(/\s+/g, " ");
    // Accessible name, roughly: aria-labelledby, aria-label, rendered text (display:none excluded, sr-only included), title, img alt.
    const nameOf = (el: Element): string => {
      const by = el.getAttribute("aria-labelledby");
      const labelled = by ? by.split(" ").map((id) => document.getElementById(id)?.textContent ?? "").join(" ") : "";
      const text = [...el.querySelectorAll("*")].length === 0 ? el.textContent : [...el.childNodes].map((n) => (n.nodeType === 3 ? n.textContent : n instanceof Element && getComputedStyle(n).display !== "none" && n.getAttribute("aria-hidden") !== "true" ? (n as HTMLElement).textContent : "")).join("");
      const imgAlt = [...el.querySelectorAll("img[alt]")].map((i) => i.getAttribute("alt")).join(" ");
      return [el.getAttribute("aria-label"), labelled, text, el.getAttribute("title"), imgAlt].join(" ").trim();
    };

    if (document.documentElement.scrollWidth > window.innerWidth + 1)
      out.push(`sideways scroll: page ${document.documentElement.scrollWidth}px wide in a ${width}px window`);
    // A screen-reader-only h1 counts; display:none does not.
    const h1 = [...document.querySelectorAll("h1")].filter((h) => h.getClientRects().length > 0 && !h.closest("[aria-hidden=true]"));
    if (h1.length !== 1) out.push(`${h1.length} h1 elements`);
    if (!document.querySelector("main")) out.push("no main landmark");
    if (!document.getElementById("main")) out.push("no #main skip-link target");

    const targets = [...document.querySelectorAll("a[href], button, select, input:not([type=hidden]), [role=button], [role=link], [role=menuitem], [role=tab]")].filter(shown);
    const rects = targets.map((el) => el.getBoundingClientRect());
    targets.forEach((el, i) => {
      if (el.matches("a, button, [role]") && !nameOf(el)) out.push(`control without a name: ${el.outerHTML.slice(0, 120)}`);
      // WCAG 2.2 2.5.8 target size (minimum): 24 px, or a 24 px circle on the target's centre touching no other target.
      // Links inside running text are exempt (inline exception).
      const r = rects[i];
      // A control inside its <label> has the label as its target too.
      if ((r.width >= 24 && r.height >= 24) || (el.matches("input") && el.closest("label"))) return;
      const p = el.parentElement;
      if (el.tagName === "A" && p && (p.textContent ?? "").trim().length > (el.textContent ?? "").trim().length && getComputedStyle(el).display === "inline") return;
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      const crowded = rects.some((o, j) => {
        if (j === i || targets[j].contains(el) || el.contains(targets[j])) return false;
        const dx = Math.max(o.left - cx, 0, cx - o.right);
        const dy = Math.max(o.top - cy, 0, cy - o.bottom);
        const small = o.width < 24 || o.height < 24;
        const d = Math.hypot(dx, dy);
        return d < 12 || (small && Math.hypot(o.left + o.width / 2 - cx, o.top + o.height / 2 - cy) < 24);
      });
      if (crowded) out.push(`target ${Math.round(r.width)}×${Math.round(r.height)}px too close to another: ${short(el)}`);
    });
    for (const el of document.querySelectorAll("input:not([type=hidden]), select, textarea")) {
      if (!shown(el)) continue;
      const id = el.getAttribute("id");
      const labelled = el.closest("label") || (id && document.querySelector(`label[for="${CSS.escape(id)}"]`)) || el.getAttribute("aria-label") || el.getAttribute("aria-labelledby");
      if (!labelled) out.push(`field without a label: ${el.outerHTML.slice(0, 120)}`);
    }
    for (const img of document.querySelectorAll("img")) if (shown(img) && !img.hasAttribute("alt")) out.push(`image without alt: ${img.outerHTML.slice(0, 120)}`);
    return out;
  }, width);
}

async function sweep(page: Page, paths: readonly string[]) {
  const found = new Map<string, string[]>();
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 800 });
    for (const path of paths) {
      const res = await page.goto(path);
      expect(res?.status(), path).toBe(200);
      await page.waitForLoadState("networkidle");
      // Error boundaries answer 200 too: a failed page must not pass as a page with one h1.
      await expect(page.getByRole("heading", { name: /Something went wrong|could not load/i }), path).toHaveCount(0);
      for (const p of await problems(page, width)) found.set(p, [...(found.get(p) ?? []), `${width} ${path}`]);
    }
  }
  expect([...found].map(([p, where]) => `${p}  [${where.length}x: ${where.slice(0, 4).join(", ")}]`)).toEqual([]);
}

test("guest pages at five widths", async ({ page }) => {
  await sweep(page, PAGES.guest);
});

test("buyer workspace at five widths", async ({ page }) => {
  await signIn(page, "buyer@tulay.test");
  await sweep(page, PAGES.buyer);
});

test("seller workspace at five widths", async ({ page }) => {
  await signIn(page, "supplier1@tulay.test");
  await sweep(page, PAGES.seller);
});

test("admin pages at five widths", async ({ page }) => {
  await signIn(page, "admin@tulay.test");
  await page.getByLabel(/code/i).fill(seedAdminCode());
  await page.getByRole("button", { name: /verify/i }).click();
  await page.waitForURL(/\/admin/);
  await sweep(page, PAGES.admin);
});

test("keyboard: skip link, visible focus, account menu opens, closes with Escape and returns focus", async ({ page }) => {
  await signIn(page, "buyer@tulay.test");
  await page.goto("/buyer/orders");
  await page.waitForLoadState("networkidle");

  // The first Tab reaches the skip link, which moves focus to the page content.
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "Skip to content" });
  await expect(skip).toBeFocused();
  await expect(skip).toBeInViewport();
  await page.keyboard.press("Enter");
  await expect(page.locator("#main")).toBeFocused();

  // Every one of the next 25 focus stops shows a focus indicator (outline or ring).
  await page.keyboard.press("Shift+Tab");
  for (let i = 0; i < 25; i++) {
    await page.keyboard.press("Tab");
    const shown = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      if (!el || el === document.body) return "none";
      if (el.tagName === "NEXTJS-PORTAL") return "end"; // the dev-only Next.js tools button: past the last page control
      const s = getComputedStyle(el);
      const ring = (s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0) || (s.boxShadow !== "none" && s.boxShadow !== "");
      return ring ? "ok" : `no focus indicator: ${el.outerHTML.slice(0, 120)}`;
    });
    if (shown === "end") break;
    expect(shown).toBe("ok");
  }

  // The account menu works from the keyboard and gives focus back to its button.
  const trigger = page.getByRole("button", { name: /^Account menu:/ });
  await trigger.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menu")).toBeVisible();
  await expect(page.getByRole("menuitem").first()).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);
  await expect(trigger).toBeFocused();
});

test("keyboard: the seller More dialog traps focus and Escape returns to its tab", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await signIn(page, "supplier1@tulay.test");
  await page.goto("/supplier");
  await page.waitForLoadState("networkidle");
  const more = page.getByRole("button", { name: /^More/ });
  await more.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "All Seller Pages" });
  await expect(dialog).toBeVisible();
  for (let i = 0; i < 30; i++) {
    await page.keyboard.press("Tab");
    expect(await page.evaluate(() => !!document.activeElement?.closest("[role=dialog]"))).toBe(true);
  }
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(more).toBeFocused();
});
