# Inventory: BUY (buyer workspace, `/buyer/**`)

Baseline commit `2ad71ef`. Static review only (no browser, no tests run). Paths are relative to the repo root. Line numbers are at the baseline.

**Scope.** Every route under `app/(buyer)/buyer/**` (15 pages, `layout.tsx`, `loading.tsx`, colocated client/action files), `components/buyer-dashboard.tsx`, `lib/buyer-stats.ts`, and the buyer-side wiring of shared components that render on these pages (`WorkspaceShell`, `AccountForm`, `RfqDetail`, `QuoteComparison`, `ChatPage`, `NotificationsList`, `ClaimThread`, `PayBalanceButton`, `LocationPicker`, `ProductCard`, `SupplierCard`). Shared component internals are only described as far as the buyer sees them.

**Reference facts used throughout**

- Peso formatter: `php()` in `lib/format.ts:5` (integer centavos, `null` = "Not provided"). Every money figure on buyer pages goes through `php()`; no hand-rolled peso display found. Form pre-fill helper is `centavosToInput()` (`lib/format.ts:25`); `rfq-form.tsx:151` hand-rolls the same conversion instead.
- Dates: `date()` = `YYYY-MM-DD` Manila, `dateTime()` = `YYYY-MM-DD HH:mm` 24-hour Manila (`lib/format.ts:47-50`). Cart times use `toLocaleTimeString("en-PH", { timeStyle: "short" })` (12-hour) at `cart-client.tsx:311` and `:371`.
- Status sources: `RfqStatus` `lib/types.ts:80`, `OrderStatus` `lib/types.ts:198`, `ShipmentStatus` `:208`, `RefundStatus` `:249`, `ClaimStatus` `:299`. `StatusPill` (`components/common.tsx:50`) renders `sentence(status)`.
- Style guide `docs/style-guide.md`: Title Case for page titles, section headings, nav, primary buttons; Sentence case for body, labels, pills. No CSS `capitalize`.
- Root title template `"%s · BUYSON"` (`app/layout.tsx:18`). `app/(buyer)/buyer/layout.tsx:3` sets `robots: { index: false }`.
- Access: `layout.tsx` → `RoleGuard role="buyer"` (`components/role-guard.tsx:11`) → `requireRole("buyer")`; signed-out visitors are redirected in `proxy.ts` (per comment `role-guard.tsx:6-9`); RLS guards reads. Detail pages additionally check `buyerId === viewer` and call `notFound()`.
- There is no `error.tsx` or `not-found.tsx` under `app/(buyer)`; errors and `notFound()` fall through to `app/error.tsx` and `app/not-found.tsx` (outside the workspace shell).

---

## Surfaces

### S-BUY-01 Workspace frame (buyer context) — `WorkspaceShell(role="buyer")`
- **Source:** app/(buyer)/buyer/layout.tsx:5-7, components/role-guard.tsx:11-24, components/workspace-shell.tsx:113-206, components/nav.ts:9-21, components/workspace-nav.tsx
- **Audience / shell:** buyer, WorkspaceShell(buyer)
- **Purpose:** top bar + buyer sidebar (desktop) / horizontal scroller (mobile, `lg:hidden`) around every buyer page.
- **Reached from:** every `/buyer/**` URL; workspace switch on seller side (`workspace-shell.tsx:142`).
- **Data / permission:** cart line count `getCart()` (`:23`), unread count `countUnreadNotifications("buyer")` (`:38`), session name/avatar (`:78`).
- **States present:** loading (WorkspaceFallback `role-guard.tsx:26-39`, sr-only "Loading your workspace…") present; error / not-found: none at this level (root boundaries, see S-BUY-27).
- **Static review:** inspected, confirmed issue (F-BUY-007, F-BUY-033)

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-BUY-01-01 | Logo + "BUYSON" (text sr-only below lg) | BUYSON | link | /buyer | always | logo stays in buyer hub (`:119`) |
| C-BUY-01-02 | Back to Marketplace (sr-only below md) | Back to Marketplace | link | /marketplace | always | leaves workspace, but says so (`:129-132`) |
| C-BUY-01-03 | "buyer hub" badge (CSS `capitalize` → "Buyer hub") | — | text | — | ≥ sm | `:134-136`; uses `capitalize` class (style guide forbids) |
| C-BUY-01-04 | Switch to Selling (icon-only below sm) | Switch to Selling | link | /supplier | always | the labelled workspace switch (`:141-153`) |
| C-BUY-01-05 | Cart icon + count badge | "Cart" / "Cart, N line(s)" | link | /buyer/cart | always (buyer only) | `:25`, fallback `:159` |
| C-BUY-01-06 | Messages icon | "Messages" / "Messages, N unread" | menu | MessagesMenu → /buyer/messages | always | components/messages-menu.tsx:167 (internals out of scope) |
| C-BUY-01-07 | Bell icon + red dot | "Notifications, N unread" | link | /buyer/notifications | always | `:40`; fallback `:176` "Notifications" |
| C-BUY-01-08 | Avatar + name (name ≥ lg) | "My account: {name}" | link | /buyer/account | always | `:64` |
| C-BUY-01-09 | Log Out (icon-only below sm) | Log Out | submit | signOut server action | always | `:186-190` |
| C-BUY-01-10 | Overview | — | link (nav) | /buyer | always | nav.ts:10 |
| C-BUY-01-11 | Business Profile | — | link (nav) | /buyer/profile | always | nav.ts:11 |
| C-BUY-01-12 | My RFQs | — | link (nav) | /buyer/rfqs | always | nav.ts:12 |
| C-BUY-01-13 | Saved | — | link (nav) | /buyer/saved | always | nav.ts:13 |
| C-BUY-01-14 | Cart | — | link (nav) | /buyer/cart | always | nav.ts:14; duplicates C-BUY-01-05 |
| C-BUY-01-15 | Orders | — | link (nav) | /buyer/orders | always | nav.ts:15 |
| C-BUY-01-16 | Claims | — | link (nav) | /buyer/claims | always | nav.ts:16 |
| C-BUY-01-17 | Addresses | — | link (nav) | /buyer/addresses | always | nav.ts:17 |
| C-BUY-01-18 | New Request | — | link (nav) | /buyer/rfqs/new | always | nav.ts:18; "Request" here vs "RFQ" one line above |
| C-BUY-01-19 | Suppliers | — | link (nav) | /suppliers (public directory) | always | nav.ts:19; leaves workspace silently (F-BUY-007) |
| C-BUY-01-20 | My Account | — | link (nav) | /buyer/account | always | nav.ts:20 |

Nav is rendered twice (`aria-label="Workspace mobile"` and `"Workspace"`, workspace-nav.tsx:38/56); active item gets `aria-current="page"` (longest prefix wins, `:28-30`). No Messages or Notifications item in the nav (top bar only).

### S-BUY-02 `/buyer/**` loading — `loading.tsx`
- **Source:** app/(buyer)/buyer/loading.tsx:1-14
- **Audience / shell:** buyer, inside WorkspaceShell
- **Purpose:** skeleton while a buyer page streams.
- **States present:** `role="status" aria-busy` + visible "Loading…". Note: `/buyer` itself never shows it, because `BuyerDashboard` renders synchronously and suspends inside with `fallback={null}` (`components/buyer-dashboard.tsx:25`) — see F-BUY-026.
- **Static review:** inspected, no issue (own file)

No controls.

### S-BUY-03 `/buyer` — Overview (buyer dashboard)
- **Source:** app/(buyer)/buyer/page.tsx:1-7, components/buyer-dashboard.tsx:23-209, lib/buyer-stats.ts
- **Audience / shell:** buyer, WorkspaceShell(buyer). Tab title "Overview · BUYSON" (same as seller Overview).
- **Purpose:** greeting, RFQ counters, action list, RFQ pipeline, latest quotes, recent notifications.
- **Reached from:** nav "Overview" (nav.ts:10), logo (workspace-shell.tsx:119), "Switch to Buying" on seller side (workspace-shell.tsx:142).
- **Data / permission:** `loadDashboardDeals`, `getDealCounts`, `listOpenOrders("buyer")`, `listClaims("buyer")`, `listMyNotifications("buyer", 5)` (`:34-40`); RLS.
- **States present:** loading: blank (Suspense `fallback={null}`, `:25`) — missing; empty: "Nothing needs your attention" (`:108`), "No quotes yet" (`:176`), "No updates yet" (`:202`), pipeline columns show count 0; error: root error.tsx only.
- **Static review:** inspected, confirmed issue (F-BUY-003, F-BUY-005, F-BUY-007, F-BUY-009, F-BUY-024, F-BUY-026, F-BUY-040)

Header: eyebrow "Buyer workspace", h1 "Welcome back, {firstName}" (`:68-70`). Section titles "Action needed", "RFQ pipeline", "Latest quotes", "Recent updates" (CardTitle, sentence case). Pipeline columns "Draft / In review / Quoting / Negotiating / Closed" (`:15-21`).

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-BUY-03-01 | New RFQ | — | link (button style) | /buyer/rfqs/new | always | `:73` |
| C-BUY-03-02 | Try AI Mode | — | link (outline) | /search (public AI page) | always | `:76`; leaves workspace silently |
| C-BUY-03-03 | "{n} Open RFQs" tile | — | link | /buyer/rfqs | always | `:85` all four tiles go to the same list |
| C-BUY-03-04 | "{n} Quotes received" tile | — | link | /buyer/rfqs | always | |
| C-BUY-03-05 | "{n} Awaiting your response" tile | — | link | /buyer/rfqs | always | counts unexpired, unselected latest quotes (`buyer-stats.ts:36-39`) |
| C-BUY-03-06 | "{n} Suppliers selected" tile | — | link | /buyer/rfqs | always | |
| C-BUY-03-07 | "Pay for order {ref}" | — | link | /buyer/orders/[id] | order `pending_payment` | buyer-stats.ts:57 |
| C-BUY-03-08 | "Approve proof for {ref}" | — | link | /buyer/orders/[id] | latest proof `sent`, no approval | buyer-stats.ts:58 |
| C-BUY-03-09 | "Confirm delivery of {ref}" | — | link | /buyer/orders/[id] | `shipped` and not courier | buyer-stats.ts:60 |
| C-BUY-03-10 | "Open claim {ref} on {orderRef}" | — | link | /buyer/claims/[id] | claim not resolved/declined/rejected/cancelled | buyer-stats.ts:50,63 |
| C-BUY-03-11 | "{ref} · {product}" pipeline card | — | link | draft → /buyer/rfqs/new?draft=id; else /buyer/rfqs/[id] | per RFQ | `:129-131` |
| C-BUY-03-12 | See all RFQs | — | link | /buyer/rfqs | all-time count > loaded RFQs | `:142-146` |
| C-BUY-03-13 | Compare quotes | — | link (outline sm) | /buyer/rfqs/[id] | per RFQ with ≥1 quote (incl. closed RFQs) | `:169` |
| C-BUY-03-14 | All notifications | — | link | /buyer/notifications | always | `:184` |
| C-BUY-03-15 | {notification title} (bold if unread) | — | link | `n.link` or /buyer/notifications | per notification (max 5) | `:193`; no `isSitePath` check unlike notifications-list.tsx:15 |

### S-BUY-04 `/buyer/profile` — Business Profile
- **Source:** app/(buyer)/buyer/profile/page.tsx:1-9, components/account-form.tsx:32-175 (`section="business"`), components/avatar-upload.tsx
- **Audience / shell:** buyer, WorkspaceShell(buyer). Tab "Business Profile · BUYSON".
- **Purpose:** edit business name, industry, city, province, website, about.
- **Reached from:** nav "Business Profile" (nav.ts:11), "Edit business profile" on /buyer/account (account-form.tsx:90).
- **Data / permission:** `getMyProfile()`; `saveProfile(raw, "business")` with `accountSectionSchemas.business` (Zod).
- **States present:** no page h1 (card h2 = business or person name, `:58`); validation errors per field via `Field`; success toast "Profile saved".
- **Static review:** inspected, confirmed issue (F-BUY-016, F-BUY-025, F-BUY-037)

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-BUY-04-01 | camera icon | "Change profile picture" / "Uploading …" (sr-only, noun from avatar-upload kinds) | upload | setAvatar → also copies to company logo if the account has a supplier (lib/actions/account.ts:66-70) | always | F-BUY-016 |
| C-BUY-04-02 | Edit personal details | — | link (outline) | /buyer/account | always | account-form.tsx:95 |
| C-BUY-04-03 | Business / store name | — | field | form | always | placeholder "Optional for individual buyers"; "store" is seller wording |
| C-BUY-04-04 | Industry | — | field | form | always | placeholder "e.g. Food and beverage" |
| C-BUY-04-05 | City / municipality | — | field | form | always | |
| C-BUY-04-06 | Province / region | — | field | form | always | free text (address book uses a list) |
| C-BUY-04-07 | Business website (HTTPS) | — | field (url) | form | always | |
| C-BUY-04-08 | About your business (optional) | — | field (textarea) | form | always | counted as missing in "Profile N% complete" although "(optional)" |
| C-BUY-04-09 | Save business profile | — | submit | saveProfile | always | pending-disabled |

Side card text: role pill "buyer" (CSS capitalize), `StatusPill(profile.status)`, "Last updated: {date}" or "Verified email sign-in enabled", "Your account type and sign-in email cannot be changed here.", "Profile N% complete" `<progress>` labelled by `#profile-completion-label`, "Add: …".

### S-BUY-05 `/buyer/account` — My Account (personal details)
- **Source:** app/(buyer)/buyer/account/page.tsx:1-9, components/account-form.tsx (`section="personal"`)
- **Audience / shell:** buyer, WorkspaceShell(buyer). Tab "My Account · BUYSON".
- **Purpose:** edit name and mobile; shows verified email.
- **Reached from:** nav "My Account" (nav.ts:20), avatar link (workspace-shell.tsx:64), "Edit personal details" (account-form.tsx:95).
- **Data / permission:** as S-BUY-04 with `accountSectionSchemas.personal`.
- **States present:** no h1; field errors; toast.
- **Static review:** inspected, confirmed issue (F-BUY-016, F-BUY-025, F-BUY-037)

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-BUY-05-01 | camera icon | "Change profile picture" (sr-only) | upload | setAvatar (+ company logo copy) | always | same as C-BUY-04-01 |
| C-BUY-05-02 | Edit business profile | — | link (outline) | /buyer/profile | always | account-form.tsx:90 |
| C-BUY-05-03 | privacy notice | — | link | /privacy | always | account-form.tsx:112 (leaves workspace; is a legal page) |
| C-BUY-05-04 | Full name | — | field | form | always | `required` attr, form is `noValidate` |
| C-BUY-05-05 | Verified email (read-only) | — | field (email, readOnly) | — | always | |
| C-BUY-05-06 | Contact mobile | — | field (tel) | form | always | placeholder "09XXXXXXXXX" |
| C-BUY-05-07 | Save details | — | submit | saveProfile | always | |

### S-BUY-06 `/buyer/rfqs` — RFQ list ("Manage RFQs")
- **Source:** app/(buyer)/buyer/rfqs/page.tsx:1-84, app/(admin)/admin/orders/list-controls.tsx:49-88 (Pager), lib/data/admin-money.ts:27 (parseListParams)
- **Audience / shell:** buyer, WorkspaceShell(buyer). Tab "Manage RFQs · BUYSON".
- **Purpose:** the buyer's structured RFQs (table `rfqs`), newest first, paged.
- **Reached from:** nav "My RFQs" (nav.ts:12), dashboard tiles and "See all RFQs" (buyer-dashboard.tsx:85,144), RFQ form close fallback (rfq-form.tsx:399), RFQ detail back link "← All requests" (rfq-detail.tsx:36).
- **Data / permission:** `loadDealPage("buyer_rfqs", params)`; RLS.
- **States present:** empty "Ready to source something?" (`:75`); filtered-empty: n/a (no filters); out-of-range page shows the empty state although RFQs exist (F-BUY-029); no search, no status filter, no date column.
- **Static review:** inspected, confirmed issue (F-BUY-006, F-BUY-009, F-BUY-028, F-BUY-029)

Header: eyebrow "Your requests", h1 "Manage RFQs", description "Every requirement and response in one workspace." Columns: Ref, Product, Quantity (`qty` + raw unit e.g. "pcs"), Status (StatusPill), Action.

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-BUY-06-01 | + New RFQ | — | link (button) | /buyer/rfqs/new | always | `:29-31` |
| C-BUY-06-02 | Edit draft | — | link (outline sm) | /buyer/rfqs/new?draft={id} | status `draft` | `:61-66`; one per row, names don't include the ref |
| C-BUY-06-03 | View | — | link (outline sm) | /buyer/rfqs/{id} | not draft | `:65`; repeated "View" with no row context |
| C-BUY-06-04 | Create your first request | — | link (button) | /buyer/rfqs/new | empty | `:76-78` |
| C-BUY-06-05 | Previous | — | link | ?page=n-1 | page > 1 | Pager (admin component) |
| C-BUY-06-06 | Next | — | link | ?page=n+1 | page < pages | Pager; text "N results · page x of y" |

### S-BUY-07 `/buyer/rfqs/new` — Create request / Edit request (RFQ form)
- **Source:** app/(buyer)/buyer/rfqs/new/page.tsx:1-55, app/(buyer)/buyer/rfqs/new/rfq-form.tsx:1-749, components/rfq-attachments.tsx (AttachmentList), lib/validation/forms.ts:130-191 (`rfqSchema`, `rfqDraftSchema`), lib/actions/deals.ts (`saveRfq`)
- **Audience / shell:** buyer, WorkspaceShell(buyer). Tab "Create request · BUYSON" (also when editing).
- **Purpose:** post a structured RFQ (status → `under_review`, supabase/migrations/20261112105243_deals.sql:400) or save a draft; edit a draft or a `needs_information` RFQ.
- **Variants:** create (blank, or prefilled from `?product=` — "Reference supplier: …" specs, MOQ, unit — or `?need=` AI text); edit draft (`?draft=`, status draft); edit-and-resubmit (`needs_information`, shows "Note from BUYSON: {reviewNote}", `:473-475`). Unknown or non-editable `?draft=` silently falls back to a blank create form (page.tsx:108-114, F-BUY-036).
- **Reached from:** nav "New Request" (nav.ts:18), dashboard "New RFQ" (buyer-dashboard.tsx:73), RFQ list "+ New RFQ"/"Create your first request"/"Edit draft", RFQ detail "Edit draft"/"Edit and resubmit" (rfq-detail.tsx:121), public: buyers page (app/(public)/buyers/page.tsx:83,202), marketplace (marketplace-client.tsx:321,607), requests board (app/(public)/requests/page.tsx:29,38), help (app/(public)/help/page.tsx:20), AI basket `?need=` (components/ai-basket.tsx:120), public nav "Post a Request" (nav.ts:68).
- **Data / permission:** `loadDeal(draftId)` and owner/status check (page.tsx:108-114); `getNumberSettings(["rfq_max_per_day"])`; uploads to `rfq-files` bucket from the browser, then `saveRfq` (server re-validates; Zod client-side for feedback).
- **States present:** field errors with focus on first invalid (`:317-324`); upload progress "Uploading i of n…", "Saving…"/"Posting…" (`:353,364`) mirrored to an sr-only live region (`:721-723`); success toasts "Saved for later" / "Request posted. BUYSON will check it soon." (`:382`); partial failure toast "Your request was saved. Some files could not be added — open it to check." (`:371`); network error toast (`:387`); double-submit guarded (`busy`, `done`).
- **Static review:** inspected, confirmed issue (F-BUY-009, F-BUY-024, F-BUY-031, F-BUY-036)

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-BUY-07-01 | ✕ icon | Close | button | `window.confirm("Discard this post?")` if changed, then `router.back()` or /buyer/rfqs | always | `:461-469`; name does not say it discards |
| C-BUY-07-02 | What do you need? | — | field (textarea, autofocus) | form `post` (first line → product, rest → description, lib/rfq-post.ts:2) | always | placeholder "What do you need, {firstName}?"; hint "Example: 500 black shirts…"; paste of images adds photos |
| C-BUY-07-03 | Add photos | Add photos (label wraps sr-only file input) | upload | addFiles (EXIF stripped) | not busy | JPG/PNG/WebP |
| C-BUY-07-04 | Add a file | Add a file | upload | addFiles | not busy | .pdf, .docx, .xlsx; up to 10 files, 10 MB each |
| C-BUY-07-05 | (per attachment) remove | (from AttachmentList) | button | removes kept/picked file, focus → Add photos | not busy | components/rfq-attachments.tsx |
| C-BUY-07-06 | How many? | — | field (number, inputMode numeric) | `quantity` | always | hint "Example: 500 pieces" |
| C-BUY-07-07 | (unit) | Unit | select | `unit`: pieces, boxes, packs, sets, kilograms | always | aria-label only |
| C-BUY-07-08 | Deliver where? / City or town | — | field | `city` | always | defaults to profile city |
| C-BUY-07-09 | Province (placeholder) | Province | field | `province` | always | free text, not the province list used by addresses |
| C-BUY-07-10 | In 1 week | — | button (aria-pressed) | sets requiredBy | always | |
| C-BUY-07-11 | In 2 weeks | — | button (aria-pressed) | sets requiredBy | always | |
| C-BUY-07-12 | In 1 month | — | button (aria-pressed) | sets requiredBy | always | |
| C-BUY-07-13 | Needed by? | — | field (date, min today) | `requiredBy` | always | |
| C-BUY-07-14 | What kind of product is it? | — | select | `categorySlug` ("Parent › Child") | always | "Choose one" default |
| C-BUY-07-15 | Details, budget, delivery and receipt (optional) | — | disclosure (`<details>`) | toggles section | always | open by default when any value set |
| C-BUY-07-16 | Anything else suppliers should know? | — | field (textarea) | `specs` | in details | blank posts as "As described in the request." (`:333`) |
| C-BUY-07-17 | How much do you plan to spend? (PHP) | — | field (inputMode decimal, placeholder 0.00) | `budget` | in details | |
| C-BUY-07-18 | How should it reach you? | — | select | No preference / The supplier delivers to me / I will pick it up / A freight or cargo company | in details | |
| C-BUY-07-19 | I need an official receipt (BIR invoice) | — | checkbox | `needsBirInvoice` | in details | |
| C-BUY-07-20 | Who can see this? | — | select | "Only suppliers BUYSON matches you with" / "Everyone on the Buyer Requests board" | always | public note shown when board chosen (`:688-692`) |
| C-BUY-07-21 | I agree BUYSON can share this request with suppliers who can make it. | — | checkbox | `sharingConsent` (required to post) | always | error "Tick this box to post your request." |
| C-BUY-07-22 | Post request | — | submit (data-intent submit) | saveRfq(submit=true) → /buyer/rfqs/{id} | not busy | label changes to "Preparing photos…"/progress |
| C-BUY-07-23 | Save for later | — | submit (link style, data-intent draft) | saveRfq(submit=false) → /buyer/rfqs/{id} | not busy | |
| C-BUY-07-24 | See matching suppliers | — | button (link style) | `window.open("/search?q=…", "_blank")` | always | opens a new tab, not announced (F-BUY-031) |

Footer text: "You can post up to {maxPerDay} requests a day. Posting is free."

### S-BUY-08 `/buyer/rfqs/[id]` — RFQ detail ("RFQ Details")
- **Source:** app/(buyer)/buyer/rfqs/[id]/page.tsx:1-22, components/rfq-detail.tsx:56-483 (role "buyer"), components/rfq-detail-client.tsx, components/quote-comparison.tsx, components/rfq-attachments.tsx
- **Audience / shell:** buyer, WorkspaceShell(buyer). Tab "RFQ Details · BUYSON".
- **Purpose:** status, specs, invited suppliers, quotations (cards + comparison table), counteroffers, select a supplier, pay the deal, per-supplier messages, cancel.
- **Variants (by `rfq.status`):** `draft` → notice "This request is a draft. Submit it to start matching with suppliers." + "Edit draft", no step bar; `needs_information` → warn "Note from BUYSON: …" + "Edit and resubmit"; `under_review`/`matching`/`invited`/`quoting` → step bar "1 Submitted · 2 Matching · 3 Invited · 4 Quotations · 5 Selected" (`:24-30`), buyer actions only while `quoting`; `supplier_selected` → "Selected supplier: {name} · ₱ · {selection ref}" + deal payment block; `cancelled` → "This request was cancelled." and messaging closed.
- **Reached from:** RFQ list "View" (rfqs/page.tsx:62), dashboard pipeline / "Compare quotes" (buyer-dashboard.tsx:130,169), order detail "From RFQ {ref}" (orders/[id]/page.tsx:104), RFQ form redirect after save (rfq-form.tsx:373,384), notifications.
- **Data / permission:** `loadDeal(id)`; page checks `r.buyerId === viewer` else `notFound()` (page.tsx:11-12); `orderForSelection`, `listMyAddresses`; actions `sendCounter`, `selectSupplier`, `answerCounter`, `cancelRfq`, `sendRfqMessage`, `startDealCheckout` (Zod schemas `counterOfferSchema`, `selectSupplierSchema`, `messageSchema`, `checkoutSchema`).
- **States present:** empty "No supplier invitations recorded yet." (`:228`), "No supplier quotations have been submitted for this request." (`:337`), "No counteroffers yet." (`:249`), "Messages become available after an eligible supplier is invited to this RFQ." (`:261`), "No messages in this conversation yet." (client `:283`); expired quote notice "This quotation has expired. Request an updated offer." (`:414`); not-found via root; loading: quotes panel Suspense `fallback={null}` (`:233`).
- **Static review:** inspected, confirmed issue (F-BUY-009, F-BUY-010, F-BUY-011, F-BUY-012, F-BUY-013, F-BUY-017, F-BUY-028, F-BUY-033, F-BUY-035, F-BUY-039)

Header: eyebrow "Sourcing request · {ref}", h1 = product, StatusPill + "{qty} {unit} · {city}, {province}". Panels (h2): "Product & specifications", "Matched suppliers", "Latest quotations" (eyebrow "Compare with clarity", aside "{n} supplier offer(s)"), "Negotiation history", "Conversation" ("Only you and this supplier can see this conversation.").

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-BUY-08-01 | ← All requests | — | link (outline sm) | /buyer/rfqs | always | `:36,117` |
| C-BUY-08-02 | Edit draft / Edit and resubmit | — | link | /buyer/rfqs/new?draft={id} | `draft` / `needs_information` | `:120-124` |
| C-BUY-08-03 | Cancel request | — | dialog-trigger | opens S-BUY-11 | not `cancelled`/`supplier_selected` (incl. draft) | client `:200` |
| C-BUY-08-04 | (attachments) file links / thumbnails | — | link | `/rfq-files/{id}` | when attachments | components/rfq-attachments.tsx |
| C-BUY-08-05 | view order | — | link | /buyer/orders/{orderId} | selection exists and order started | `:158`; text "Order awaiting payment:" or "Order placed:" (also for cancelled orders, F-BUY-013) |
| C-BUY-08-06 | Deliver to | — | select | address id | selection, no order, not pickup, ≥1 address | client `:342-350` |
| C-BUY-08-07 | manage addresses | — | link (raw `<a>`) | /buyer/addresses | selection, no order, no addresses | client `:354`; full reload, no way back (F-BUY-021) |
| C-BUY-08-08 | Pay with | — | select | QR Ph… / GCash / Maya (e-wallet) / Card / Online banking | selection, no order | client `:359-366`; order differs from cart |
| C-BUY-08-09 | Proceed to payment | — | button | startDealCheckout → gateway redirect | selection, no order; disabled without address | client `:367` |
| C-BUY-08-10 | Approved supplier (badge) | "Approved supplier: how BUYSON verifies suppliers" | link | /how-we-verify | comparison table, approved suppliers, ≥2 quotes | supplier-card.tsx:23-37 |
| C-BUY-08-11 | Counteroffer | — | dialog-trigger | opens S-BUY-09 | `quoting`, quote unexpired, no own open counter | client `:56-65`; else text "Waiting for {supplier} to answer your counteroffer." |
| C-BUY-08-12 | Select supplier | — | dialog-trigger | opens S-BUY-10 | `quoting`, unexpired, invite `accepted` | client `:69-73`; no explanation when hidden |
| C-BUY-08-13 | Accept | — | button | answerCounter(accept) | open counter from supplier, `quoting` | client `:183`; no confirmation |
| C-BUY-08-14 | Decline | — | button | answerCounter(decline) | same | client `:186` |
| C-BUY-08-15 | Supplier conversation | — | select | switches thread | > 1 thread | client `:255-263` |
| C-BUY-08-16 | Message | — | field (textarea) | `body` | composer "send" (not cancelled) | placeholder "Ask about specifications, turnaround, or quotation details…" |
| C-BUY-08-17 | Send message | — | submit | sendRfqMessage | composer "send" | idempotency key reused on retry |

### S-BUY-09 Dialog "Propose a counteroffer" (on S-BUY-08)
- **Source:** components/rfq-detail-client.tsx:75-112
- **Purpose:** buyer counter on a supplier quote. Description "To {supplier} on {quote ref}. Prices are indicative until the supplier confirms."
- **States present:** field errors (useServerForm); toast "Counteroffer sent"; new idempotency key per open.
- **Static review:** inspected, no issue

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-BUY-09-01 | Proposed quantity | — | field (number) | `quantity` | — | default quote quantity |
| C-BUY-09-02 | Unit price (PHP) | — | field (inputMode decimal) | `unitPrice` | — | pre-filled via centavosToInput |
| C-BUY-09-03 | Lead time (days) | — | field (number) | `leadDays` | — | |
| C-BUY-09-04 | Payment terms | — | field | `paymentTerms` | — | |
| C-BUY-09-05 | Negotiation note | — | field (textarea) | `message` | — | |
| C-BUY-09-06 | Send counteroffer | — | submit | sendCounter | — | |
| C-BUY-09-07 | (dialog close ✕) | (Dialog default) | button | closes | — | no explicit Cancel button |

### S-BUY-10 Dialog "Confirm supplier selection" (on S-BUY-08)
- **Source:** components/rfq-detail-client.tsx:114-168
- **Purpose:** choose original quote or an accepted counteroffer and select the supplier. Text: "Selecting a supplier shares your name, business name, email and mobile number with them. You will pay {₱} through BUYSON next." / "Amount to pay: {₱} for {n} units."
- **States present:** ack error inline (`role="alert"`); toast "Supplier selection recorded"; dialog closes and the page shows the deal payment block (no direct redirect to payment).
- **Static review:** inspected, confirmed issue (F-BUY-011, F-BUY-028)

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-BUY-10-01 | Commercial terms to accept | — | select | "Original latest quotation" / "Accepted negotiation: ₱/unit · n units" | — | |
| C-BUY-10-02 | I understand final fees, delivery and purchase terms must be separately confirmed. | — | checkbox | `ack` (required) | — | contradicts "You will pay … next" (F-BUY-011) |
| C-BUY-10-03 | Select supplier and continue to payment | — | submit | selectSupplier | — | |

### S-BUY-11 Dialog "Cancel this request?" (on S-BUY-08)
- **Source:** components/rfq-detail-client.tsx:194-222
- **Purpose:** cancel an open RFQ. "Suppliers can no longer quote, and the request cannot be reopened."
- **Static review:** inspected, confirmed issue (F-BUY-017)

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-BUY-11-01 | (none — empty box) | Reason (optional) | field (textarea) | reason | — | no visible label or placeholder (`:209`) |
| C-BUY-11-02 | Keep it open | — | button | closes | — | |
| C-BUY-11-03 | Cancel request | — | button | cancelRfq → toast "Request cancelled" | — | |

### S-BUY-12 `/buyer/saved` — Saved
- **Source:** app/(buyer)/buyer/saved/page.tsx:1-20, app/(buyer)/buyer/saved/saved-client.tsx:1-81, components/saved-items-provider.tsx, components/product-card.tsx, components/supplier-card.tsx, components/save-button.tsx
- **Audience / shell:** buyer, WorkspaceShell(buyer). Tab "Saved · BUYSON".
- **Purpose:** saved products and suppliers (account-stored).
- **Reached from:** nav "Saved" (nav.ts:13) only.
- **Data / permission:** `listMySaved`, `listLiveProductsByIds`, `listSuppliers`.
- **States present:** empty "No saved products yet." (`:50`) / "No saved suppliers yet." (`:72`); unavailable product row "This product is no longer available." (`:41`, no name).
- **Static review:** inspected, confirmed issue (F-BUY-006, F-BUY-007, F-BUY-032)

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-BUY-12-01 | product image + title | — | link | /products/{id} (public) | per saved product | product-card.tsx:43,66 |
| C-BUY-12-02 | heart icon | "Save {title}" (aria-pressed) | button | toggle saved | per product | save-button.tsx:20-27; same name when saved |
| C-BUY-12-03 | Remove | — | button | toggle("product", id) | unavailable product | `:42`; name lacks which product |
| C-BUY-12-04 | Browse the marketplace | — | link (outline) | /marketplace | no saved products | |
| C-BUY-12-05 | supplier name | — | link | /suppliers/{id} (public) | per saved supplier | supplier-card.tsx:78-79 |
| C-BUY-12-06 | Approved supplier | "Approved supplier: how BUYSON verifies suppliers" | link | /how-we-verify | approved | supplier-card.tsx:26 |
| C-BUY-12-07 | heart icon | "Save {businessName}" | button | toggle saved | per supplier | supplier-card.tsx:90 |
| C-BUY-12-08 | Request quote | — | link (button) | /messages?supplier={id}&rfq=1 → /buyer/messages (chat RFQ) | per supplier | supplier-card.tsx:118-122; creates a chat RFQ, not an `rfqs` row (F-BUY-006) |
| C-BUY-12-09 | Message supplier | "Message {businessName}" | button | MessageSupplierButton → chat | per supplier | components/message-supplier-button.tsx:23 |
| C-BUY-12-10 | Browse suppliers | — | link (outline) | /suppliers | no saved suppliers | |

### S-BUY-13 `/buyer/cart` — Your Cart (checkout)
- **Source:** app/(buyer)/buyer/cart/page.tsx:1-23, app/(buyer)/buyer/cart/cart-client.tsx:1-562, lib/actions/orders.ts:63-234 (`updateCartItem`, `removeCartItem`, `checkoutSchema`, `quoteCartShipping`, `startCheckout`, `cancelCheckout`)
- **Audience / shell:** buyer, WorkspaceShell(buyer). Tab "Your Cart · BUYSON", h1 "Your Cart".
- **Purpose:** edit quantities, pick address and method, see live courier price, start one checkout for all suppliers.
- **Variants:** empty; open checkout in progress (blocks new checkout, `:366-384`); blocked (unavailable / price on request / below MOQ, `:325-329,532`); no address; delivery price loading / expired / zone-fee fallback (`DeliveryNote :178-215`); COD block only when `cod_max_order_centavos > 0` (currently 0 → hidden).
- **Reached from:** nav "Cart" (nav.ts:14), header cart icon (workspace-shell.tsx:25,159), add-to-cart toast link (components/add-to-cart.tsx:104), AI basket "View cart" (components/ai-basket.tsx:95), public header cart (components/site-header.tsx:148).
- **Data / permission:** `getCart`, `getCheckoutOptions`, `getNumberSettings(["checkout_ttl_minutes"])`, `getOpenCheckout`; idempotency key per page load (`page.tsx:16`); server Zod `checkoutSchema` (`orders.ts:80-88`), `start_checkout` RPC decides amounts.
- **States present:** empty "Your cart is empty." (`:283`); loading delivery "Getting delivery price..." (aria-live, `:193`); errors via toast; checkout disabled while pending/blocked/no address/open checkout/expired price/quoting (`:331`). Stock shortfall ("Only N left.") does not block (F-BUY-020).
- **Static review:** inspected, confirmed issue (F-BUY-006, F-BUY-007, F-BUY-020, F-BUY-021, F-BUY-027, F-BUY-028, F-BUY-033)

Text: notice "Each supplier ships and bills separately; you pay once."; per supplier "Supplier total ₱", "Subtotal ₱ (+ items priced on request)", "Delivery ₱ / Live courier price, held until {h:mm a}"; aside "Total ₱"; footer "You will pay on the secure payment page. Stock is held for {n} minutes."

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-BUY-13-01 | Continue payment | — | link (button lg) | gateway resume URL | open checkout | `:375` |
| C-BUY-13-02 | Cancel and edit cart | — | button | cancelCheckout → toast "Payment cancelled. Edit your cart and check out again." | open checkout | `:378` |
| C-BUY-13-03 | {line title} | — | link | /products/{productId} (public) | per line | `:113` |
| C-BUY-13-04 | send an RFQ | — | link | /messages?supplier=…&product=… → /buyer/messages chat | line priced on request | `:120`; label says RFQ, opens a chat (F-BUY-006) |
| C-BUY-13-05 | − icon | "Decrease quantity for {title}" | button | updateCartItem(q-1) | not pending, q > 1 | allows going below MOQ |
| C-BUY-13-06 | (quantity) | "Quantity for {title}" | field (number, inputMode numeric) | updateCartItem on blur/Enter | not pending | |
| C-BUY-13-07 | + icon | "Increase quantity for {title}" | button | updateCartItem(q+1) | not pending | not capped at stock |
| C-BUY-13-08 | trash icon | "Remove {title}" | button | removeCartItem | not pending | no confirm/undo |
| C-BUY-13-09 | Refresh delivery price | — | button | re-quote | live price expired | `:198` |
| C-BUY-13-10 | Manage addresses | — | link | /buyer/addresses | no address (inside warn notice) | `:436` |
| C-BUY-13-11 | (address radio) "{label}: {recipient}" + phone · address | — | checkbox (radio group "Deliver to") | addressId | ≥1 address | `:440-457` |
| C-BUY-13-12 | Manage addresses | — | link | /buyer/addresses | ≥1 address | `:458` |
| C-BUY-13-13 | QR Ph (scan with any bank or e-wallet app) / Card / GCash / Maya (e-wallet) / Online banking | — | radio group "Payment method" | method | not COD-nothing-due | `:464-481`; default QR Ph |
| C-BUY-13-14 | Pay online / Cash on delivery | — | radio group "When to pay" | paymentOption | COD offered (setting > 0; currently off) | `:482-531` |
| C-BUY-13-15 | Proceed to payment (or "Place COD order") | — | button | startCheckout → gateway (`window.location.assign`) | see disabled rules | desktop `:534`, mobile sticky bar `:556` (two buttons, one visible per viewport) |

### S-BUY-14 `/buyer/orders` — My Orders
- **Source:** app/(buyer)/buyer/orders/page.tsx:1-85, lib/data/orders.ts:173-177 (`payUrlFor`), :219-236 (`listOrderPage`), Pager (admin list-controls)
- **Audience / shell:** buyer, WorkspaceShell(buyer). Tab "My Orders · BUYSON"; eyebrow "Purchases", h1 "My Orders", description "Payments, production and deliveries for everything you bought."
- **Purpose:** all orders, newest first, 50 per page.
- **Reached from:** nav "Orders" (nav.ts:15), fake pay page (app/pay/fake/[ref]/page.tsx:86, pay-buttons.tsx:12), COD-confirmed checkout redirect (lib/actions/orders.ts:232), public header "Order Tracking" (site-header.tsx:260), help (app/(public)/help/page.tsx:21).
- **Data / permission:** `listOrderPage("buyer")` filtered `buyer_id = user`.
- **States present:** empty "No orders yet." + "Browse the marketplace" (`:77-81`); no open/closed filter or search (data layer supports `closed`); out-of-range page shows an empty table (F-BUY-029).
- **Static review:** inspected, confirmed issue (F-BUY-001, F-BUY-022, F-BUY-029)

Columns: Ref, Supplier, Items ("{first title} +N more"), Total (`php`), Status, Date (`date`). Status: hand-rolled amber "Awaiting payment" for `pending_payment` (`:53-56`), else `StatusPill` — split orders with a balance show "Paid"/"In production" with no balance hint (F-BUY-001).

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-BUY-14-01 | {order ref} | — | link | /buyer/orders/{id} | per row | `:41` |
| C-BUY-14-02 | Pay now | — | link | gateway resume URL | `pending_payment` with pending provider session | `:60-64` |
| C-BUY-14-03 | Browse the marketplace | — | link (button) | /marketplace | no orders | |
| C-BUY-14-04 | Previous / Next | — | link | ?page= | > 1 page | Pager |

### S-BUY-15 `/buyer/orders/[id]` — Order Details
- **Source:** app/(buyer)/buyer/orders/[id]/page.tsx:1-443 and colocated `artwork-upload.tsx`, `proof-review.tsx`, `tracking-timeline.tsx`, `confirm-delivery.tsx`, `report-problem.tsx`, `review-form.tsx`, `cancel-order.tsx`; components/balance-actions.tsx:22-78
- **Audience / shell:** buyer, WorkspaceShell(buyer). Tab "Order Details · BUYSON" (static). Eyebrow = supplier name, h1 = order ref, description "From RFQ {ref}" link, header pill `OrderStatusPill` (`confirmed` → "Confirmed (cash on delivery)", `:38-45`).
- **Purpose:** items and totals, artwork/proof (custom), tracking, refunds, problems (claims), review, delivery-difference payment, payment, delivery, status history, cancel.
- **Variants:** custom vs stock (artwork/proof card `:143-188`); shipment present / courier awaiting booking ("The supplier will book the courier after production.", `:254`) / failed attempt / returned notices; refunds present; post-delivery (`delivered`/`completed`) → Problems + Review cards; `shippingDueCentavos > 0` → "Delivery price changed" card; payment card only when `cod` / `split` / pay URL exists (`:350`); awaiting delivery confirmation (non-courier or manual courier); pickup; cancellable.
- **Reached from:** order list (orders/page.tsx:41), claims list and claim detail (claims/page.tsx:49, claims/[id]/page.tsx:36), dashboard action items (lib/buyer-stats.ts:56), RFQ detail "view order" (rfq-detail.tsx:158), agreement card "View order" (components/agreement-card.tsx:371), notifications (e.g. "Balance due", deal_agreements.sql:315).
- **Data / permission:** `getOrder(id)` + `order.buyerId !== viewer.id → notFound()` (`:58-59`); signed file URLs (1 h); `claimsForOrder`, `claimSettings`, `reviewForOrder`; actions `addArtwork`, `respondProof`, `confirmDelivery`, `openClaim`, `postReview`, `cancelOrder`, `startBalanceCheckout`, `payShippingDifference`.
- **States present:** "No artwork uploaded yet." / "No proof sent yet." / "No problems reported."; not-found via root (F-BUY-008); toasts for every action; no back link to My Orders (F-BUY-030).
- **Static review:** inspected, confirmed issue (F-BUY-001, F-BUY-002, F-BUY-004, F-BUY-014, F-BUY-015, F-BUY-018, F-BUY-019, F-BUY-022, F-BUY-023, F-BUY-024, F-BUY-027, F-BUY-030, F-BUY-033, F-BUY-042)

Card titles: Items, Artwork and proof (h3 Artwork, Proofs), Tracking, Refunds, Problems with this order, Your review, Delivery price changed, Payment, Delivery, Status. Totals rows: "Items subtotal", "Quoted fees (setup, shipping, tax)" (if > 0), "Courier fee" (if > 0), "Total". Split payment rows (`:362-376`): balance > 0 → "Downpayment paid {paidOnline}" + "Balance due {total − paidOnline}"; else "Paid online {₱} (fully paid)". COD rows: "Paid online", "Due on delivery". No row for a plain online order (F-BUY-014).

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-BUY-15-01 | {RFQ ref} ("From RFQ …") | — | link | /buyer/rfqs/{rfqId} | order from an RFQ deal | `:104` |
| C-BUY-15-02 | {artwork file name} | — | external-link (new tab) | signed storage URL | custom, per artwork | `FileLink :47-54`; new tab not announced |
| C-BUY-15-03 | Artwork file | — | upload | file input (PDF/JPG/PNG/WebP ≤ 20 MB) | custom, `paid`/`confirmed`, no approved proof | artwork-upload.tsx:61-69 |
| C-BUY-15-04 | Upload artwork | — | submit | storage upload + addArtwork → toast "Artwork uploaded" | same | errors via toast only |
| C-BUY-15-05 | Proof version {n} | — | external-link (new tab) | signed storage URL | per proof | `:178` |
| C-BUY-15-06 | I checked the size, spelling and image quality. The approved proof is final and cancellation ends. | — | checkbox | enables Approve | latest proof `sent` | proof-review.tsx:35-38 |
| C-BUY-15-07 | Approve proof | — | button | respondProof(true) | checkbox ticked | |
| C-BUY-15-08 | What needs to change? (placeholder) | What needs to change | field (textarea) | note | latest proof `sent` | inline error `role="alert"` |
| C-BUY-15-09 | Request changes | — | button | respondProof(false, note) | latest proof `sent` | |
| C-BUY-15-10 | Track on {carrier}'s site | — | external-link (new tab) | courier site | shipment with known carrier site | `:218-225` |
| C-BUY-15-11 | Copy tracking number / Copied | — | button | clipboard | same | tracking-timeline.tsx:55-61 |
| C-BUY-15-12 | Track on Lalamove | — | external-link (new tab) | shipment.shareLink | share link set | `:230-239` |
| C-BUY-15-13 | {claim ref} | — | link | /buyer/claims/{id} | post-delivery, per claim | `:294` |
| C-BUY-15-14 | Report a problem | — | button | opens inline report form (S-BUY-16) | post-delivery, no open claim | report-problem.tsx:141 |
| C-BUY-15-15 | 1 star … 5 stars | — | radio group "Your rating" | rating | post-delivery, no review | review-form.tsx:32-42 |
| C-BUY-15-16 | Comments (optional) | — | field (textarea) | body | same | |
| C-BUY-15-17 | Submit review | — | submit | postReview → "Thanks for your review" | same | errors via toast only |
| C-BUY-15-18 | (method select) | Payment method | select | QR Ph… / Card / GCash / Maya (e-wallet) / Online banking | delivery difference due | balance-actions.tsx:61-72; no visible label |
| C-BUY-15-19 | Pay delivery difference ₱{n} | — | button | payShippingDifference → gateway | `shippingDueCentavos > 0`, not cancelled | `:345` |
| C-BUY-15-20 | (method select) | Payment method | select | as above | split, balance > 0, not pending/cancelled | |
| C-BUY-15-21 | Pay balance ₱{n} | — | button | startBalanceCheckout → gateway | same | `:374` |
| C-BUY-15-22 | Pay now | — | link (button) | gateway resume URL | `pending_payment` with pending session | `:377-381`; amount not shown (split downpayment, F-BUY-002) |
| C-BUY-15-23 | Confirm delivery | — | button | confirmDelivery → "Delivery confirmed" | `shipped` and (not courier or manual courier) | confirm-delivery.tsx:10; no confirmation (F-BUY-019) |
| C-BUY-15-24 | Cancel order | — | dialog-trigger | opens S-BUY-17 | `paid`/`confirmed`, no approved proof, custom within window | `:438`; hint "You can cancel until {dateTime}." |

### S-BUY-16 Inline form "Report a problem" (on S-BUY-15)
- **Source:** app/(buyer)/buyer/orders/[id]/report-problem.tsx:53-210
- **Purpose:** open a claim with type, items, description, evidence; navigates to the new claim.
- **Variants:** all windows closed → "The report windows for this order have closed." + Close (`:144-152`); no type fits the checked items → "Nothing can be reported for the items you checked." (`:159`).
- **States present:** validation via toast only (first Zod issue) (F-BUY-018); "Upload failed. Try again."; success toast "Problem reported" → /buyer/claims/{claimId}; claim id reused on retry.
- **Static review:** inspected, confirmed issue (F-BUY-018, F-BUY-023, F-BUY-028, F-BUY-042)

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-BUY-16-01 | "Damaged, wrong or missing — within N days" / "Change of mind return — within N days, standard items only, you pay return shipping" / "Print defect — within N days, custom items" | — | radio group "What happened?" | type | per window and item fit | `:160-165`; "1 days" possible |
| C-BUY-16-02 | {item title (variant)} | — | checkbox group "Which items? (leave all unchecked for the whole order)" | itemIds | per item | |
| C-BUY-16-03 | What is the problem? | — | field (textarea) | description (≥ 10 chars) | — | hint "At least 10 characters." |
| C-BUY-16-04 | Photos or videos | — | upload (multiple) | evidence (JPG/PNG/WebP/PDF/MP4/MOV, ≤ 50 MB, ≤ 10) | — | error text says "photo or PDF" |
| C-BUY-16-05 | Send report | — | submit | uploads + openClaim | — | pending-disabled |
| C-BUY-16-06 | Cancel | — | button | closes form | — | |
| C-BUY-16-07 | Close | — | button | closes "windows closed" notice | windows closed | |

### S-BUY-17 Dialog "Cancel this order?" (on S-BUY-15)
- **Source:** app/(buyer)/buyer/orders/[id]/cancel-order.tsx:19-61, lib/actions/orders.ts:379-385, lib/refunds.ts:16-69
- **Purpose:** cancel and refund. Description: "You get ₱{n} back, the amount you paid online, to your original payment method." or "Nothing was paid online, so there is nothing to refund." + "Custom orders can be cancelled until {dateTime}, or until you approve the proof if that comes first." or "You can cancel until the supplier starts production."
- **States present:** success toast "Order cancelled; refund sent" / "Order cancelled"; on refund settlement failure the order stays cancelled but the buyer sees an error toast, the dialog stays open, and the page is not refreshed (F-BUY-004).
- **Static review:** inspected, confirmed issue (F-BUY-004, F-BUY-017)

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-BUY-17-01 | Reason (optional) (placeholder only) | Reason (optional) | field (textarea) | reason | — | no visible label |
| C-BUY-17-02 | Keep order | — | button | closes | — | |
| C-BUY-17-03 | Cancel order | — | button | cancelOrder | not pending | same label as the trigger |

### S-BUY-18 `/buyer/claims` — My Claims
- **Source:** app/(buyer)/buyer/claims/page.tsx:1-69
- **Audience / shell:** buyer, WorkspaceShell(buyer). Tab "My Claims · BUYSON"; eyebrow "Purchases", h1 "My Claims", description "Damaged, wrong or missing items, returns and print defects you reported on your orders."
- **Purpose:** list of the buyer's claims.
- **Reached from:** nav "Claims" (nav.ts:16) only.
- **Data / permission:** `listClaims("buyer")`; not paged.
- **States present:** empty "No claims yet." (no guidance on how to report: from an order page). No filter.
- **Static review:** inspected, confirmed issue (F-BUY-023)

Columns: Ref, Order, Supplier, Type ("Change-of-mind return" spelling), Status (StatusPill), Opened (`date`).

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-BUY-18-01 | {claim ref} | — | link | /buyer/claims/{id} | per row | |
| C-BUY-18-02 | {order ref} | — | link | /buyer/orders/{orderId} | per row | |

### S-BUY-19 `/buyer/claims/[id]` — Claim Details
- **Source:** app/(buyer)/buyer/claims/[id]/page.tsx:1-195, app/(buyer)/buyer/claims/[id]/buyer-claim-actions.tsx:1-140, components/claim-thread.tsx
- **Audience / shell:** buyer, WorkspaceShell(buyer). Tab "Claim Details · BUYSON"; eyebrow supplier name, h1 claim ref, description "Order {ref}" link, header StatusPill.
- **Purpose:** what was reported, supplier response, BUYSON decision, outcome (refund/replacement/return), messages, next steps, timeline.
- **Variants:** remedy refund (rows "Agreed refund", "Restocking fee", "Refunded to your payment method ₱ + pill", "Paid back directly by the supplier", "Reference: …", "Waiting for the supplier's transfer"); remedy replacement; return required ("RA number", "Return shipping", return instructions); closed (resolved/declined/cancelled → no composer).
- **Reached from:** claims list (claims/page.tsx:44), order detail claims list (orders/[id]/page.tsx:294), report-problem redirect (report-problem.tsx:136), dashboard "Open claim …" (buyer-stats.ts:63).
- **Data / permission:** `getClaim(id)`; `claim.buyerId !== viewer.id → notFound()` (`:93`); `claimSettings()`; actions `recordReturnShipment`, `escalateClaim`, `cancelClaim`, `addClaimMessage` (Zod `trackingSchema`, `noteSchema`, `messageSchema`).
- **States present:** "No messages yet."; "No updates yet." (timeline); "Next steps" card hidden when no action (`buyer-claim-actions.tsx:293`).
- **Static review:** inspected, confirmed issue (F-BUY-005, F-BUY-030, F-BUY-038, F-BUY-041)

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-BUY-19-01 | {order ref} | — | link | /buyer/orders/{orderId} | always | `:36` |
| C-BUY-19-02 | {evidence file name} | — | external-link (new tab) | signed URL | per file | `:132` |
| C-BUY-19-03 | Message | — | field (textarea) | body | not closed | placeholder "Write to the supplier or BUYSON support" |
| C-BUY-19-04 | Send message | — | submit | addClaimMessage | not closed | |
| C-BUY-19-05 | Courier tracking reference for your return | — | field | trackingRef | `awaiting_return` and buyer pays | shows "Saved tracking reference: …" |
| C-BUY-19-06 | Save | — | submit | recordReturnShipment → "Return shipment saved" | same | vague label |
| C-BUY-19-07 | Ask BUYSON to review | — | dialog-trigger | opens S-BUY-20 | `rejected`, or `open` older than response days | |
| C-BUY-19-08 | Withdraw claim | — | dialog-trigger | opens S-BUY-21 | `open` or `rejected` | |

### S-BUY-20 Dialog "Ask BUYSON to review this claim?" (on S-BUY-19)
- **Source:** buyer-claim-actions.tsx:72-108. Description "BUYSON support will decide the claim. Add anything they should know (optional)."
- **Static review:** inspected, no issue

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-BUY-20-01 | Note for BUYSON | — | field (textarea) | note | — | |
| C-BUY-20-02 | Back | — | button | closes | — | |
| C-BUY-20-03 | Send to BUYSON | — | submit | escalateClaim → "Sent to BUYSON for review" | — | |

### S-BUY-21 Dialog "Withdraw this claim?" (on S-BUY-19)
- **Source:** buyer-claim-actions.tsx:110-140. Description "The claim will be closed. Nothing is refunded or returned for it."
- **Static review:** inspected, no issue

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-BUY-21-01 | Keep claim | — | button | closes | — | |
| C-BUY-21-02 | Withdraw | — | button | cancelClaim → "Claim withdrawn" | — | |

### S-BUY-22 `/buyer/addresses` — Delivery Addresses
- **Source:** app/(buyer)/buyer/addresses/page.tsx:1-15, app/(buyer)/buyer/addresses/address-book.tsx:1-188, components/location-picker.tsx:148-200
- **Audience / shell:** buyer, WorkspaceShell(buyer). Tab and h1 "Delivery Addresses" (nav says "Addresses").
- **Purpose:** add, edit, delete delivery addresses with a map pin.
- **Reached from:** nav "Addresses" (nav.ts:17), cart "Manage addresses" (cart-client.tsx:436,458), deal checkout "manage addresses" (rfq-detail-client.tsx:354), agreement card (components/agreement-card.tsx:229).
- **Data / permission:** `listMyAddresses`, `listProvinces`; `saveAddress` with `addressSchema` and idempotency key; `deleteAddress`.
- **States present:** empty "No delivery addresses yet. Add one to check out." (`:59`); field errors; toasts "Address saved" / "Address removed"; no return link to the page the buyer came from (F-BUY-021).
- **Static review:** inspected, confirmed issue (F-BUY-021)

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-BUY-22-01 | Edit | "Edit address for {recipient}" | button | loads address into form, scrolls/focuses | per address | label-in-name OK |
| C-BUY-22-02 | Delete | "Delete address for {recipient}" | dialog-trigger | opens S-BUY-23 | per address | |
| C-BUY-22-03 | Label (optional) | — | field | label | — | placeholder "e.g. Warehouse" |
| C-BUY-22-04 | Recipient | — | field | recipient | — | autocomplete name |
| C-BUY-22-05 | Mobile | — | field (tel) | phone | — | placeholder "09XXXXXXXXX" |
| C-BUY-22-06 | Address line 1 | — | field | line1 | — | |
| C-BUY-22-07 | Address line 2 (optional) | — | field | line2 | — | |
| C-BUY-22-08 | Barangay (optional) | — | field | barangay | — | |
| C-BUY-22-09 | City / municipality | — | field | city | — | |
| C-BUY-22-10 | Province | — | select | province list (+ legacy value) | — | hint "Pick from the list so the right courier fee applies." for legacy |
| C-BUY-22-11 | Postal code (optional) | — | field (inputMode numeric, max 4) | postalCode | — | |
| C-BUY-22-12 | Use my location | — | button | geolocation | — | location-picker.tsx:154 |
| C-BUY-22-13 | Clear pin | — | button | clears lat/lng | pin set | :157 |
| C-BUY-22-14 | (map) | "Map. Click or drag the pin to set the exact location. The latitude and longitude fields below do the same." | application | sets pin | — | :162-166 |
| C-BUY-22-15 | Latitude | — | field (number) | lat | — | |
| C-BUY-22-16 | Longitude | — | field (number) | lng | — | |
| C-BUY-22-17 | Add address / Save address | — | submit | saveAddress | — | |
| C-BUY-22-18 | Cancel | — | button | resets form | editing | |
| C-BUY-22-19 | OpenStreetMap contributors | — | external-link | openstreetmap.org/copyright | map attribution | location-picker.tsx:64 |

### S-BUY-23 Dialog "Delete this address?" (on S-BUY-22)
- **Source:** address-book.tsx:157-185. Description "{recipient}, {address} will be removed from your address book."
- **Static review:** inspected, no issue

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-BUY-23-01 | Keep it | — | button | closes | — | |
| C-BUY-23-02 | Delete | — | button (destructive) | deleteAddress → "Address removed" | — | |

### S-BUY-24 `/buyer/messages` — Messages
- **Source:** app/(buyer)/buyer/messages/page.tsx:1-9, components/workspace-messages.tsx:22-31, components/chat-panel.tsx (ChatPage `:1024-1137`; internals for the shared audit), app/messages/route.ts (redirector)
- **Audience / shell:** buyer, WorkspaceShell(buyer). Tab "Messages · BUYSON". No h1; the list heading is h2 "Chats" (chat-panel.tsx:444).
- **Purpose:** buyer-side direct chats and RFQ threads; in-chat RFQ form and offers/agreements (deal agreements with downpayment/balance — components/agreement-card.tsx).
- **Reached from:** header Messages menu (workspace-shell.tsx:168), `/messages?…` links (supplier cards "Request quote", cart "send an RFQ", Message supplier) via app/messages/route.ts:23-27. A link to a seller-side chat redirects to /supplier/messages (workspace-messages.tsx:26-29).
- **Data / permission:** `loadChatInbox(null, "buyer")`, `loadChatTarget`, `getMyProfile` (RFQ form city/province defaults); 30 s polling + Realtime.
- **States present:** empty "No chats yet. Use Message supplier or Request a Quote on any supplier to start one." / filtered-empty "No chats match." (`:516-520`); no-chat-open "Pick a chat to read it."; "Show older chats"/"Show older messages" with "Loading…".
- **Static review:** inspected (buyer wiring only), confirmed issue (F-BUY-001, F-BUY-006, F-BUY-025)

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-BUY-24-01 | Search chats (placeholder) | Search chats | field (search) | filters list | always | `:451-457` |
| C-BUY-24-02 | All / Unread / Negotiations | — | button (pressed pills) | filter | always (Buyers/Suppliers hidden on one-side page) | `:435-438` |
| C-BUY-24-03 | {chat row} | — (sr-only "Unread") | button | opens chat | per chat | `:473-509` |
| C-BUY-24-04 | Show older chats | — | button | loads more | hasMore | |
| C-BUY-24-05 | back arrow | Back to chats | button | closes thread (md:hidden) | chat open | `:724-733` |
| C-BUY-24-06 | document icon | Request a quote | button | opens in-chat RFQ form (RfqMessageForm) | own direct chat as buyer, no draft RFQ open | `:742-752` |
| C-BUY-24-07 | handshake icon | Set an offer | button | opens OfferForm | saved direct chat | `:754-764` |
| C-BUY-24-08 | View request / View supplier | — | link | chat.href (/suppliers/{id} for direct chats — public) | chat has href (xl:hidden; also in details aside `:905`) | leaves workspace |
| C-BUY-24-09 | Message | Message | field (textarea) | composer | chat open | placeholder "Write a message…"/"Send a message to start this chat." |
| C-BUY-24-10 | send icon | Send message | submit | send | chat open | `:269` |
| C-BUY-24-11 | Pay downpayment ₱ / Pay ₱ / Pay balance; View order | — | button / link | agreement-card actions; /buyer/orders/{id} | confirmed agreement / order exists | agreement-card.tsx:125-129,369-399; order box shows "Order {ref} · {Status}" (split "Paid" while balance due) |

### S-BUY-25 `/buyer/notifications` — Notifications
- **Source:** app/(buyer)/buyer/notifications/page.tsx:1-15, components/notifications-list.tsx:52-139
- **Audience / shell:** buyer, WorkspaceShell(buyer). h1 "Notifications", description "Your latest 50 updates, newest first. Opening this page marks them read."
- **Purpose:** buyer-side notifications grouped by link path.
- **Reached from:** header bell (workspace-shell.tsx:40,176), dashboard "All notifications" (buyer-dashboard.tsx:184).
- **Data / permission:** `listMyNotifications("buyer")`; `markNotificationsRead("buyer")` on mount.
- **States present:** empty per filter: "No notifications yet" (+ "Updates on your orders, quotes and claims show up here."), "No order updates", "No quote or request updates", "No claim updates", "No system notices"; mark-read error toast.
- **Static review:** inspected, no issue (buyer wiring)

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-BUY-25-01 | All (n) / Orders (n) / Quotes & Requests (n) / Claims (n) / System (n) | — | button (aria-pressed, group "Filter notifications") | filter | always | `:72-91` |
| C-BUY-25-02 | {title} + body + time | "Unread: " prefix (sr-only) | link | n.link (site paths only) | per notification | `:125-130` |

### S-BUY-26 Dead buyer branch — `components/dashboard-overview.tsx`
- **Source:** components/dashboard-overview.tsx:12-23 (buyer CTA "+ New sourcing request", actions "Create sourcing request", "Review my RFQs", "Browse marketplace")
- **Audience / shell:** none — only `app/(admin)/admin/page.tsx:6` renders `DashboardOverview`, with `role="admin"`.
- **Static review:** n/a (unreachable for buyers); see F-BUY-034.

### S-BUY-27 Not-found and error as seen from `/buyer/**`
- **Source:** app/not-found.tsx:1-25, app/error.tsx (h1 "Something went wrong", "Try again", link "/"); no boundary under app/(buyer).
- **Audience / shell:** buyer, but rendered with the public SiteHeader/SiteFooter, not the workspace shell.
- **Reached from:** `notFound()` in orders/[id], claims/[id], rfqs/[id], messages; any thrown error.
- **States present:** not-found "Page not found" / "The page may have moved, or the link is wrong."; error with retry.
- **Static review:** inspected, confirmed issue (F-BUY-008)

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-BUY-27-01 | Browse the marketplace | — | link | /marketplace | not-found | leaves workspace |
| C-BUY-27-02 | Go home | — | link | / | not-found and error | public home, not /buyer |
| C-BUY-27-03 | Try again | — | button | reset() | error | |

---

## Findings

| ID | Where (surface / control, file:line) | Role / state / viewport | Expected | Actual | Impact | P | Disposition (proposed) | Status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| F-BUY-001 | S-BUY-14 status column (app/(buyer)/buyer/orders/page.tsx:53-59), S-BUY-15 header pill (orders/[id]/page.tsx:110), S-BUY-24 agreement card order box (components/agreement-card.tsx:367) | buyer, split-payment order after downpayment, any viewport | A split order with an unpaid balance is labelled as partly paid ("Downpayment paid", "Balance due ₱…") wherever its status shows | Status `paid` (set after the downpayment) renders "Paid" in the list, the detail header and the green chat box; the list has no balance column or hint. Only the detail Payment card shows "Balance due". The order cannot ship until paid (check_ready, deal_agreements.sql:388-390) | Buyer believes the order is fully paid and misses the balance; order stalls | P0 | repair | confirmed issue |
| F-BUY-002 | S-BUY-15 Payment card (orders/[id]/page.tsx:77,362-381) | buyer, split order in `pending_payment` | Card shows the downpayment due now and the balance due later | `balance = total − paidOnline` = full total, so it shows "Downpayment paid ₱0.00" and "Balance due ₱{total}" next to a "Pay now" button that actually charges only the downpayment; `order.downpaymentCentavos` (lib/types.ts:281) is never shown | Wrong next-payment amount implied | P1 | repair | confirmed issue |
| F-BUY-003 | S-BUY-03 "Action needed" (lib/buyer-stats.ts:53-66) | buyer, split balance due or delivery difference due | Payments the buyer owes appear in "Action needed" (its empty state promises "Payments … show up here.", buyer-dashboard.tsx:108) | Only `pending_payment` orders are listed; split balances (`paidOnline < total`) and `shippingDueCentavos > 0` delivery top-ups never appear | Orders wait on unpaid balances/top-ups the dashboard never surfaces | P1 | repair | confirmed issue |
| F-BUY-004 | S-BUY-17 Cancel order (cancel-order.tsx:52; lib/actions/orders.ts:379-385; lib/refunds.ts:38-44) | buyer, paid order, refund gateway timeout/refusal | Order cancellation outcome is shown as done, with the refund state reported separately | `cancel_order` commits first; if `settleRefundGroup` fails the action returns `{ok:false}`, so the buyer sees an error toast "The refund is not confirmed yet. BUYSON finance can retry it from Payments." while the order is already cancelled; the dialog stays open and `router.refresh()` is skipped, so "Cancel order" still shows | Misleading order outcome; buyer may retry or think nothing happened; internal wording ("finance", "Payments") | P0 | repair | confirmed issue |
| F-BUY-005 | S-BUY-03 "Action needed" (lib/buyer-stats.ts:50,62-64); S-BUY-19 canEscalate (claims/[id]/page.tsx:96) | buyer with a rejected claim or an RFQ in `needs_information` | Items that need the buyer (escalate a rejected claim, answer BUYSON's request for information) appear in "Action needed" | `CLOSED_CLAIM` treats `rejected` as closed (the claim page still offers "Ask BUYSON to review" and "Withdraw"); RFQs needing information are only in the "In review" pipeline column, linked to the detail page | Buyer misses the escalation window and stalled RFQs | P2 | repair | confirmed issue |
| F-BUY-006 | S-BUY-13 C-BUY-13-04 (cart-client.tsx:120), S-BUY-12 C-BUY-12-08 (supplier-card.tsx:118-122), S-BUY-24 C-BUY-24-06; supabase/migrations/20261124142925_direct_rfq.sql:1-2 | buyer | One request-for-quotation concept with one list | Two flows share the RFQ name: structured RFQs (/buyer/rfqs/new → `rfqs` table, listed in My RFQs and the dashboard) and chat RFQs ("Request quote", "send an RFQ", "Request a quote" icon → direct_messages, "never create a public.rfqs row"). Chat RFQs and their offers never appear in My RFQs, the pipeline or tiles. Cart link "send an RFQ" opens a chat, not an RFQ form | Buyer cannot find requests they sent; counts on the dashboard are incomplete | P2 | consolidate (needs owner decision) | confirmed issue |
| F-BUY-007 | nav "Suppliers" (components/nav.ts:19), dashboard "Try AI Mode" (buyer-dashboard.tsx:76), cart line titles (cart-client.tsx:113), Saved product/supplier cards (product-card.tsx:43,66; supplier-card.tsx:78), "Browse suppliers" (saved-client.tsx:73), chat "View supplier" (chat-panel.tsx:766-772) | buyer, all viewports | Links that leave the buyer workspace for public pages say so (as "Back to Marketplace" does) or stay inside the workspace | These go to /suppliers, /search, /products/{id}, /suppliers/{id} with the public SiteHeader and no workspace nav; a nav item ("Suppliers") sits among workspace pages with no hint | Workspace confusion; buyer loses the sidebar mid-task | P2 | clarify (label external destinations) or move (decide which belong in the workspace) | confirmed issue |
| F-BUY-008 | S-BUY-27 (no app/(buyer)/**/not-found.tsx or error.tsx; app/not-found.tsx:9-19) | buyer, wrong/foreign order/claim/RFQ id, or any server error | A not-found/error inside the buyer workspace keeps the shell and offers "Back to My Orders"/"Overview" | Root not-found renders the public header with "Browse the marketplace" and "Go home" (/); root error offers "Go home" | Buyer is dropped out of the workspace with no route back to their list | P2 | repair | confirmed issue |
| F-BUY-009 | nav "My RFQs" / "New Request" (nav.ts:12,18); list title "Manage RFQs", eyebrow "Your requests", "+ New RFQ", "Create your first request" (rfqs/page.tsx:10,25-31,77); dashboard "New RFQ", "RFQ pipeline" (buyer-dashboard.tsx:74,115); form "Create request"/"Edit request" (rfq-form.tsx:460, rfqs/new/page.tsx:6); detail eyebrow "Sourcing request", back "← All requests", tab "RFQ Details" (rfq-detail.tsx:36,105; rfqs/[id]/page.tsx:6) | buyer | One name for the concept, with "RFQ" explained once (style guide example "Request for Quotation") | Six names (RFQ, request, sourcing request, requirement, "Manage RFQs", "New Request") and "RFQ" is never expanded on buyer pages; "Manage" is a vague verb | Comprehension; nav and page titles do not match | P2 | clarify | confirmed issue |
| F-BUY-010 | quote card "Known total", "Valid through", "indicative offer", "Revision N" (rfq-detail.tsx:384-401); comparison "Estimated total", "Valid until", "Quote {ref} rev {n}" (quote-comparison.tsx:76,118,147); dashboard "Lowest estimated total … Valid until" (buyer-dashboard.tsx:165); aside "{n} supplier offer(s)" (rfq-detail.tsx:307) | buyer, RFQ with quotes | One name per figure (quote vs offer; estimated total; valid until) | Same total named "Known total" and "Estimated total"; "Valid through" vs "Valid until"; quotes counted as "offers" next to "counteroffers" | Comprehension of the comparison | P3 | clarify | confirmed issue |
| F-BUY-011 | S-BUY-10 (rfq-detail-client.tsx:119-120,153,163) | buyer selecting a supplier | The acknowledgment matches what happens next | Checkbox "I understand final fees, delivery and purchase terms must be separately confirmed." while the dialog says "You will pay ₱… through BUYSON next" and the button is "Select supplier and continue to payment" | Contradictory promise about whether terms are final before paying | P2 | clarify (needs owner decision on wording) | confirmed issue |
| F-BUY-012 | S-BUY-08 "Conversation" (rfq-detail.tsx:254-256); app/(admin)/admin/rfqs/[id]/page.tsx:58 | buyer | Privacy statement is accurate | "Only you and this supplier can see this conversation." but admins render the same RfqDetail with the threads (composer "none", rfq-detail.tsx:98) | Inaccurate privacy promise | P2 | clarify | confirmed issue |
| F-BUY-013 | S-BUY-08 C-BUY-08-05 (rfq-detail.tsx:155-161) | buyer, deal order cancelled | Cancelled deal order says so (and what to do next) | Any status other than `pending_payment` prints "Order placed: view order", including `cancelled`; link text is lowercase "view order" | Misleading order state on the RFQ | P2 | repair | confirmed issue |
| F-BUY-014 | S-BUY-15 Payment card condition (orders/[id]/page.tsx:350) | buyer, ordinary online-paid order | Order shows how and how much was paid (method, amount, date; `order.payment.method` and `paidAt` exist) | Payment card renders only for `cod`, `split` or a pay URL; a normal paid order has no payment information at all | Buyer cannot confirm payment on the order | P2 | repair | confirmed issue |
| F-BUY-015 | S-BUY-15 split rows (orders/[id]/page.tsx:365-371); supabase/migrations/20261127124305_lalamove.sql:639-642 | buyer, split order | Balance says when it is due ("pay before the order ships") and "Downpayment paid" shows the downpayment | No due condition or date is shown; "Downpayment paid" shows `paidOnlineCentavos`, which also includes any delivery top-up paid later | Buyer does not know the balance blocks shipping; label overstates the downpayment | P2 | clarify | confirmed issue |
| F-BUY-016 | S-BUY-04/05 C-BUY-04-01 (lib/actions/account.ts:65-70; components/avatar-upload.tsx:35-36) | buyer who also sells | Changing the personal profile picture in the buying workspace does not silently change the public storefront | setAvatar copies the new picture to the supplier's company logo; nothing on /buyer/account says so | Cross-workspace side effect on a public page | P2 | clarify (or gate) | confirmed issue |
| F-BUY-017 | S-BUY-11 C-BUY-11-01 (rfq-detail-client.tsx:209); S-BUY-17 C-BUY-17-01 (cancel-order.tsx:44) | buyer, sighted | Visible label for every field | Cancel-request reason is an empty textarea with only `aria-label`; cancel-order reason relies on placeholder text | Unclear field; placeholder disappears on typing | P2 | repair | confirmed issue |
| F-BUY-018 | S-BUY-16 (report-problem.tsx:106-108), ArtworkUpload (artwork-upload.tsx:34-41), ReviewForm (review-form.tsx:23-25) | buyer, invalid input | Field-level errors linked to the field, focus moves to it | Only the first Zod issue is shown as a toast; no `aria-invalid`, no inline message, no focus | Errors are easy to miss, especially with screen readers | P2 | repair | confirmed issue |
| F-BUY-019 | S-BUY-15 C-BUY-15-23 (confirm-delivery.tsx:10) | buyer, shipped order | Confirmation step for an irreversible action that starts the payout and claim windows | One click confirms delivery | Accidental confirmation | P2 | repair | confirmed issue |
| F-BUY-020 | S-BUY-13 (cart-client.tsx:134-136,293,325-329) | buyer, quantity above stock | Checkout is blocked, or the reason is listed, when quantity exceeds stock | "Only N left." shows but `blocked` ignores stock and the reason list omits it; the button stays enabled and the server refuses | Avoidable failed checkout | P2 | repair | confirmed issue |
| F-BUY-021 | Cart "Manage addresses" (cart-client.tsx:436,458); deal "manage addresses" raw `<a>` (rfq-detail-client.tsx:354); S-BUY-22 | buyer adding an address mid-checkout | After saving, a way back to the cart/RFQ | /buyer/addresses has no return link or `?next=`; the RFQ link uses a full-page `<a>` | Lost place in checkout | P2 | repair | confirmed issue |
| F-BUY-022 | orders list "Awaiting payment" (orders/page.tsx:53-56) vs detail/agreement `StatusPill` "Pending payment" (orders/[id]/page.tsx:39; agreement-card.tsx:367) | buyer | One label per status | Same status `pending_payment` reads "Awaiting payment" in the list and "Pending payment" on the detail page and in chat | Inconsistency | P3 | consolidate | confirmed issue |
| F-BUY-023 | claims list "Change-of-mind return" (claims/page.tsx:12) vs order page / report form "Change of mind return" (orders/[id]/page.tsx:26; report-problem.tsx:34) | buyer | One spelling | Two spellings, two copies of the label map | Inconsistency | P3 | consolidate | confirmed issue |
| F-BUY-024 | Section headings in sentence case: "Action needed", "RFQ pipeline", "Latest quotes", "Recent updates" (buyer-dashboard.tsx:94,115,153,183), "Artwork and proof", "Problems with this order", "Your review", "Delivery price changed" (orders/[id]/page.tsx:146,285,314,338), "Matched suppliers", "Latest quotations", "Negotiation history", "Product & specifications" (rfq-detail.tsx), "Saved products"/"Saved suppliers"; page title "Create request"/"Edit request" (rfq-form.tsx:460); tracking steps "Picked Up", "In Transit", "Out For Delivery" (tracking-timeline.tsx:8-14) vs event list "Picked up" (`sentence`, orders/[id]/page.tsx:245); `capitalize` class in OfferItem (rfq-detail.tsx:443), account role pill (account-form.tsx:61), "buyer hub" (workspace-shell.tsx:134) | buyer | Style guide: Title Case headings and primary buttons, sentence-case pills, small words lowercase, no `capitalize` | Observed house style on buyer pages is mostly sentence-case headings and buttons ("Proceed to payment", "Pay now", "Post request", "Compare quotes") mixed with Title Case ("New RFQ", "Log Out", "Switch to Selling", "Your Cart", "My Orders"); "For" capitalised; same status in two casings on one card | Visual inconsistency | P3 | repair | confirmed issue |
| F-BUY-025 | /buyer/messages (no h1; h2 "Chats", chat-panel.tsx:444); /buyer/account and /buyer/profile (only h2 name, account-form.tsx:58) | buyer, screen reader | One `<h1>` per page matching the title | No h1 on three pages | Heading navigation broken | P3 | repair | confirmed issue |
| F-BUY-026 | S-BUY-03 (buyer-dashboard.tsx:25) | buyer, slow data | Skeleton while the overview loads | `Suspense fallback={null}` leaves the main area blank; buyer `loading.tsx` never shows for this page | Looks broken while loading | P3 | repair | confirmed issue |
| F-BUY-027 | cart hold/expiry times 12-hour en-PH (cart-client.tsx:311,371) vs `dateTime()` 24-hour elsewhere; order tracking events and status history date-only (orders/[id]/page.tsx:246,429) while the timeline above shows date + time (tracking-timeline.tsx:44) | buyer | One time format; same event shows the same precision | Mixed 12/24-hour; same tracking event shown twice with different precision | Inconsistency, duplicate info | P3 | consolidate | confirmed issue |
| F-BUY-028 | Units: raw enum "pcs" (cart-client.tsx:124,131; rfqs/page.tsx:55; rfq-detail.tsx:111; quote-comparison.tsx:48), "pieces" (rfq-form.tsx:68), "units" (rfq-detail.tsx:349,391,448; rfq-detail-client.tsx:124-125), `label(unit)` on orders (orders/[id]/page.tsx:127). Plurals: "{leadDays} days" (rfq-detail.tsx:400,448; quote-comparison.tsx:91), "within {n} days" (report-problem.tsx:163) | buyer | One unit word per unit; correct singular | Same quantity shown as "pcs", "pieces" and "units"; "1 days" possible | Comprehension | P3 | consolidate | confirmed issue |
| F-BUY-029 | Pager reused from admin (app/(admin)/admin/orders/list-controls.tsx:49) on rfqs/page.tsx:81 and orders/page.tsx:74 | buyer, `?page=` beyond last | Clamp to last page or say "No results on this page" | Orders: empty table; RFQs: "Ready to source something?" empty state although RFQs exist | Misleading empty state | P3 | repair | confirmed issue |
| F-BUY-030 | Order and claim detail (orders/[id]/page.tsx:97-111; claims/[id]/page.tsx:100-112); tab titles "Order Details", "Claim Details", "Overview" | buyer | Back link to the list (RFQ detail has "← All requests"); tab title includes the ref; buyer Overview tab distinguishable from seller Overview | No back link; static tab titles; "Overview · BUYSON" for both workspaces | Navigation continuity | P3 | repair | confirmed issue |
| F-BUY-031 | RFQ form "See matching suppliers" (rfq-form.tsx:731-741); "Close" ✕ (rfq-form.tsx:461-469); file links on order/claim pages (`target="_blank"`) | buyer | New-tab links announce it; close button names its effect | No "(opens in a new tab)"; ✕ named "Close" although it discards the post | Surprise context change | P3 | clarify | confirmed issue |
| F-BUY-032 | S-BUY-12 (saved-client.tsx:39-46) | buyer, saved product no longer live | Row names the product | "This product is no longer available." + "Remove" with no product name | Buyer cannot tell which item it was | P3 | repair | confirmed issue |
| F-BUY-033 | Payment method lists: cart (cart-client.tsx:17-22) QR Ph, Card, GCash / Maya, Online banking; deal checkout (rfq-detail-client.tsx:361-364) QR Ph, GCash / Maya, Card, Online banking; PayBalanceButton select has aria-label only (balance-actions.tsx:61-72) | buyer | One method list, same order, visible label | Three copies, two orders; balance/top-up select has no visible label | Inconsistency | P3 | consolidate | confirmed issue |
| F-BUY-034 | components/dashboard-overview.tsx:12-23 | — | No unreachable buyer copy | Buyer CTA "+ New sourcing request" and actions exist but only admin renders the component (app/(admin)/admin/page.tsx:6) | Dead copy with a fourth RFQ name | P3 | remove | confirmed issue |
| F-BUY-035 | RFQ detail draft notice (rfq-detail.tsx:179) | buyer, draft RFQ | Notice names the actual control | "Submit it to start matching with suppliers." — there is no Submit; the path is "Edit draft" then "Post request" | Wording mismatch | P3 | clarify | confirmed issue |
| F-BUY-036 | /buyer/rfqs/new?draft= (rfqs/new/page.tsx:108-114; metadata :6) | buyer, stale or foreign draft link, or RFQ no longer editable | Not-found or a notice "This request can no longer be edited" | Silently shows a blank "Create request" form; tab says "Create request" even when editing | Buyer may post a duplicate | P3 | repair | confirmed issue |
| F-BUY-037 | Business profile "Business / store name" (account-form.tsx:138-139); side card role pill "buyer" + "Your account type … cannot be changed here." (account-form.tsx:61-63,70); "About your business (optional)" counted in completion (account-form.tsx:22) | buyer | Buyer wording; no claim that conflicts with one account buying and selling; optional fields not penalised | "store" is seller wording; text implies a fixed account type although the same account can switch to selling; optional "about" lowers "Profile N% complete" | Minor confusion | P3 | clarify | confirmed issue |
| F-BUY-038 | S-BUY-19 Outcome (claims/[id]/page.tsx:167-186) | buyer, refund remedy | Show net refund after restocking fee; pending supplier transfer shown as pending, not ₱0.00 | "Agreed refund" and "Restocking fee" listed without the net; while `refund_pending` with no manual amount yet, "Paid back directly by the supplier ₱0.00" | Zero vs pending conflated; buyer must do the subtraction | P2 | repair | confirmed issue |
| F-BUY-039 | S-BUY-08 "Matched suppliers" invite pills (rfq-detail.tsx:221-224) | buyer | Invitation status reads as such | Pills "Invited / Accepted / Declined" — "Accepted" means the supplier accepted the invitation, easily read as an accepted quote | Ambiguity | P3 | clarify | confirmed issue |
| F-BUY-040 | S-BUY-03 "Latest quotes" (buyer-dashboard.tsx:56-64,158-172) | buyer | Only actionable RFQs; expired dates marked | Lists closed (selected/cancelled) RFQs with "Compare quotes" and shows the earliest "Valid until" even if past, without an "Expired" marker | Stale prompts | P3 | repair | confirmed issue |
| F-BUY-041 | Internal or unexplained terms on buyer pages: "BUYSON finance can retry it from Payments" (lib/refunds.ts:41,44,74), "RA number" (claims/[id]/page.tsx:198), "Known total"/"indicative offer" (rfq-detail.tsx:391,396), "Quote {ref} rev {n}" (quote-comparison.tsx:147), "BIR invoice" | buyer | Plain words or a short explanation | Internal team/page names and unexplained abbreviations shown to buyers | Comprehension | P3 | clarify | confirmed issue |
| F-BUY-042 | report-problem.tsx:49 vs :189 | buyer | Error matches the field | Field "Photos or videos" (accepts video and PDF); error "Add at least one photo or PDF" | Minor mismatch | P3 | clarify | confirmed issue |
| F-BUY-043 | Workspace naming: shell badge "buyer hub" (workspace-shell.tsx:134-136), dashboard eyebrow "Buyer workspace" (buyer-dashboard.tsx:69), switch "Switch to Selling" | buyer | One name for the buying side | "hub" and "workspace" both used on the same screen | Terminology drift (shared shell; group with the SHR finding) | P3 | consolidate | confirmed issue |

**Counts:** 27 surfaces, 226 controls, 43 findings: P0 2 (F-BUY-001, -004) · P1 2 (F-BUY-002, -003) · P2 17 (F-BUY-005 to -009, -011 to -021, -038) · P3 22 (F-BUY-010, -022 to -037, -039 to -043).

**Workspace separation check (seller tools on buyer pages):** no product editing, stock management, seller revenue, fulfilment/booking controls or seller admin found on any `/buyer/**` page. Seller-side branches in shared components are gated by role (`showRevise` rfq-detail.tsx:331; `SupplierOrderLink` :148; agreement card "Remind buyer to pay the balance" agreement-card.tsx:401 is `buyer`-gated). Crossings found: profile picture → company logo (F-BUY-016), unlabelled public links (F-BUY-007), "store" wording (F-BUY-037).

---

## Could not determine (static review limits)

- Whether a pending-payment cart order whose gateway session expired (no `payUrl`) can be paid again: the order page then shows neither "Pay now" nor an explanation; the agreement card says "Finish or restart it from the order page" (agreement-card.tsx:380-381) but no restart control exists on the order page. Needs a browser check with an expired session.
- When the courier quote fails and the zone fee is used in the cart, whether the buyer is told the price can change at booking: depends on the server's `quote.error` text (cart-client.tsx:212), not read.
- Whether quotes can exist from suppliers whose invitation is not `accepted` (then "Select supplier" is hidden with no reason, rfq-detail.tsx:319).
- Owner memory says RFQs go live without approval (2026-11-24); code still submits structured RFQs to `under_review` (deals.sql:400) and says "BUYSON will check it soon." — consistent with code; whether the board/structured flow should differ needs the master to confirm.
- Claim thread names: any supplier message not from `supplierOwnerId` is labelled "BUYSON support" (claim-thread.tsx:62); whether non-owner supplier staff can post was not checked.

---

## Terminology seen

| Concept | Exact words used | Where (file:line) |
| --- | --- | --- |
| Buying workspace | "buyer hub" (badge), "Buyer workspace" (eyebrow), "Switch to Buying" / "Switch to Selling" | workspace-shell.tsx:135,152; buyer-dashboard.tsx:69 |
| Seller / supplier | "supplier" everywhere on buyer pages; "Supplier total", "Selected supplier", "Matched suppliers", "Approved supplier"; "store" only in "Business / store name" | cart-client.tsx:396; rfq-detail.tsx:135,217; supplier-card.tsx:37; account-form.tsx:138 |
| Buyer | "Buyer" (chat subtitle, offer actor), "you" | chat-panel.tsx:143,738; rfq-detail.tsx:244 |
| Request / RFQ | "RFQ", "My RFQs", "Manage RFQs", "New RFQ", "+ New RFQ", "New Request", "Create request", "Edit request", "Post request", "Your requests", "Sourcing request", "All requests", "Request for quotation" (chat card), "Request a quote" / "Request quote" (chat), "send an RFQ", "Buyer Requests board", "requirement" | nav.ts:12,18; rfqs/page.tsx:10,25-30; buyer-dashboard.tsx:74; rfq-form.tsx:460,685,719; rfq-detail.tsx:36,105; rfq-card.tsx:160; chat-panel.tsx:746; supplier-card.tsx:122; cart-client.tsx:120 |
| Quote | "quote", "quotation", "Supplier quotation", "Latest quotations", "Latest quotes", "supplier offer(s)", "indicative offer", "Revision N", "Quote {ref} rev {n}" | rfq-detail.tsx:305-307,381,384,391; buyer-dashboard.tsx:153; quote-comparison.tsx:147 |
| Counteroffer / offer | "Counteroffer", "Propose a counteroffer", "Send counteroffer", "Negotiation history", "Accepted negotiation", "Set an offer", "Your offer", "Supplier's counteroffer" | rfq-detail-client.tsx:64,78,107; rfq-detail.tsx:237,349; chat-panel.tsx:137-139,758 |
| Order / purchase | "Orders" (nav), "My Orders", "Purchases" (eyebrow), "Order Details", "Order Tracking" (public header), "Pay for order {ref}" | nav.ts:15; orders/page.tsx:10,18; site-header.tsx:260; buyer-stats.ts:57 |
| Claim / problem / return / refund | "Claims", "My Claims", "Claim Details", "Report a problem", "Problems with this order", "Send report", "Problem reported", "Withdraw claim", "Ask BUYSON to review", "Refunds", "Agreed refund", "Restocking fee", "RA number", "Change of mind return" / "Change-of-mind return", "Damaged, wrong or missing", "Print defect" | nav.ts:16; claims/page.tsx:8-14; orders/[id]/page.tsx:24-28,263,285; report-problem.tsx:32-36,135,141,202; buyer-claim-actions.tsx:83,115; claims/[id]/page.tsx:169-198 |
| Payout | "The supplier is paid after delivery." (only mention on buyer side) | rfq-detail.tsx:165 |
| Cart | "Cart", "Your Cart", "Your cart is empty.", "Cart, N lines" | nav.ts:14; cart/page.tsx:6,19; cart-client.tsx:283; workspace-shell.tsx:25 |
| Messages | "Messages", "Chats", "Conversation", "Supplier conversation", "Send message", "Message supplier" | messages/page.tsx:3; chat-panel.tsx:444; rfq-detail.tsx:253; rfq-detail-client.tsx:255,299 |
| Notifications | "Notifications", "Recent updates", "All notifications", "updates" | notifications/page.tsx:5,11; buyer-dashboard.tsx:183-185 |
| Account / profile | "My Account", "Business Profile", "Personal details", "Business profile", "Edit business profile", "Edit personal details", "Save details", "Save business profile", "Profile N% complete" | nav.ts:11,20; account-form.tsx:46-48,73,91,96 |
| Storefront | not used on buyer pages (seller-only "View my storefront") | workspace-shell.tsx:57 |
| Workspace sections | "Overview", "Saved", "Addresses" / "Delivery Addresses" | nav.ts:10,13,17; addresses/page.tsx:5 |
| Order status words | "Awaiting payment" (list), "Pending payment", "Paid", "Confirmed (cash on delivery)", "In production", "Shipped", "Delivered", "Completed", "Cancelled" (StatusPill `sentence`) | orders/page.tsx:55; orders/[id]/page.tsx:42; common.tsx:59 |
| Payment words | "Pay now", "Pay balance ₱", "Pay delivery difference ₱", "Downpayment paid", "Balance due", "Paid online", "(fully paid)", "Due on delivery", "Due now (estimate)", "Continue payment", "Proceed to payment", "Pay downpayment ₱", "Fully paid" | orders/[id]/page.tsx:358-379; balance-actions.tsx:74; cart-client.tsx:330,376,521; agreement-card.tsx:128,410 |
| Shipment status words | "Booked", "Picked Up", "In Transit", "Out For Delivery", "Delivered" (timeline) vs "Picked up", "Failed attempt", "Returned" (pills) | tracking-timeline.tsx:8-14; common.tsx:42 |
| RFQ status / steps | "Draft", "In review", "Quoting", "Negotiating", "Closed" (pipeline); "Submitted", "Matching", "Invited", "Quotations", "Selected" (steps); pills "Under review", "Needs information", "Supplier selected", "Cancelled" | buyer-dashboard.tsx:15-21; rfq-detail.tsx:24-30 |
| Claim status words | "Open", "Awaiting return", "Refund pending", "Replacement pending", "Rejected", "Escalated", "Declined", "Resolved", "Cancelled" | lib/types.ts:299-308 via StatusPill |
| Primary button verbs | New RFQ, Try AI Mode, Compare quotes, Post request, Save for later, Proceed to payment, Pay now, Pay balance, Upload artwork, Approve proof, Request changes, Confirm delivery, Send report, Submit review, Cancel order, Select supplier, Send counteroffer, Add address / Save address, Save details, Save business profile, Send message, Withdraw, Send to BUYSON | throughout (see control tables) |
| Peso format | `php()` → "₱1,234.50"; "₱N / pcs"; "₱N/unit"; budget input "(PHP)" with placeholder "0.00" | lib/format.ts:5-13; cart-client.tsx:124; rfq-detail.tsx:349; rfq-form.tsx:655-656 |
| Date / time format | `date()` "YYYY-MM-DD"; `dateTime()` "YYYY-MM-DD HH:mm" (24 h, Manila); cart "h:mm AM/PM" (en-PH short); chat relative `ago()` | lib/format.ts:47-50; cart-client.tsx:311,371; chat-panel.tsx:500 |
