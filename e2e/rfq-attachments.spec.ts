import { expect, test, type Locator, type Page } from "@playwright/test";
import { signIn } from "./auth";

// A buyer attaches photos and files to a request: posting, editing a draft's files, double clicks and paste.
// Needs a fresh `supabase db reset` and a dev server started after it.
test.describe.configure({ timeout: 180_000 });
test.use({ navigationTimeout: 60_000 });
test.skip(({ isMobile }) => isMobile, "One run is enough.");

// 1x1 transparent PNG.
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=", "base64");
// Smallest valid one-page PDF.
const PDF = Buffer.from(
  "%PDF-1.1\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n" +
    "3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 72 72]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n",
);
// The router keeps earlier visits of a page hidden in the DOM; count only what is shown.
const shown = (l: Locator) => l.filter({ visible: true });

async function openForm(page: Page) {
  await signIn(page, "buyer@tulay.test");
  await page.goto("/buyer/rfqs/new");
  await page.waitForLoadState("networkidle");
}

/** Every field a posted request needs. */
async function fillRequest(page: Page, post: string) {
  await page.getByLabel("What do you need?").fill(post);
  await page.getByLabel("How many?").fill("300");
  await page.getByLabel("Deliver where?").fill("Quezon City");
  await page.getByLabel("Province").fill("Metro Manila");
  await page.getByRole("button", { name: "In 2 weeks" }).click();
  await expect(page.getByRole("button", { name: "In 2 weeks" })).toHaveAttribute("aria-pressed", "true");
  await page.getByLabel("What kind of product is it?").selectOption({ index: 1 });
  await page.getByLabel("I agree BUYSON can share this request").check();
}

test("buyer posts a request with photos and a PDF", async ({ page }) => {
  await openForm(page);
  await fillRequest(page, "300 white mugs with our logo\nPrinted on one side, gift box each.");
  await page.getByLabel("Who can see this?").selectOption({ label: "Everyone on the Buyer Requests board" });
  await expect(page.getByText("Everyone can see this post, including your photos and files.")).toBeVisible();

  await page.getByLabel("Add photos").setInputFiles([
    { name: "front.png", mimeType: "image/png", buffer: PNG },
    { name: "back.png", mimeType: "image/png", buffer: PNG },
  ]);
  await page.getByLabel("Add a file").setInputFiles({ name: "design.pdf", mimeType: "application/pdf", buffer: PDF });

  const form = page.locator("form", { has: page.getByRole("heading", { name: "Request Quotations", level: 1 }) });
  await expect(form.getByRole("img", { name: "front.png" })).toBeVisible();
  await expect(form.getByRole("img", { name: "back.png" })).toBeVisible();
  await expect(form.getByText("design.pdf")).toBeVisible();
  await form.getByRole("button", { name: "Remove design.pdf" }).click();
  await expect(page.getByLabel("Add photos")).toBeFocused(); // focus does not get lost with the removed button
  await page.getByLabel("Add a file").setInputFiles({ name: "design.pdf", mimeType: "application/pdf", buffer: PDF });
  await expect(form.getByRole("button", { name: "Remove design.pdf" })).toBeVisible();

  await page.getByRole("button", { name: "Request Quotations" }).click();
  await page.waitForURL(/\/buyer\/rfqs\/[0-9a-f-]{36}$/, { timeout: 60_000 });
  // No manual review (owner, 2026-12-14): a clean request is live at once.
  await expect(page.getByText("Finding suppliers").first()).toBeVisible();

  await expect(page.locator('img[src^="/rfq-files/"]')).toHaveCount(2);
  await expect(page.getByRole("link", { name: "Open design.pdf" })).toHaveAttribute("href", /^\/rfq-files\/[0-9a-f-]{36}$/);
  // The photo really loads through the signed-link redirect.
  await expect.poll(() => page.locator('img[src^="/rfq-files/"]').first().evaluate((i: HTMLImageElement) => i.naturalWidth)).toBe(1);
});

test("a double click on Post creates one request and shows no error", async ({ page }) => {
  const product = `Double click check ${Date.now()}`;
  await openForm(page);
  await fillRequest(page, product);
  await page.getByLabel("Add photos").setInputFiles({ name: "one.png", mimeType: "image/png", buffer: PNG });
  await page.getByRole("button", { name: "Request Quotations" }).dblclick();
  await page.waitForURL(/\/buyer\/rfqs\/[0-9a-f-]{36}$/, { timeout: 60_000 });

  await expect(shown(page.locator('img[src^="/rfq-files/"]'))).toHaveCount(1);
  await expect(page.getByText("Quote request posted. Matching suppliers are being invited.")).toHaveCount(1);
  await expect(page.getByText(/could not|were not|was saved/i)).toHaveCount(0);
  await page.goto("/buyer/rfqs");
  await expect(shown(page.getByRole("cell", { name: product, exact: true }))).toHaveCount(1);
});

test("paste: a picture alone is attached, text with a picture (Excel, Word) stays text", async ({ page }) => {
  await openForm(page);
  const paste = (withText: boolean) =>
    page.getByLabel("What do you need?").evaluate((el, { withText, png }) => {
      const dt = new DataTransfer();
      if (withText) dt.setData("text/plain", "Size | Qty");
      dt.items.add(new File([Uint8Array.from(atob(png), (c) => c.charCodeAt(0))], "pasted.png", { type: "image/png" }));
      const ev = new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true });
      el.dispatchEvent(ev);
      return ev.defaultPrevented;
    }, { withText, png: PNG.toString("base64") });

  expect(await paste(true)).toBe(false); // the browser pastes the text as usual
  await expect(page.getByRole("button", { name: "Remove pasted.png" })).toHaveCount(0);
  expect(await paste(false)).toBe(true);
  await expect(page.getByRole("button", { name: "Remove pasted.png" })).toBeVisible();
});

test("buyer edits a draft's files: keeps one, removes one, adds one", async ({ page }) => {
  await signIn(page, "buyer@tulay.test");
  await page.goto("/buyer/rfqs/new");
  await page.waitForLoadState("networkidle");
  await page.getByLabel("What do you need?").fill("Draft: 100 printed tote bags");
  await page.getByLabel("Add photos").setInputFiles({ name: "keep.png", mimeType: "image/png", buffer: PNG });
  await page.getByLabel("Add a file").setInputFiles({ name: "old.pdf", mimeType: "application/pdf", buffer: PDF });
  await page.getByRole("button", { name: "Save for later" }).click();
  await page.waitForURL(/\/buyer\/rfqs\/[0-9a-f-]{36}$/, { timeout: 60_000 });
  const draftUrl = page.url();
  await expect(page.locator('img[src^="/rfq-files/"]')).toHaveCount(1);
  await expect(page.getByRole("link", { name: "Open old.pdf" })).toBeVisible();

  await page.getByRole("link", { name: "Edit draft" }).click();
  await page.waitForURL(/\/buyer\/rfqs\/new\?draft=/);
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Remove old.pdf" }).click();
  // No MIME type, like a .docx on a PC without Office: the form infers it from the extension.
  await page.getByLabel("Add a file").setInputFiles({ name: "sizes.docx", mimeType: "", buffer: Buffer.from("PK test") });
  await expect(page.getByRole("button", { name: "Remove sizes.docx" })).toBeVisible();
  await page.getByRole("button", { name: "Save for later" }).click();
  await page.waitForURL(draftUrl, { timeout: 60_000 });

  await expect(shown(page.locator('img[src^="/rfq-files/"]'))).toHaveCount(1);
  await expect(shown(page.locator('img[src^="/rfq-files/"]'))).toHaveAttribute("alt", "keep.png");
  await expect(shown(page.getByRole("link", { name: /^Open / }))).toHaveCount(1);
  await expect(page.getByRole("link", { name: "Open sizes.docx" })).toBeVisible();
  await expect(shown(page.getByText("old.pdf"))).toHaveCount(0);
});

test("photo metadata (EXIF, GPS) is removed before upload", async ({ page }) => {
  await openForm(page);
  // A tiny JPEG from the browser, with an APP1 "Exif" segment (big-endian TIFF header, empty IFD) after SOI.
  const plain = Buffer.from(
    await page.evaluate(async () => {
      const c = document.createElement("canvas");
      c.width = 4;
      c.height = 4;
      c.getContext("2d")?.fillRect(0, 0, 4, 4);
      const blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/jpeg"));
      return Array.from(new Uint8Array((await blob?.arrayBuffer()) ?? new ArrayBuffer(0)));
    }),
  );
  const exif = Buffer.concat([Buffer.from("Exif\0\0", "binary"), Buffer.from([0x4d, 0x4d, 0, 0x2a, 0, 0, 0, 8, 0, 0, 0, 0, 0, 0])]);
  const jpeg = Buffer.concat([plain.subarray(0, 2), Buffer.from([0xff, 0xe1, 0, exif.length + 2]), exif, plain.subarray(2)]);
  expect(jpeg.includes("Exif")).toBe(true);

  await page.getByLabel("What do you need?").fill("Draft: photo privacy check");
  await page.getByLabel("Add photos").setInputFiles({ name: "phone.jpg", mimeType: "image/jpeg", buffer: jpeg });
  await expect(page.getByRole("button", { name: "Remove phone.jpg" })).toBeVisible();
  await page.getByRole("button", { name: "Save for later" }).click();
  await page.waitForURL(/\/buyer\/rfqs\/[0-9a-f-]{36}$/, { timeout: 60_000 });

  const src = await shown(page.locator('img[src^="/rfq-files/"]')).getAttribute("src");
  const res = await page.request.get(src ?? ""); // follows the redirect to the signed storage URL
  expect(res.ok()).toBe(true);
  const stored = await res.body();
  expect(stored.subarray(0, 2)).toEqual(Buffer.from([0xff, 0xd8])); // still a JPEG
  expect(stored.includes("Exif")).toBe(false);
});
