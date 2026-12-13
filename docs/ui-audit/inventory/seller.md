# Inventory: seller workspace (`SEL`, the `/supplier` routes)

Stage A static inventory. Baseline commit `2ad71ef`. Static review only (source read, no browser, no database). Every fact cites file:line; "unclear" means the source does not say.

Scope: `app/(supplier)/supplier/**` (18 `page.tsx`, `layout.tsx`, `loading.tsx`, every colocated component/action), `components/supplier-dashboard.tsx`, `components/logo-sync.tsx`, and the seller-side wiring of shared components (`WorkspaceShell`, `RfqDetail`, `BoardRequestCard`/`RespondButton`, `AccountForm`, `WorkspaceMessages`, `NotificationsList`, `ClaimThread`, `AvatarUpload`). Shared component internals are audited by the `SHR` agent.

House references used below:

- Peso formatter: `php()` in lib/format.ts:5 (display); `toCentavos()` lib/format.ts:16 and `centavosToInput()` lib/format.ts:25 (form input). Dates: `date()` (YYYY-MM-DD, Asia/Manila) lib/format.ts:47, `dateTime()` (YYYY-MM-DD HH:mm, Manila) lib/format.ts:49.
- Status pill: `StatusPill` components/common.tsx:50 renders `sentence(status)` (lib/format.ts:65), so labels are the raw enum in sentence case.
- Casing rule (docs/style-guide.md:7-18): Title Case for navigation, tabs, page titles, section headings, primary buttons/CTAs; sentence case for labels, body, notices, toasts, table cells, pills. CSS `capitalize` is forbidden.
- Page `<title>` template: `"%s · BUYSON"` (app/layout.tsx:18).

## Supplier lifecycle

Enums (lib/supabase/database.types.ts:4211-4217): `supplier_status` = `pending | under_review | verified | rejected | suspended | restricted`. Separately `account_status` = `active | suspended` (database.types.ts:4116) on the person's profile.

Gates:

- Whole workspace: `RoleGuard role="supplier"` (app/(supplier)/supplier/layout.tsx:8) -> `requireRole` (lib/auth.ts:137-147). Signed out -> `/login?next=…`; account `suspended` -> `/login?suspended=1` (lib/auth.ts:143); admins -> their own home (lib/auth.ts:144). Any non-admin account (buyer sign-up included) enters the seller workspace, with or without a supplier record (lib/auth.ts:132-136).
- UI "can list" = `supplier.status === "verified"` (lib/data/catalog.ts:375).
- Database: `private.require_verified_supplier()` (supabase/migrations/20261111134936_catalog.sql:229-240, message "Only approved suppliers can manage listings") guards `create_product`, `update_product`, `submit_product`, `set_product_variants`, `set_stock`, `update_storefront_profile`, `respond_rfq_invite`, `submit_quote`. `respond_to_board_request` has its own check with message "Only verified suppliers can quote. Apply to sell on TULAY first." (supabase/migrations/20261118034455_request_board.sql:72-75). `archive_product` only checks ownership (supabase/migrations/20261211010000_seller_listing_and_storefront_management.sql:10-17). Fulfilment, claims and payouts are not gated on supplier status (no `require_verified_supplier` call), so a suspended seller still fulfils existing orders.

What each state sees and can do, page by page:

| Page | No supplier record | pending (docs missing) | pending (all 4 docs in) / under_review | verified | rejected | suspended / restricted |
| --- | --- | --- | --- | --- | --- | --- |
| Shell | no storefront link | no storefront link | no storefront link | "View my storefront" (workspace-shell.tsx:51-60) | none | none |
| Overview `/supplier` | title "Set up your business", "Apply to sell on BUYSON" card + "Start application" (supplier-dashboard.tsx:96-107); zero counters | "Approval status: Pending", documents checklist with "Upload" links, "You can quote only after approval." (:109-141) | same; "Upload" links lead to a page with no upload form (see F-SEL-011) | pill "Verified" | pill "Rejected" + "Reason: …" (:52, :117) | pill + "Reason: …" |
| Products | "Apply as a supplier first. Go to your company profile" (product-form.tsx:56-60) | warn "must be approved before you can submit public product listings" (:65); listing rows (if any) with Edit/Submit/images/options/stock disabled, Delete enabled | same | full editor | same as pending | same as pending (copy says "approved", they were approved once: F-SEL-008) |
| Company Profile | application form, "Submit for review" | editable form "Save and resubmit" + document upload | locked: "Application Submitted" card (profile/page.tsx:60-75) or "Your application is being reviewed." (:76); read-only details card | storefront form, Shipping Fees, Courier pickup, links (:77-126) | notice "Your application was not approved: {reason}. Update it and resubmit." + editable form (:46-50) | warn "Your supplier account is {status}: {reason}. Contact BUYSON support." (:87-91) + read-only card; logo upload still shown |
| Auto Matching | "Apply as a supplier first" link (auto-matching/page.tsx:38-42) | fieldset disabled + "must be approved first" (discovery-form.tsx:28-33) | same | enabled | same as pending | same as pending |
| RFQ Invitations | empty state + "Apply as a supplier first" | Accept/Decline disabled + warn "once your supplier account is verified" (invites/page.tsx:33-37, :59-64) | same | enabled | same | same |
| Buyer Requests | board; each card "Sell on BUYSON to quote" -> `/sell` (respond-button.tsx:30-35) | "Send a quote" enabled; DB refuses with the TULAY message | same | works | same | same |
| Quotations | empty + apply link | history (if any) | same | same | same | same |
| Quote form `/supplier/rfqs/[id]/quote` | 404 (no invite) | form shown; submit refused "Only approved suppliers can manage listings" | same | works | same | same |
| Orders / order detail | empty; Bulk booking panel still shown | n/a (no orders) | n/a | full | n/a | full fulfilment still allowed |
| Claims | restocking-fee form shown; empty list | same | same | full | same | full |
| Payouts | "Currently owed to you ₱0.00" | same | same | full | same | full |

## Request areas: distinct tasks or duplicates?

| Area | Route / nav label / page title | What it actually is | Data |
| --- | --- | --- | --- |
| Auto Matching | `/supplier/auto-matching`, nav "Auto Matching", title "Receive Matching Requests Automatically", metadata "Automatic Matching" | A settings form (opt-in toggle, coverage, keywords, max quantity). Not a list of requests. | `suppliers.auto_invites, delivery_areas, keywords, max_quantity` (auto-matching/page.tsx:13-19); `saveDiscovery` |
| RFQ Invitations | `/supplier/invites`, nav "RFQ Invitations", title/metadata "Assigned RFQs" | The seller's own RFQ pipeline: RFQs BUYSON invited them to, auto-invites, and board requests they joined via "Send a quote" (board join creates an invite: request_board.sql:86) | `loadDealPage("supplier_invites")` |
| Buyer Requests | `/supplier/requests`, nav "Buyer Requests" | The public request board (`/requests`) inside the workspace; discovery of open requests the seller was not invited to | `list_board_requests` |
| Quotations | `/supplier/quotes`, nav "Quotations", title "Quotation History" | Every quote revision the seller submitted (audit trail) | `loadDealPage("supplier_quotes")` |

Verdict: four distinct tasks, not duplicates, but the labels and flow make them look overlapping: (1) Auto Matching is a preference page sitting among work lists; (2) a board request joined with "Send a quote" silently becomes an "invitation" that then needs "Accept" before the quote link shows, although submitting a quote auto-accepts (deals.sql:617-619); (3) the RFQ detail page, where "Send a quote" lands, has no quote action (F-SEL-001). See F-SEL-002, F-SEL-003.

---

## Surfaces

### S-SEL-01 Workspace shell (layout) — seller variant
- **Source:** app/(supplier)/supplier/layout.tsx:1-13; components/role-guard.tsx:11-24; components/workspace-shell.tsx:113-206 (role "supplier"); components/workspace-nav.tsx; components/nav.ts:22-35; components/logo-sync.tsx
- **Audience / shell:** every seller page; WorkspaceShell(supplier). `metadata.robots.index=false` (layout.tsx:4).
- **Purpose:** frame, nav, workspace switch, messages, notifications, account, log out.
- **Reached from:** site header "Supplier Hub" (components/site-header.tsx:279), buyer shell "Switch to Selling" (workspace-shell.tsx:142), `lastHomeFor` after sign-in (lib/auth.ts:109-113).
- **Data / permission:** `requireRole("supplier")` (role-guard.tsx:22); storefront link reads `getSessionUser().supplier.status` (workspace-shell.tsx:52-53).
- **States present:** loading (WorkspaceFallback role-guard.tsx:26-39, sr-only "Loading your workspace…") present; error boundary: none in the segment (falls to app/error.tsx, which drops the shell) — F-SEL-016; not-found: root app/not-found.tsx with public header — F-SEL-016.
- **Static review:** inspected
- **Buyer-tool leak check:** cart hidden for supplier (workspace-shell.tsx:156); "Back to Marketplace" replaced by storefront link (:123-133). No buy action in the shell. Pass.
- **LogoSync:** on each full page load calls `syncLogoFromAvatar()` (logo-sync.tsx:14-16); on failure shows toast "Your profile picture could not be used as your company logo: {error}" (lib/actions/supplier.ts:57) on whatever page is open.

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-SEL-01-01 | Logo + "BUYSON" (text sr-only below lg) | "BUYSON" | link | /supplier | always | workspace-shell.tsx:119-122; stays in hub |
| C-SEL-01-02 | "View my storefront" (sr-only below md) | same | link | /suppliers/{id} (public page, same tab) | supplier.status = verified | :51-60; F-SEL-030 |
| C-SEL-01-03 | "supplier hub" rendered with CSS `capitalize` -> "Supplier Hub" | — | text pill | — | ≥ sm | :134-136; F-SEL-021, F-SEL-027 |
| C-SEL-01-04 | "Switch to Buying" (icon-only below sm, text sr-only) | "Switch to Buying" | link | /buyer | always | :141-153; the allowed crossing |
| C-SEL-01-05 | message icon | "Messages" / "Messages, N unread" (messages-menu.tsx:167) | dialog-trigger (menu) | MessagesMenu, "see all" -> /supplier/messages | always | :168 |
| C-SEL-01-06 | bell icon | "Notifications, N unread" (fallback "Notifications") | link | /supplier/notifications | always | :36-45, :174-182 |
| C-SEL-01-07 | avatar + business name (name hidden below lg) | "My account: {business name}" | link | /supplier/account | always | :62-82; name = supplier businessName, else profile businessName, else full name |
| C-SEL-01-08 | "Log Out" (icon-only below sm) | "Log Out" | submit | signOut | always | :186-191 |
| C-SEL-01-09 | Overview | — | link (nav) | /supplier | always | nav.ts:23; mobile scroller `aria-label="Workspace mobile"`, sidebar `aria-label="Workspace"` (workspace-nav.tsx:38, :56) |
| C-SEL-01-10 | Products | — | link (nav) | /supplier/products | always | nav.ts:24; page title "My Product Listings" (F-SEL-028) |
| C-SEL-01-11 | Company Profile | — | link (nav) | /supplier/profile | always | nav.ts:25 |
| C-SEL-01-12 | Auto Matching | — | link (nav) | /supplier/auto-matching | always | nav.ts:26 |
| C-SEL-01-13 | RFQ Invitations | — | link (nav) | /supplier/invites | always | nav.ts:27; page title "Assigned RFQs" |
| C-SEL-01-14 | Buyer Requests | — | link (nav) | /supplier/requests | always | nav.ts:28 |
| C-SEL-01-15 | Quotations | — | link (nav) | /supplier/quotes | always | nav.ts:29; title "Quotation History" |
| C-SEL-01-16 | Orders | — | link (nav) | /supplier/orders | always | nav.ts:30 |
| C-SEL-01-17 | Claims | — | link (nav) | /supplier/claims | always | nav.ts:31 |
| C-SEL-01-18 | Reviews | — | link (nav) | /supplier/reviews | always | nav.ts:32 |
| C-SEL-01-19 | Payouts | — | link (nav) | /supplier/payouts | always | nav.ts:33 |
| C-SEL-01-20 | My Account | — | link (nav) | /supplier/account | always | nav.ts:34 |

Nav has no Messages or Notifications entries (reachable only through the top-bar icons).

### S-SEL-02 Segment loading state
- **Source:** app/(supplier)/supplier/loading.tsx:1-14
- **Audience / shell:** any seller route while its page loads, inside the shell's `<main>`.
- **Purpose:** skeleton.
- **Reached from:** navigation.
- **States present:** `role="status" aria-busy="true"`, visible text "Loading…".
- **Static review:** inspected. Uses `mx-auto max-w-6xl px-4 py-8` inside the shell's `<main>` that already has `max-w-5xl px-4 py-6` (workspace-shell.tsx:200): double padding, and a 4-tile product-grid skeleton that matches no seller page (F-SEL-040). The RoleGuard fallback (role-guard.tsx:26-39) is a different skeleton with sr-only text.

No controls.

### S-SEL-03 `/supplier` — Overview (seller dashboard)
- **Source:** app/(supplier)/supplier/page.tsx:1-7; components/supplier-dashboard.tsx:30-323
- **Audience / shell:** seller, WorkspaceShell(supplier). `<title>` "Overview · BUYSON".
- **Purpose:** application status, work queue, recent updates, invitations, quotes awaiting buyers, listing counts, profile completeness.
- **Reached from:** nav "Overview" (nav.ts:23), shell logo, "Switch to Selling" (workspace-shell.tsx:142), site header "Supplier Hub" (site-header.tsx:279).
- **Data / permission:** `loadDashboardDeals`, `listMyProducts`, `listOpenOrders("supplier")`, `listClaims("supplier")`, `listPayouts`, `listMyNotifications("supplier",5)`, `getMyApplication`, setting `invite_reply_hours` (supplier-dashboard.tsx:33-46). RLS on each read.
- **States present:** no supplier record (card "Apply to sell on BUYSON", :96-107) present; per-status approval card present; empty states "No updates yet." (:190), "No new invitations." (:231), "No quotes waiting on a buyer." (:256) present; error: none in segment (root); loading: S-SEL-02.
- **Static review:** inspected
- **Buyer-tool leak check:** none. Pass.

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-SEL-03-01 | Manage profile | — | link | /supplier/profile | always | :89-91; eyebrow "Seller workspace" (:86); vague verb F-SEL-033 |
| C-SEL-03-02 | Start application | — | link | /supplier/profile | no supplier record | :103-105 |
| C-SEL-03-03 | Upload (per missing document) | "Upload" (repeated, no document named) | link | /supplier/profile | document missing | :128-130; F-SEL-011, F-SEL-033 |
| C-SEL-03-04 | "{n} Orders to act on" | — | link | /supplier/orders?view=action | always | :68, :152-157 |
| C-SEL-03-05 | "{n} Proofs to send" | — | link | /supplier/orders?view=action | always | :69; subset of 03-04, same destination F-SEL-034 |
| C-SEL-03-06 | "{n} Open claims" | — | link | /supplier/claims | always | :70 |
| C-SEL-03-07 | "{n} Out of stock" | — | link | /supplier/products (unfiltered) | always | :71; F-SEL-034 |
| C-SEL-03-08 | "Scheduled payouts: ₱x.xx" | — | link | /supplier/payouts | always | :159-161; sums `status="scheduled"` payouts; differs from payouts page figure F-SEL-014 |
| C-SEL-03-09 | notification title (up to 5) | — | link | n.link (site path only) | link is a site path | :176-182 |
| C-SEL-03-10 | All notifications | — | link | /supplier/notifications | always | :192-194 |
| C-SEL-03-11 | Review & quote (per new invitation) | — | link | /supplier/rfqs/{id}/quote | invite status "invited" | :211-216; skips the Accept step required on S-SEL-08 (F-SEL-003) |
| C-SEL-03-12 | View request (per awaiting quote) | — | link | /supplier/rfqs/{id} | RFQ quoting, quote not expired | :249-251 |
| C-SEL-03-13 | Revise quote (per expired quote) | — | link | /supplier/rfqs/{id}/quote | quote expired, RFQ quoting | :265-267 |
| C-SEL-03-14 | "{n} Approved" | — | link | /supplier/products | always | :281-285 |
| C-SEL-03-15 | "{n} Pending review" | — | link | /supplier/products | always | :281-285; product pill says "Pending" F-SEL-035 |
| C-SEL-03-16 | "{n} Rejected" | — | link | /supplier/products | always | :281-285 |
| C-SEL-03-17 | progress "x of y complete" | label via `htmlFor="profile-progress"` | progress | — | always | :296-299; checklist items have sr-only "(done)/(not done)" (:312) |

Other copy: "Waiting {n} business day(s)" (:219), "Reply within {replyHours} business hours to keep receiving leads" (:221-226, only when the admin setting exists), "You can quote only after approval." (:141), "Revision {n} · ₱…/unit · valid until {date}" (:246-247).

### S-SEL-04 `/supplier/products` — My Product Listings
- **Source:** app/(supplier)/supplier/products/page.tsx:1-21; products/product-form.tsx; products/product-images.tsx; products/product-options.tsx
- **Audience / shell:** seller. `<title>` "My Products · BUYSON"; h1 "My Product Listings"; eyebrow "Supplier storefront"; description "Every listing is reviewed by BUYSON before it goes public." (page.tsx:5, :13-17).
- **Purpose:** create, edit, submit, delete (archive) listings; images; options; stock.
- **Reached from:** nav "Products" (nav.ts:24), dashboard queue "Out of stock" and listing counts (supplier-dashboard.tsx:71, :282), notifications linking `/supplier/products` (1 DB notify link).
- **Data / permission:** `listMyProducts()` (lib/data/catalog.ts:359-378) excludes `archived`; actions `createProduct/updateProduct/submitProduct/deleteProduct` (lib/actions/catalog.ts:34-71) call RPCs; `setVariants/setStock` (lib/actions/orders.ts). Idempotency key per render (page.tsx:10).
- **States present:** no supplier (notice) present; not verified (warn notice) present; empty "No product listings yet." (product-form.tsx:105) present; first-time (form opens automatically when 0 products, :67) present; filtered-empty n/a (no filters); error: none in segment.
- **Static review:** inspected
- **Lifecycle of a listing:** create -> `draft` (toast "Draft saved. Add images, then submit for review.", :202) -> "Submit for review" -> `pending` -> admin -> `approved` / `rejected` (reason shown "Reason from BUYSON: …", :133). Approved listings stay live while edited; notice "This listing is live. Saved changes show to buyers at once." (:209). "Delete listing" calls `archive_product`: status `archived`, history row "Deleted by seller", audit row; archived rows are hidden from this list and can never change status again (trigger `products_guard_archived`, seller_listing_and_storefront_management.sql:32-43). Order history is preserved (dialog copy :158; orders keep their own item snapshot). No view or restore of archived listings (F-SEL-029).
- **Stock:** per listing, or per option when options exist (product-options.tsx:165-185). Blank = not tracked ("Not tracked" placeholder, :222). Save sends the last-shown stock so a concurrent sale makes the save fail (:211-212). Shown for service listings too (F-SEL-036).
- **Buyer-tool leak check:** none. Pass.

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-SEL-04-01 | Go to your company profile | — | link | /supplier/profile | no supplier record | product-form.tsx:58-60 |
| C-SEL-04-02 | Close form | — | button | closes editor | form open and ≥1 product | :72-74; no `type`, outside the form, harmless |
| C-SEL-04-03 | Add a product (+ icon) | — | button | opens editor | verified, ≥1 product, no form open | :85 |
| C-SEL-04-04 | Product title | — | field (text) | form | editor open | :213-221 |
| C-SEL-04-05 | Category ("Select category") | — | select | form | editor open | :223-232 |
| C-SEL-04-06 | Listing type (Product / Service) | — | select | form | editor open | :234-239 |
| C-SEL-04-07 | Description and custom options | — | field (textarea) | form | editor open | :241-249 |
| C-SEL-04-08 | Minimum order quantity | — | field (number) | form | editor open | :251-253 |
| C-SEL-04-09 | Unit (pcs/boxes/packs/sets/kg) | — | select | form | editor open | :255-263; raw lowercase enum values |
| C-SEL-04-10 | Indicative price per unit (PHP, optional) | hint "Leave blank for quote-only" | field (`inputMode=decimal`) | form | editor open | :265-272 |
| C-SEL-04-11 | Typical lead days (optional) | — | field (number) | form | editor open | :274-276 |
| C-SEL-04-12 | Return class (Standard (returnable) / Custom / made to order / Final sale) | — | select | form | editor open | :278-286 |
| C-SEL-04-13 | Tier n minimum quantity | aria-label "Tier {n} minimum quantity" | field (number) | form | per tier row | :295-302 |
| C-SEL-04-14 | Tier n unit price | aria-label "Tier {n} unit price (PHP)" | field (decimal) | form | per tier row | :304-311 |
| C-SEL-04-15 | trash icon | "Remove tier {n}" | button (`type=button`) | removes row locally | per tier row | :312-320 |
| C-SEL-04-16 | Add tier | — | button (`type=button`) | adds row | < MAX_PRICE_TIERS | :324-335; disabled at max, no message |
| C-SEL-04-17 | Save draft / Save changes | — | submit | createProduct / updateProduct | editor open | :345-347; disabled while pending |
| C-SEL-04-18 | Edit (per listing) | — | button | opens editor, scrolls to top | disabled unless verified | :135-137 |
| C-SEL-04-19 | Submit for review (per listing) | — | button | submitProduct | status draft or rejected; disabled unless verified | :138, :175-186 |
| C-SEL-04-20 | Delete listing (trash icon) | — | dialog-trigger | opens S-SEL-05 | always (any supplier status) | :139, :152-154; F-SEL-029 |
| C-SEL-04-21 | product thumbnail | alt="" | image | — | per image | product-images.tsx:75 |
| C-SEL-04-22 | Remove (per image) | "Remove" (image not named) | button (`type=button`) | removeProductMedia, immediate, no confirm | disabled unless verified | product-images.tsx:77-85; F-SEL-037 |
| C-SEL-04-23 | Add image | label via useId | upload (file, jpg/png/webp) | — | always | product-images.tsx:93-100 |
| C-SEL-04-24 | Upload image | — | submit | storage upload + addProductMedia | disabled unless verified | product-images.tsx:102-104; no visible state while uploading other than disabled |
| C-SEL-04-25 | Option n name (placeholder "Size or colour") | aria-label "Option {n} name" | field | local | per option row | product-options.tsx:99-105 |
| C-SEL-04-26 | Option n price change | aria-label "Option {n} price change (PHP)" | field (decimal) | local | per option row | :106-114 |
| C-SEL-04-27 | trash icon | "Remove option {n}" | button (`type=button`) | removes row locally | always (even if not verified) | :115-123 |
| C-SEL-04-28 | Add option | — | button | adds row | < 50 options, verified | :132-143 |
| C-SEL-04-29 | Save options | — | button | setVariants | verified | :144-146 |
| C-SEL-04-30 | Stock for {label} (placeholder "Not tracked") | aria-label "Stock for {label}" ("This listing" or option name) | field (`inputMode=numeric`) | local | per listing / per option | :219-226 |
| C-SEL-04-31 | Save stock | — | button | setStock (optimistic-concurrency) | verified | :227-229 |

### S-SEL-05 Delete listing dialog
- **Source:** app/(supplier)/supplier/products/product-form.tsx:147-173
- **Audience / shell:** seller, modal over S-SEL-04.
- **Purpose:** confirm archive.
- **States present:** pending ("Deleting…", dialog cannot be dismissed while pending, :150) present; error via toast (useServerAction).
- **Static review:** inspected. Title "Delete this listing?"; description "“{title}” will be removed from your storefront and listings. Existing orders and messages will keep their listing details." Success toast "Listing deleted".

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-SEL-05-01 | Cancel | — | button | closes | not pending | :161 |
| C-SEL-05-02 | Delete listing / Deleting… | — | button | deleteProduct -> `archive_product` | always | :162-168 |

### S-SEL-06 `/supplier/profile` — Company Profile
- **Source:** app/(supplier)/supplier/profile/page.tsx:1-188; profile/profile-form.tsx; profile/document-upload.tsx; profile/ninjavan-card.tsx; profile/shipping-rates-form.tsx; components/avatar-upload.tsx (kind "logo"); components/location-picker.tsx
- **Audience / shell:** seller. `<title>` "Company Profile · BUYSON". Eyebrow "Supplier storefront" (verified) or "Supplier onboarding" (:32); description verified "Manage the business details buyers see on your storefront." else "Profiles are reviewed before suppliers can receive buyer RFQs." (:34); status pill in header.
- **Purpose:** apply to sell; edit storefront details; logo; documents; shipping fees; Lalamove pickup settings.
- **Reached from:** nav "Company Profile" (nav.ts:25); dashboard "Manage profile", "Start application", "Upload" (supplier-dashboard.tsx:89, :103, :128); products/auto-matching/invites/quotes "Apply as a supplier first" links (product-form.tsx:58, auto-matching/page.tsx:39, invites/page.tsx:79, quotes/page.tsx:66); account page "Edit storefront profile" (account-form.tsx:84-88); 1 DB notification link.
- **Data / permission:** `getMyApplication` (lib/data/supplier.ts:36-74); signed document URLs 1 h (:82-87); for verified only: `getMyShippingRates`, `getMyNinjaVan`, `getCourierVehicles` (page.tsx:21-24). Actions: `submitApplication`, `saveStorefrontProfile`, `addDocument`, `saveShippingRates`, `savePickupSettings`, `setSupplierLogo`.
- **Conditional variants:**
  - No record: info notice "Tell us about your company. BUYSON reviews every application before you can receive buyer RFQs." + application form, button "Submit for review" (:39-43; profile-form.tsx:81-83).
  - pending, documents missing (`canEdit`): notice "Submitted {date}. Upload all four required documents below to send it for review." (:51-55) + form, button "Save and resubmit" + document upload.
  - pending, all 4 documents in (`awaitingReview`, UI-derived, :26-27): card "Application Submitted" "Thanks! We received your company profile and all required documents on {date}." / "BUYSON is reviewing your application. You can't edit it or upload more files until it is approved. We'll notify you once there is a decision." (:60-75); read-only details card.
  - under_review: notice "Your application is being reviewed." (:76) + read-only card. Same real state as the previous variant, different copy (F-SEL-010).
  - rejected: warn "Your application was not approved: {reason}. Update it and resubmit." (:46-50) + form "Save and resubmit" + upload.
  - verified: storefront form "Save storefront profile" (legal name read-only, :32-34 of form), nav "More shop settings" links, "Shipping Fees" card, "Courier pickup" card (`id="ninjavan"`, :117-126), logo, documents (no upload).
  - suspended / restricted: warn "Your supplier account is {suspended|restricted}: {reason}. Contact BUYSON support." (:87-91) + read-only card + logo + documents (no upload).
  - Always (bottom): warn "Approval is an onboarding review only, not a quality guarantee. Upload your DTI/SEC registration, BIR certificate, business permit and a valid ID so we can verify you. Uploaded files are private to you and BUYSON verifiers and can't be deleted." (:180-184), shown even to verified sellers.
- **States present:** documents empty "No documents uploaded yet." (:152); vehicles unavailable "Vehicle choices load from Lalamove once it is connected." (ninjavan-card.tsx:76-78); error: none in segment.
- **Static review:** inspected
- **Buyer-tool leak check:** none. "View storefront" opens the public page in the same tab.

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-SEL-06-01 | Trading name | — | field | form (`id=businessName`) | form shown | profile-form.tsx:28-30 |
| C-SEL-06-02 | Legal name (hint when verified: "Contact BUYSON support to update your verified legal name.") | — | field; read-only and unnamed when verified | form | form shown | :32-34 |
| C-SEL-06-03 | Main category ("Choose") | — | select | form | form shown | :36-45 |
| C-SEL-06-04 | City | — | field (`id=city`) | form | form shown | :47-49; duplicate id with C-SEL-06-19 (F-SEL-019) |
| C-SEL-06-05 | Province | — | field (`id=province`) | form | form shown | :51-53; duplicate id with C-SEL-06-20 |
| C-SEL-06-06 | Minimum order quantity | — | field (number) | form | form shown | :55-57 |
| C-SEL-06-07 | Typical production lead days | — | field (number) | form | form shown | :59-61 |
| C-SEL-06-08 | Business type | — | select | form | verified | :65-69 |
| C-SEL-06-09 | Years operating (optional) | — | field (number 0-200) | form | verified | :70-72 |
| C-SEL-06-10 | Capabilities and product details | — | field (textarea) | form | form shown | :76-78 |
| C-SEL-06-11 | Submit for review / Save and resubmit / Save storefront profile | — | submit | submitApplication / saveStorefrontProfile | form shown | :81-83; toasts "Application submitted" / "Application updated" / "Storefront profile saved" (:23); F-SEL-009 |
| C-SEL-06-12 | Edit account details | — | link | /supplier/account | verified | page.tsx:81 |
| C-SEL-06-13 | Edit buyer matching preferences | — | link | /supplier/auto-matching | verified | :82 |
| C-SEL-06-14 | View storefront | — | link | /suppliers/{id} | verified | :83 |
| C-SEL-06-15 | Metro Manila / Luzon / Visayas / Mindanao (placeholder "Platform fee") | — | field ×4 (`inputMode=decimal`) | saveShippingRates | verified | shipping-rates-form.tsx:30-62; copy "Courier fee charged to the buyer per order, by delivery province. Leave blank to use the platform fee of ₱x." (:25-27) F-SEL-024 |
| C-SEL-06-16 | Save Shipping Fees | — | submit | saveShippingRates | verified | :66-68 |
| C-SEL-06-17 | Sender name | — | field | savePickupSettings | verified | ninjavan-card.tsx:23-25 |
| C-SEL-06-18 | Phone (placeholder 09XXXXXXXXX) | — | field (`inputMode=tel`, type text) | savePickupSettings | verified | :26-28 |
| C-SEL-06-19 | Street address; Building, unit (optional); Barangay (optional); City; Province; Postal code (optional) | — | fields | savePickupSettings | verified | :29-46; `id=city`, `id=province` collide with C-SEL-06-04/05 |
| C-SEL-06-20 | Usual parcel weight (kg) | — | field (decimal) | savePickupSettings | verified | :47-53; default "1" |
| C-SEL-06-21 | Map pin, Latitude, Longitude | map: "Map. Click or drag the pin to set the exact location. The latitude and longitude fields below do the same." | field ×2 + map | savePickupSettings | verified | location-picker.tsx:150-205 |
| C-SEL-06-22 | Delivery vehicle ("Choose a vehicle") | — | select | savePickupSettings | verified and vehicles loaded | ninjavan-card.tsx:62-72 |
| C-SEL-06-23 | Save pickup settings | — | submit | savePickupSettings | verified | :82-84 |
| C-SEL-06-24 | camera icon on logo | "Change company logo" / "Uploading company logo" | upload | setSupplierLogo | any supplier record | page.tsx:136; avatar-upload.tsx:89-96 |
| C-SEL-06-25 | document file name (per document) | — | external-link (new tab, signed 1 h) | storage | per document | page.tsx:162-164 |
| C-SEL-06-26 | Document type (DTI or SEC registration / BIR certificate (Form 2303) / Mayor's or business permit / Owner's valid ID / Other supporting document) | — | select | form | canEdit | document-upload.tsx:61-69; defaults to first option F-SEL-038 |
| C-SEL-06-27 | File | — | upload (pdf/jpg/png) | form | canEdit | :70-78 |
| C-SEL-06-28 | Upload | — | submit | storage + addDocument | canEdit | :79-81; uploading the 4th required document locks the application (F-SEL-009) |

### S-SEL-07 `/supplier/auto-matching` — Receive Matching Requests Automatically
- **Source:** app/(supplier)/supplier/auto-matching/page.tsx:1-46; auto-matching/discovery-form.tsx
- **Audience / shell:** seller. `<title>` "Automatic Matching · BUYSON"; h1 "Receive Matching Requests Automatically"; eyebrow "Supplier automation"; description "Control whether BUYSON may send you RFQs without an administrator manually assigning each one."
- **Purpose:** matching preferences (a settings page, not a request list).
- **Reached from:** nav "Auto Matching" (nav.ts:26); profile "Edit buyer matching preferences" (profile/page.tsx:82).
- **Data / permission:** direct `suppliers` select (page.tsx:13-19), `saveDiscovery` (lib/actions/deals.ts:261).
- **States present:** no record (link) present; not verified (fieldset disabled + notice) present; error: thrown (page.tsx:20) to root boundary.
- **Static review:** inspected

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-SEL-07-01 | Apply as a supplier first | — | link | /supplier/profile | no record | page.tsx:38-42 |
| C-SEL-07-02 | Enable automatic RFQ invitations | — | checkbox | form | disabled unless verified | discovery-form.tsx:34-42 |
| C-SEL-07-03 | Delivery coverage (comma-separated) | — | field | form | same | :49-62 |
| C-SEL-07-04 | Products/capabilities (optional search terms) | — | field | form | same | :64-77 |
| C-SEL-07-05 | Maximum order quantity (optional) | — | field (number) | form | same | :79-88 |
| C-SEL-07-06 | Save automatic matching preferences | — | submit | saveDiscovery | same | :97-99; toast "Matching preferences saved" |

Copy: "When BUYSON approves a request, it automatically invites only suppliers who turned this on and whose category matches." (:43-46); "We only invite your business for approved product listings in matching categories, appropriate MOQs, and declared delivery locations. You can decline any RFQ." (:91-94). "MOQ" and "RFQ" unexplained (F-SEL-032).

### S-SEL-08 `/supplier/invites` — Assigned RFQs (nav "RFQ Invitations")
- **Source:** app/(supplier)/supplier/invites/page.tsx:1-88; invites/invite-actions.tsx; Pager from app/(admin)/admin/orders/list-controls.tsx:49-88
- **Audience / shell:** seller. `<title>` "Assigned RFQs · BUYSON"; eyebrow "Supplier opportunities"; description "Your opted-in matching invitations appear here, including automatic requests."; header pill = supplier status.
- **Purpose:** the seller's RFQ pipeline; accept/decline; go to quote.
- **Reached from:** nav "RFQ Invitations" (nav.ts:27); RFQ detail back link "← RFQ invitations" (components/rfq-detail.tsx:37); board "Open in your invitations" goes to RFQ detail, not here (respond-button.tsx:39).
- **Data / permission:** `loadDealPage("supplier_invites")`, `getMyApplication` (:15). Respond: `respondInvite` -> `respond_rfq_invite` (verified only).
- **States present:** empty "No assigned sourcing requests yet." + "Complete your capabilities and wait for matching." or apply link (:75-83) present; not-verified notice (only when rows exist) present; closed RFQ: no indicator (F-SEL-012); pagination present (:85).
- **Static review:** inspected

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-SEL-08-01 | View requirement | — | link | /supplier/rfqs/{id} | per row | :56-58 |
| C-SEL-08-02 | Accept | — | button | respondInvite(true) | invite "invited", RFQ not closed; disabled unless verified | invite-actions.tsx:24-26 |
| C-SEL-08-03 | Decline | — | button | respondInvite(false), no confirm | same | :27-34 |
| C-SEL-08-04 | Submit / revise quote | — | link | /supplier/rfqs/{id}/quote | invite "accepted" | :65-69; F-SEL-003 |
| C-SEL-08-05 | Apply as a supplier first | — | link | /supplier/profile | empty, no record | :79-81 |
| C-SEL-08-06 | Previous / Next | — | link | ?page=n | >1 page | Pager list-controls.tsx:75-84; result count "N results · page x of y" |

Row copy: "{ref}", product (h2), pill invite status ("Invited" / "Accepted" / "Declined"), "{qty} {unit} • {city}, {province} • Target {date}" (:52).

### S-SEL-09 `/supplier/requests` — Buyer Requests (board)
- **Source:** app/(supplier)/supplier/requests/page.tsx:1-42; components/board-request-card.tsx:11-62; components/respond-button.tsx; components/rfq-attachments.tsx
- **Audience / shell:** seller. `<title>` "Buyer Requests · BUYSON"; eyebrow "Supplier opportunities"; description "Open requests from businesses across the Philippines. Send a quote on the ones you can supply; buyer names and budgets stay private."
- **Purpose:** discover open requests not yet assigned and ask to quote.
- **Reached from:** nav "Buyer Requests" (nav.ts:28); pager self-links.
- **Data / permission:** `list_board_requests` RPC (lib/data/board.ts:31-56), `hasSupplierAccount` (:63-65); action `respondToBoardRequest` (lib/actions/board.ts:11-20).
- **States present:** empty "No open requests right now." (:28) present; error thrown to root; no filters or search (the board can only be paged).
- **Static review:** inspected
- **Buyer-tool leak check:** no buying links. But a signed-in account without a supplier record sees "Sell on BUYSON to quote" -> `/sell`, the public marketing page, leaving the workspace (F-SEL-007).

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-SEL-09-01 | attachment links (compact) | per RfqAttachments | external-link | signed URLs | request has files | board-request-card.tsx:28 |
| C-SEL-09-02 | Send a quote | — | button | respondToBoardRequest -> toast "Added to your RFQ invitations" -> push /supplier/rfqs/{id} | has supplier record, not yet responded | respond-button.tsx:63-67; enabled for unverified; lands on a page with no quote action (F-SEL-001); verb promises a quote but only joins the invitation list (F-SEL-002) |
| C-SEL-09-03 | Open in your invitations | — | link | /supplier/rfqs/{id} | already responded | :37-43; goes to RFQ detail, not the invitations list |
| C-SEL-09-04 | Sell on BUYSON to quote | — | link | /sell (public) | no supplier record | :30-35; F-SEL-007 |
| C-SEL-09-05 | Previous / Next | — | link | /supplier/requests?page=n | > 24 requests | board-request-card.tsx:41-62 |

Card copy: category badge, product h2, "{qty} {unit}", province, "Needed by {date}", description (3 lines), "Posted {date}", ref.

### S-SEL-10 `/supplier/quotes` — Quotation History
- **Source:** app/(supplier)/supplier/quotes/page.tsx:1-75
- **Audience / shell:** seller. `<title>` "Quotation History · BUYSON"; eyebrow "Commercial proposals"; description "Past versions are kept as an audit trail."
- **Purpose:** list every quote revision submitted.
- **Reached from:** nav "Quotations" (nav.ts:29). Unlinked elsewhere for sellers.
- **Data / permission:** `loadDealPage("supplier_quotes")` (:14).
- **States present:** empty "No quotations submitted yet." (+ apply link when no record) present; pagination present; no status per quote (latest / superseded / expired / selected) (F-SEL-031).
- **Static review:** inspected

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-SEL-10-01 | View | "View" (row not named) | link | /supplier/rfqs/{rfqId} | per row | :53-55; column header "Action" |
| C-SEL-10-02 | Apply as a supplier first | — | link | /supplier/profile | empty, no record | :64-68 |
| C-SEL-10-03 | Previous / Next | — | link | ?page=n | >1 page | :72 |

Columns: Quote, RFQ (falls back to raw RFQ UUID when the RFQ row is not loaded, :46), Revision ("v{n}"), Unit price, Known total ("₱x (partial)" when fees blank, :50), Action.

### S-SEL-11 `/supplier/rfqs/[id]` — RFQ detail (seller view)
- **Source:** app/(supplier)/supplier/rfqs/[id]/page.tsx:1-15; components/rfq-detail.tsx:56-483 (role "supplier"); components/rfq-detail-client.tsx (MessageThread, OfferResponse)
- **Audience / shell:** seller. `<title>` "RFQ Details · BUYSON" (static); eyebrow "Sourcing request · {ref}"; h1 product; RFQ status pill.
- **Purpose:** read the request, see own latest quote, answer buyer counteroffers, message the buyer, reach the order after selection.
- **Reached from:** invites "View requirement" (invites/page.tsx:56); quotes "View" (quotes/page.tsx:53); dashboard "View request" (supplier-dashboard.tsx:249); board "Send a quote"/"Open in your invitations" (respond-button.tsx:39, :56); quote form success push (quote-form.tsx:50); chat "View request" (lib/data/chats.ts:134); 5 DB notification links `/supplier/rfqs/`.
- **Data / permission:** `loadDeal(id)`; `notFound()` unless the seller has an invite row (page.tsx:11-13). RLS limits quotes/offers/messages to the seller's own thread.
- **Seller-side wiring:** back link "← RFQ invitations" -> /supplier/invites (rfq-detail.tsx:37); buyer edit/cancel hidden (:99-100); BUYSON review note hidden from supplier (:130); on selection: "The buyer selected your quotation · ₱… · {ref} · Buyer contact: name, business, email, phone" (:133-147) and "Order placed: view order" -> /supplier/orders/{id} or "The buyer has not paid for this deal yet." (:270-281); steps Submitted/Matching/Invited/Quotations/Selected (:24-30); panels "Product & specifications", "Matched suppliers" (shows only the seller itself under RLS), "Latest quotations" eyebrow "Compare with clarity", aside "{n} supplier offer(s)" (:304-308), QuoteCard with "Revise quote" (:427-433) when RFQ not terminal; "Negotiation history" with Accept/Decline on the buyer's open counter (:243, :451-455); "Conversation" with copy "Only you and this supplier can see this conversation." (:254-256).
- **States present:** not invited -> root not-found (F-SEL-016); no quote yet: "No supplier quotations have been submitted for this request." and no way to start one (F-SEL-001); cancelled "This request was cancelled." and composer closed "Messaging is closed for this request."; empty messages "No messages in this conversation yet."; no counteroffers "No counteroffers yet.".
- **Static review:** inspected
- **Buyer-tool leak check:** QuoteActions, DealCheckout, QuoteComparison render only for role buyer (:153, :309, :416). Pass.

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-SEL-11-01 | ← RFQ invitations | "← RFQ invitations" (arrow read aloud) | link | /supplier/invites | always | rfq-detail.tsx:117-119; F-SEL-039 |
| C-SEL-11-02 | view order | — | link | /supplier/orders/{id} | selected and paid | :274-279 |
| C-SEL-11-03 | attachment links | — | external-link | signed URLs | files present | :207 |
| C-SEL-11-04 | Revise quote | — | link | /supplier/rfqs/{id}/quote | own quote exists, RFQ not cancelled/selected/draft | :427-433 |
| C-SEL-11-05 | Accept (counteroffer) | — | button | answerCounter(accept) | buyer's open counter on latest quote, RFQ quoting | rfq-detail-client.tsx:183-185; toast "Counteroffer accepted"; no confirm |
| C-SEL-11-06 | Decline (counteroffer) | — | button | answerCounter(decline) | same | :186-188 |
| C-SEL-11-07 | Message | — | field (textarea, placeholder "Ask about specifications, turnaround, or quotation details…") | form | composer "send" | :289-296 |
| C-SEL-11-08 | Send message | — | submit | sendRfqMessage (idempotency key) | composer "send" | :298-300 |
| — | (missing) Submit quote / Accept / Decline invitation | — | — | — | no quote yet | F-SEL-001 |

### S-SEL-12 `/supplier/rfqs/[id]/quote` — Submit Quotation
- **Source:** app/(supplier)/supplier/rfqs/[id]/quote/page.tsx:1-37; quote/quote-form.tsx:36-230
- **Audience / shell:** seller. `<title>` "Submit Quotation · BUYSON"; eyebrow "Supplier quotation"; h1 product; description "{ref} · Required quantity {qty} {unit}".
- **Purpose:** submit a new quote revision.
- **Reached from:** invites "Submit / revise quote" (invites/page.tsx:66); dashboard "Review & quote" and "Revise quote" (supplier-dashboard.tsx:212, :265); RFQ detail "Revise quote" (rfq-detail.tsx:429).
- **Data / permission:** `notFound()` unless invite not declined and RFQ status invited/quoting (page.tsx:16-18). No UI check of supplier status; `submit_quote` requires verified (deals.sql:580) and auto-accepts the invitation (:610-612). Idempotency key per page load (:22). Prefills from the latest own quote.
- **States present:** loading fallback `null` (Suspense, page.tsx:32) — blank area; validation errors per field; not-verified: no notice, error on submit "Only approved suppliers can manage listings" (F-SEL-006); no back/cancel link (F-SEL-039).
- **Static review:** inspected

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-SEL-12-01 | Quoted quantity | — | field (number) | form | always | quote-form.tsx:64-66 |
| C-SEL-12-02 | Unit price (PHP) | — | field (decimal) | form | always | :68-76 |
| C-SEL-12-03 | Setup fee (PHP) (placeholder "Leave blank if unknown") | — | field (decimal) | form | always | :78-86; optional not marked in label |
| C-SEL-12-04 | Shipping fee (PHP) | — | field (decimal) | form | always | :88-96 |
| C-SEL-12-05 | Applicable tax amount (PHP) | — | field (decimal) | form | always | :98-106 |
| C-SEL-12-06 | Production lead time (days) | — | field (number) | form | always | :108-110 |
| C-SEL-12-07 | Quote valid until | — | field (date, min = browser-local today) | form | always | :112-114, :30-34; F-SEL-041 |
| C-SEL-12-08 | Payment terms (placeholder "50% downpayment, balance before shipment") | — | field | form | always | :116-124; F-SEL-025 |
| C-SEL-12-09 | Delivery terms (Supplier delivers / Buyer pickup / Third-party freight); hint "Buyer prefers: …" or "Buyer has no preference" | — | select | form | always | :126-143; no Lalamove option (deals map to supplier_delivery/buyer_pickup/freight, delivery.sql:459-460) |
| C-SEL-12-10 | BIR invoice (VAT invoice / Non-VAT invoice / No official invoice); hint "Buyer needs an official BIR invoice." | — | select | form | always | :145-156 |
| C-SEL-12-11 | Tier n minimum quantity / unit price; trash "Remove tier {n}" | aria-labels as on S-SEL-04 | field ×2 + button | form | per row | :163-191 |
| C-SEL-12-12 | Add tier | — | button (`type=button`) | adds row | < max | :193-205 |
| C-SEL-12-13 | Commercial notes | — | field (textarea) | form | always | :214-216 |
| C-SEL-12-14 | Submit quotation version | — | submit | submitQuote -> toast "Quotation submitted" -> push /supplier/rfqs/{id} | always | :224-226, :46-51 |

Notice: "Known total = quantity × unit price + the fees you fill in. Blank fees show as 'not provided', not zero." (:219-221).

### S-SEL-13 `/supplier/orders` — Orders
- **Source:** app/(supplier)/supplier/orders/page.tsx:1-151; orders/bulk-book.tsx; Pager (admin list-controls)
- **Audience / shell:** seller. `<title>` "Orders · BUYSON"; eyebrow "Supplier"; description "Orders to your business. Buyer contact details appear on each order once it is paid or confirmed."
- **Purpose:** order list with next step, "You receive", tracking; bulk Lalamove booking.
- **Reached from:** nav "Orders" (nav.ts:30); dashboard queue (supplier-dashboard.tsx:68-69). 27 DB notification links go to order detail.
- **Data / permission:** `listOpenOrders("supplier")`, `listOrderPage` (closed/all), `manualRefundsByOrder`, `orderPayableNets` (:51-61); `nextStep` (lib/data/supplier.ts:93-110); `youReceive` (lib/data/payouts.ts:57-62) computed for display.
- **Tabs:** "Needs action" (`view=action`), "In progress" (`open`), "Closed", "All" (default when no `view`) (:35-40, :48).
- **States present:** empty "Nothing needs your action." / "No orders here." + "Orders appear here once a buyer has paid or confirmed cash on delivery." (:145-147) present (COD wording, F-SEL-026); pagination only for Closed/All; error to root.
- **Static review:** inspected
- **Buyer-tool leak check:** none. Pass.

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-SEL-13-01 | Needs action | — | tab (link, `aria-current="page"` when active) | ?view=action | always | :74-90; nav `aria-label="Order filters"`; sentence case tabs F-SEL-027 |
| C-SEL-13-02 | In progress | — | tab (link) | ?view=open | always | same |
| C-SEL-13-03 | Closed | — | tab (link) | ?view=closed | always | same |
| C-SEL-13-04 | All | — | tab (link) | ?view=all | always | same |
| C-SEL-13-05 | "Book {n} Pickup(s)" / "Booking..." | — | button | bookShipments(all ready ids), no confirmation | courier configured and ≥1 ready order | bulk-book.tsx:52-54; F-SEL-004 |
| C-SEL-13-06 | "Print {n} Waybill(s)" | — | external-link (new tab, no "opens in new tab" text) | /ship/waybills?ids=… | after a booking in this session | :42-49 |
| C-SEL-13-07 | order ref | — | link | /supplier/orders/{id} | per row | page.tsx:119-121; "COD" badge when COD |
| C-SEL-13-08 | Previous / Next | — | link | ?view=…&page=n | Closed/All, >1 page | :142 |

Bulk panel copy: "{n} order(s) is/are ready to ship with Lalamove." / "No orders are waiting for a Lalamove pickup." (bulk-book.tsx:35-39); toasts "{n} pickup(s) booked", "{n} could not be booked"; failure list "{ref}: {message}". Columns: Order, Items ("title × qty", comma-joined), Total, You receive, Status (order status pill), Next step, Tracking (raw ref), Date (paid date; visible header just "Date", sr-only prefix "Paid "/"Confirmed (COD) ", :132-134).

### S-SEL-14 `/supplier/orders/[id]` — Order detail
- **Source:** app/(supplier)/supplier/orders/[id]/page.tsx:1-299; [id]/fulfilment-actions.tsx; [id]/proof-upload.tsx; components/balance-actions.tsx (RequestBalanceButton)
- **Audience / shell:** seller. `<title>` "Order Details · BUYSON" (static); eyebrow "Order"; h1 order ref; description "Paid {date}" or "Confirmed (COD) {date}" (:63); header pill order status.
- **Purpose:** buyer contact, money breakdown, payout timing, delivery, fulfilment step, artwork/proofs, items, tracking, status history.
- **Reached from:** orders list (orders/page.tsx:119); RFQ detail "view order" (rfq-detail.tsx:276); chat agreement card (components/agreement-card.tsx:372); 27 DB notification links.
- **Data / permission:** `getOrder`; `notFound()` unless `order.supplierId === mySupplierId()` (:30). Buyer contact kept server-side (:33).
- **Variants (from fulfilment-actions.tsx):**
  - custom, paid/confirmed, no approved proof: proofs panel with ProofUpload, or "Waiting for the buyer's artwork", or "Waiting for the buyer to review proof v{n}" (page.tsx:200-210).
  - custom, proof approved, paid: "Start production" (:112-118).
  - courier mode, ready (stock paid or custom in production), no shipment: "Enter Courier and Tracking Number" manual form first, then outline button "Book Lalamove Pickup" / "Book Ninja Van Pickup" / "Book Test Courier", or "Check delivery price again" when a top-up is due (:120-145); notice "Waiting for the buyer to pay ₱x more for delivery. You can book once they pay, or check the price again." (page.tsx:128-134); notice "A Lalamove booking is being checked by BUYSON support. Do not book again." and button disabled (page.tsx:135-139, fulfilment-actions.tsx:131).
  - courier, booked on BUYSON account: "Print Waybill" (+ "Open the test courier page" for the fake carrier) (:98-109).
  - courier, own-courier shipment, shipped: "In Transit", "Out for Delivery", "Delivery Failed", "Mark Delivered", note "If the parcel comes back to you, contact BUYSON support to record the return." (:65-95); after buyer confirms claim: "Waiting for the buyer to confirm."
  - pickup / supplier delivery / freight: "Mark ready for pickup" or "Mark as handed over", then "Mark picked up" / "Mark delivered" (:147-167).
  - split payment with balance: warn "Balance unpaid: ₱x. The order can ship once the buyer pays it." + "Remind buyer to pay the balance" (page.tsx:67-74) while the header still says "Paid {date}" (F-SEL-013).
  - courier and not delivered/completed/cancelled: "Courier Handover" card (fulfilment-actions.tsx:173-217).
- **States present:** buyer missing "Buyer details are not available."; no proofs "No proof sent yet."; no tracking events "No tracking updates yet."; no history "No status changes yet."; payout "Not scheduled yet"/"After delivery"; not own order -> root not-found (F-SEL-016); no back link to the list (F-SEL-015).
- **Static review:** inspected
- **Money rows:** Order total; "BUYSON commission" ("0% during testing" when 0); "Payment gateway fee (paid by you)"; "Refunds paid online"; "Paid back directly (COD)" (if any); "You receive" (provisional for courier orders before booking, F-SEL-018); Delivered; "Payout eligible from"; payout rows "{ref}: ₱x · {status} {date}" (:93-114). All via `php()`.
- **Tracking rows:** Carrier (raw carrier id, F-SEL-042), Tracking ref, Status pill (shipment status), Courier price, "Track on Lalamove" link; events with date only (F-SEL-043).
- **Buyer-tool leak check:** none. Pass.

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-SEL-14-01 | Remind buyer to pay the balance | — | button | server reminder | split order with unpaid balance | balance-actions.tsx:102-104 |
| C-SEL-14-02 | Courier | — | select ("Choose a courier"; J&T Express, LBC, GoGo Xpress, Ninja Van, Flash Express, Lalamove, Other courier per MANUAL_CARRIERS) | recordManualShipment | courier mode, ready, no shipment | fulfilment-actions.tsx:26-35 |
| C-SEL-14-03 | Courier name | — | field | same | carrier "other" | :36-40 |
| C-SEL-14-04 | Tracking number | — | field | same | same as 14-02 | :41-43 |
| C-SEL-14-05 | Save Tracking | — | submit | recordManualShipment, toast "Tracking saved" | same | :44-48 |
| C-SEL-14-06 | Book Lalamove Pickup / Check delivery price again | — | button (outline) | bookShipment, no confirmation, toast "Courier pickup booked" | courier configured; disabled while a booking is being checked | :128-142; F-SEL-005 |
| C-SEL-14-07 | Print Waybill | — | external-link (new tab) | /ship/waybills?ids={id} | booked on BUYSON courier | :100-102 |
| C-SEL-14-08 | Open the test courier page | — | link | /ship/fake/{trackingRef} | carrier "fake" (local dev) | :103-107 |
| C-SEL-14-09 | In Transit | — | button | reportShipmentUpdate(in_transit) | own-courier shipment, shipped | :72-74 |
| C-SEL-14-10 | Out for Delivery | — | button | reportShipmentUpdate(out_for_delivery) | same | :75-81 |
| C-SEL-14-11 | Delivery Failed | — | button | reportShipmentUpdate(failed_attempt) | same | :82-88 |
| C-SEL-14-12 | Mark Delivered | — | button | markDelivered | same | :89-91; casing differs from 14-16 |
| C-SEL-14-13 | Start production | — | button | startProduction | custom, paid, proof approved | :112-118 |
| C-SEL-14-14 | Mark ready for pickup / Mark as handed over | — | button | markShipped | non-courier, ready | :147-156 |
| C-SEL-14-15 | Mark picked up / Mark delivered | — | button | markDelivered | non-courier, shipped, buyer not yet confirmed | :158-167 |
| C-SEL-14-16 | Copy Address | — | button | clipboard, toast "Address copied" | courier, address present | :198-202 |
| C-SEL-14-17 | Proof file | — | upload (pdf/jpg/png/webp, 20 MB) | form | canSendProof and artwork present | proof-upload.tsx:69-76 |
| C-SEL-14-18 | Note for the buyer (optional) | — | field (text input, no maxLength; schema max 1000) | form | same | :78-80 |
| C-SEL-14-19 | Send proof | — | submit | storage upload + sendProof, toast "Proof sent to the buyer" | same | :81-83 |
| C-SEL-14-20 | artwork file name | — | external-link (new tab) | signed URL | per artwork file | page.tsx:160-162 |
| C-SEL-14-21 | Open proof | "Open proof" (version not named) | external-link (new tab) | signed URL | per proof | :188-190 |
| C-SEL-14-22 | Track on Lalamove | — | external-link (new tab) | shipment.shareLink | share link present | :256-258 |

### S-SEL-15 `/supplier/claims` — Claims
- **Source:** app/(supplier)/supplier/claims/page.tsx:1-96; claims/restocking-fee.tsx
- **Audience / shell:** seller. `<title>` "Claims · BUYSON"; eyebrow "Supplier"; description "Claims on your orders. Answer each open claim within the response time shown."
- **Purpose:** restocking fee setting; claim list.
- **Reached from:** nav "Claims" (nav.ts:31); dashboard "Open claims" (supplier-dashboard.tsx:70); 12 DB notification links to claim detail.
- **Data / permission:** `listClaims("supplier")`, `claimSettings()`, direct `suppliers.restocking_fee_bps` (:26-32); `setRestockingFee`.
- **States present:** empty "No claims" + "Claims on your orders appear here." (:92) present; no filter; restocking-fee card shown even with no supplier record (F-SEL-007) and when the cap is 0% (F-SEL-044).
- **Static review:** inspected

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-SEL-15-01 | Restocking fee (%) (hint "Up to x%.") | — | field (decimal) | local + Zod | always | restocking-fee.tsx:52-54 |
| C-SEL-15-02 | Save restocking fee | — | submit | setRestockingFee | always | :55-57; toast "Restocking fee saved" |
| C-SEL-15-03 | claim ref | — | link | /supplier/claims/{id} | per row | page.tsx:71-73 |

Columns: Claim, Order (plain text, not linked, F-SEL-015), Type, Status (pill + "Answer within {n} days" when open), Opened. Card copy: "Charged only on change-of-mind returns. BUYSON's cap is x% (0% = restocking fees are off)." (:49).

### S-SEL-16 `/supplier/claims/[id]` — Claim detail
- **Source:** app/(supplier)/supplier/claims/[id]/page.tsx:1-148; [id]/supplier-claim-actions.tsx; components/claim-thread.tsx (viewer "supplier")
- **Audience / shell:** seller. `<title>` "Claim Details · BUYSON" (static); eyebrow "Claim"; h1 claim ref; description "Order {ref} · opened {date}" (order not linked); pill claim status.
- **Purpose:** read the claim and evidence, respond, run the return/refund/replacement steps, message.
- **Reached from:** claims list (claims/page.tsx:71); 12 DB notification links.
- **Data / permission:** `getClaim`; `notFound()` unless `claim.supplierId === mySupplierId()` (:22); `getOrder` for items and `claimableLeft`.
- **Variants by claim status** (supplier-claim-actions.tsx):
  - `open`: cards "Accept the claim" and "Reject the claim" (:81-175).
  - `awaiting_return`: card "Return" with "Return tracking reference" (only when the supplier pays the return) and "Item received" (:177-208).
  - `refund_pending`: card "Pay the buyer back": "Send the buyer ₱x directly (GCash or bank transfer), then record the reference." (:210-237).
  - `replacement_pending`: card "Replacement" (:239-263).
  - others (`rejected`, `escalated`, `declined`, `resolved`, `cancelled`): no actions.
- **States present:** no files "No files attached."; no history "No status changes yet."; thread closed for resolved/declined/cancelled; no back link, no link to the order (F-SEL-015).
- **Static review:** inspected

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-SEL-16-01 | evidence file name | — | external-link (new tab) | signed URL | per file | page.tsx:67-74 |
| C-SEL-16-02 | Refund / Replacement (legend "Remedy") | — | radio ×2 | local | open | supplier-claim-actions.tsx:111-127 |
| C-SEL-16-03 | Refund amount (PHP) (hint "Up to ₱x") | — | field (decimal) | local | open, remedy refund | :128-137 |
| C-SEL-16-04 | Ask for the item back / "(required for change-of-mind returns)" | — | checkbox (disabled when required) | local | open | :138-147 |
| C-SEL-16-05 | Note to the buyer (optional) | — | field (textarea) | local | open | :148-150 |
| C-SEL-16-06 | Accept | — | submit | respondClaim(accept), no confirmation; may trigger an online refund | open | :151-153; F-SEL-017 |
| C-SEL-16-07 | Reason (hint "The buyer sees this reason.") | — | field (textarea) | local | open | :164-166 |
| C-SEL-16-08 | Reject | — | submit | respondClaim(reject) | open | :167-169 |
| C-SEL-16-09 | Return tracking reference | — | field | local | awaiting_return, supplier pays return | :192-194 |
| C-SEL-16-10 | Save tracking reference | — | submit | recordReturnShipment | same | :195-197 |
| C-SEL-16-11 | Item received | — | button | confirmReturnReceived, no confirm | awaiting_return | :200-204 |
| C-SEL-16-12 | GCash or bank reference | — | field | local | refund_pending | :227-229 |
| C-SEL-16-13 | Paid back directly | — | submit | recordManualRefund | refund_pending | :230-232; label reads as a status, F-SEL-045 |
| C-SEL-16-14 | Note for the buyer (optional) | — | field (textarea) | local | replacement_pending | :253-255 |
| C-SEL-16-15 | Replacement sent | — | submit | markReplacementSent | replacement_pending | :256-258 |
| C-SEL-16-16 | Message (placeholder "Write to the buyer or BUYSON support") | — | field (textarea) | ClaimThread | not closed | claim-thread.tsx:17-20, :82-84 |
| C-SEL-16-17 | Send message | — | submit | ClaimThread | not closed | claim-thread.tsx:86-88 |

Rows: Type, Items ("Whole order" / titles / "{n} item(s)"), "Item must come back", "Return paid by", "RA number", "Return tracking", "Item received"; Outcome: Remedy, Agreed refund, Restocking fee, Refunded online (+ refund status pill), Paid back directly, Reference, Your response, BUYSON decision, Resolved (page.tsx:46-112).

### S-SEL-17 `/supplier/reviews` — Reviews
- **Source:** app/(supplier)/supplier/reviews/page.tsx:1-66; reviews/review-reply.tsx
- **Audience / shell:** seller. `<title>` "Reviews · BUYSON"; eyebrow "Supplier"; description "Buyer reviews of your business. You can reply once to each review."
- **Purpose:** read reviews, reply once.
- **Reached from:** nav "Reviews" (nav.ts:32); 1 DB notification link.
- **Data / permission:** `listReviews("supplier")`; `replyReview`.
- **States present:** empty "No reviews yet." present; "No visible reviews yet." for the average present; hidden review notice "Hidden by BUYSON: {reason}" present.
- **Static review:** inspected. Each review shows only star glyphs (no sr text) and a date: no order or product context (F-SEL-020, F-SEL-046).

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-SEL-17-01 | Reply | label `htmlFor=reply-{id}` | field (textarea, 1000) | form | not yet replied | review-reply.tsx:27-28 |
| C-SEL-17-02 | Reply | — | submit | replyReview, toast "Reply posted" | not yet replied | :36-38; no confirm although only one reply is allowed |

### S-SEL-18 `/supplier/payouts` — Payouts
- **Source:** app/(supplier)/supplier/payouts/page.tsx:1-66
- **Audience / shell:** seller. `<title>` "Payouts · BUYSON"; eyebrow "Supplier"; description "What BUYSON owes your business and the payouts released to you."
- **Purpose:** payable balance and payout history.
- **Reached from:** nav "Payouts" (nav.ts:33); dashboard "Scheduled payouts" (supplier-dashboard.tsx:159); 6 DB notification links.
- **Data / permission:** `listPayouts()` (lib/data/orders.ts:278-287, limit 200, no pager), `myPayableBalance()`, `payoutDelayDays()` (admin setting, fallback 7, orders.ts:290-294).
- **States present:** empty "No payouts yet." present; negative balance warn "You owe ₱x; it will be deducted from your next payout." present; no-supplier shows "₱0.00".
- **Static review:** inspected. Copy "Payouts are released {n} days after delivery. Later valid claims are deducted from the next payout." (:26-28). Heading "Currently owed to you" (F-SEL-014).

No interactive controls. Columns: Ref, Amount, Status (payout pill: Scheduled / Released / Cancelled), Scheduled, Released, Orders (refs, plain text, not linked).

### S-SEL-19 `/supplier/messages` — Messages
- **Source:** app/(supplier)/supplier/messages/page.tsx:1-9; components/workspace-messages.tsx:22-30 (side "supplier"); components/chat-panel.tsx
- **Audience / shell:** seller. `<title>` "Messages · BUYSON".
- **Purpose:** chats where the account is the seller.
- **Reached from:** shell messages menu "see all" (workspace-shell.tsx:168); 3 DB notification links.
- **Data / permission:** `loadChatInbox(null, "supplier")`. If the requested chat belongs to the buying side (or `?supplier=` is given, which is always buying, workspace-messages.tsx:14), the page redirects to `/buyer/messages?…` without notice (:26-28) (F-SEL-022).
- **Seller-side wiring:** "Request a quote" icon button hidden (only buyer direct chats, chat-panel.tsx:130); "Set an offer" (aria-label) available per `takesOffers`; RFQ chats link "View request" -> /supplier/rfqs/{id}; direct chats have no header link for sellers (empty label branch, chat-panel.tsx:771 — `chat.href` is null for seller direct chats, lib/data/chats.ts:134, so nothing renders).
- **Static review:** inspected (wiring only; internals belong to SHR).

Controls: shared ChatPage (search "Search chats", "Back to chats", "Set an offer", "Message", "Send message" icon). Recorded by SHR.

### S-SEL-20 `/supplier/notifications` — Notifications
- **Source:** app/(supplier)/supplier/notifications/page.tsx:1-15; components/notifications-list.tsx (side "supplier")
- **Audience / shell:** seller. `<title>` "Notifications · BUYSON"; h1 "Notifications"; description "Your latest 50 updates, newest first. Opening this page marks them read."
- **Reached from:** shell bell (workspace-shell.tsx:40); dashboard "All notifications" (supplier-dashboard.tsx:192).
- **Data / permission:** `listMyNotifications("supplier")`; `markNotificationsRead("supplier")` on open.
- **States present:** empty per filter (EMPTY map) present; "Updates on your orders, quotes and claims show up here." present.
- **Static review:** inspected (wiring).

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-SEL-20-01 | All (n) / Orders (n) / Quotes & Requests (n) / Claims (n) / System (n) | group "Filter notifications", `aria-pressed` | button ×5 (`type=button`) | local filter | always | notifications-list.tsx:28-34, :72-91 |
| C-SEL-20-02 | notification row | title (+ sr-only "Unread: ") | link | n.link | site path | :126-128 |

### S-SEL-21 `/supplier/account` — My Account
- **Source:** app/(supplier)/supplier/account/page.tsx:1-9; components/account-form.tsx:32-175 (role "supplier", section "all"); components/avatar-upload.tsx (kind avatar)
- **Audience / shell:** seller. `<title>` "My Account · BUYSON". No PageHeader h1; the card shows h2 = business name (account-form.tsx:51, :58).
- **Purpose:** personal and business details of the person's profile; profile picture.
- **Reached from:** nav "My Account" (nav.ts:34); shell account link (workspace-shell.tsx:64); profile "Edit account details" (profile/page.tsx:81).
- **Data / permission:** `getMyProfile`; `saveProfile(raw,"all")`; avatar upload `setAvatar` which also replaces the company logo for sellers (lib/actions/account.ts:65-68) (F-SEL-023).
- **States present:** profile completion "Profile x% complete" + "Add: …"; error via field errors/toasts.
- **Static review:** inspected. Seller page shows buyer-oriented copy (F-SEL-021): "Suppliers you order from or select in an RFQ see your name, business name, email and mobile number so they can fulfil the order. Nobody else sees them." (account-form.tsx:107-115); placeholder "Optional for individual buyers" (:139); "Describe your business and sourcing interests" (:164). Role pill rendered with CSS `capitalize` (:61-63).

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-SEL-21-01 | camera icon | "Change profile picture" (avatar noun) | upload | setAvatar (+ copies to company logo) | always | avatar-upload.tsx:89-96 |
| C-SEL-21-02 | Edit storefront profile | — | link | /supplier/profile | role supplier | account-form.tsx:84-88 |
| C-SEL-21-03 | privacy notice | — | link | /privacy | always | :112 |
| C-SEL-21-04 | Full name | — | field (required attr) | form | always | :123 |
| C-SEL-21-05 | Verified email (read-only) | — | field (email, read-only) | — | always | :128 |
| C-SEL-21-06 | Contact mobile | — | field (tel) | form | always | :133 |
| C-SEL-21-07 | Business / store name | — | field | form | always | :138; a second business name separate from Company Profile "Trading name" (F-SEL-021) |
| C-SEL-21-08 | Industry | — | field | form | always | :143 |
| C-SEL-21-09 | City / municipality | — | field | form | always | :148 |
| C-SEL-21-10 | Province / region | — | field | form | always | :153 |
| C-SEL-21-11 | Business website (HTTPS) | — | field (url) | form | always | :158 |
| C-SEL-21-12 | About your business (optional) | — | field (textarea) | form | always | :163 |
| C-SEL-21-13 | Save profile | — | submit | saveProfile, toast "Profile saved" | always | :168 |

### S-SEL-22 Error and not-found inside the seller workspace
- **Source:** no `error.tsx` / `not-found.tsx` under app/(supplier); falls back to app/error.tsx:6-28 and app/not-found.tsx:5-25.
- **Audience / shell:** any seller page that throws or calls `notFound()` (orders/[id] :30, claims/[id] :22, rfqs/[id] :13, rfqs/[id]/quote :18; pages that `throw new Error` on read errors: auto-matching :20, claims :33).
- **Purpose:** recovery.
- **States present:** error: "Something went wrong" + "Try again" + "Go home" (-> `/`), shell gone. Not-found: public `SiteHeader`/`SiteFooter`, "Page not found", buttons "Browse the marketplace" and "Go home".
- **Static review:** inspected. F-SEL-016.

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-SEL-22-01 | Try again | — | button | reset() | error | app/error.tsx:21 |
| C-SEL-22-02 | Go home | — | link | / | error / not-found | app/error.tsx:22-24; app/not-found.tsx:45-47 |
| C-SEL-22-03 | Browse the marketplace | — | link | /marketplace | not-found | app/not-found.tsx:42-44; buyer tool on a seller dead end |

---

## Findings

| ID | Where (surface / control, file:line) | Role / state / viewport | Expected | Actual | Impact | P | Disposition (proposed) | Status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| F-SEL-001 | S-SEL-11 RFQ detail; components/rfq-detail.tsx:312-338, :427-433; respond-button.tsx:56 | verified seller, no quote yet (invited, or just joined from the board) | The page the seller lands on offers "Submit quote" (and Accept/Decline while invited) | Only "Revise quote" on an existing quote card; with no quote the panel says "No supplier quotations have been submitted for this request." and there is no way to start one. Board "Send a quote" pushes the seller exactly here (toast "Added to your RFQ invitations"). The quote form is reachable only from Invitations (after Accept) or the dashboard | Seller cannot finish the task from where the flow sends them; must discover another page | P1 | repair | confirmed issue |
| F-SEL-002 | Nav items nav.ts:26-29; S-SEL-07/08/09/10 | seller | Each request area named for what it does, with one clear path request -> quote | "Auto Matching" (a settings form) sits among work lists; "RFQ Invitations" page is titled "Assigned RFQs" yet also holds board requests the seller joined; "Buyer Requests" button "Send a quote" only adds the request to invitations; "Quotations" is a revision log titled "Quotation History". RFQ never explained to sellers | Sellers cannot tell where to look or what each step does | P2 | consolidate (move Auto Matching to business settings; one "Requests" area with tabs Invited / Open board; keep quote history) — needs owner decision | confirmed issue |
| F-SEL-003 | S-SEL-08 C-SEL-08-04 invites/page.tsx:65-69; S-SEL-03 C-SEL-03-11 supplier-dashboard.tsx:211-216; deals.sql:617-619 | verified seller, invite "invited" | One rule for quoting an invitation | Invitations page hides "Submit / revise quote" until "Accept"; dashboard "Review & quote" links straight to the form; submitting a quote auto-accepts the invitation in the database. The Accept step is redundant on one path and required on the other | Extra click, inconsistent flow | P2 | consolidate (quote = accept; keep Decline) | confirmed issue |
| F-SEL-004 | S-SEL-13 C-SEL-13-05 bulk-book.tsx:16-27, :52-54 | verified seller, ≥1 courier order ready | A confirmation listing the orders, the courier and that the booked price is charged against the order before booking; Lalamove bookings must never be retried | One click books every ready order at once with no confirmation; on partial failure the button stays available for the remaining orders | Accidental paid bookings (booked price moves to `courier_payable`) across many orders | P1 | repair (confirm dialog with order list and price note) | confirmed issue |
| F-SEL-005 | S-SEL-14 C-SEL-14-06 fulfilment-actions.tsx:120-145 | seller, courier order ready | BUYSON's Lalamove booking presented as the main path, own courier as the alternative, with a confirmation before a paid booking | Manual "Enter Courier and Tracking Number" form comes first; "Book Lalamove Pickup" is a secondary outline button below it and books immediately without confirmation; dashboard next step says "Book courier pickup" (lib/data/supplier.ts:95) | Sellers may type their own courier by default; one-tap paid booking | P2 | repair | confirmed issue |
| F-SEL-006 | S-SEL-12 quote page.tsx:16-18; quote-form.tsx; catalog.sql:237 | seller not verified (pending, rejected, suspended) | Notice "You can quote once verified" and no form, or form disabled | Full form shown; submit returns "Only approved suppliers can manage listings" (the listings message is reused by `submit_quote`) | Wasted input; wrong, confusing error | P2 | gate + repair message | confirmed issue |
| F-SEL-007 | S-SEL-09 respond-button.tsx:30-35; S-SEL-15 claims/page.tsx:43-53; S-SEL-13 orders/page.tsx:92-94; S-SEL-18 | signed-in account with no supplier record | Seller pages either ask them to apply (link to /supplier/profile) or hide seller tools | Buyer Requests shows "Sell on BUYSON to quote" linking to the public `/sell` marketing page (leaves the workspace); Claims shows a working restocking-fee form; Orders shows the Lalamove bulk-booking panel; Payouts shows "Currently owed to you ₱0.00". Other pages (Products, Auto Matching, Invitations, Quotations) correctly show "Apply as a supplier first" | Inconsistent gating; silent jump to a public page | P2 | gate (one shared "apply first" state) | confirmed issue |
| F-SEL-008 | product-form.tsx:65; discovery-form.tsx:28-30; invites/page.tsx:33-37; supplier-dashboard.tsx:141 | rejected / suspended / restricted seller | State-specific reason ("Your selling account is suspended: … Contact support") | All say "must be approved first" / "once your supplier account is verified" / "You can quote only after approval." even to a suspended seller who was approved | Misleading guidance | P2 | clarify (one status-aware notice) | confirmed issue |
| F-SEL-009 | S-SEL-06 profile/page.tsx:51-55; profile-form.tsx:23, :81-83; document-upload.tsx:79-81 | applicant (no record / pending) | One explicit "Send for review" step after the form and documents are complete | Button "Submit for review" only saves (toast "Application submitted") while notice says "Submitted {date}. Upload all four required documents below to send it for review."; a pending application that was never reviewed shows "Save and resubmit"; uploading the 4th required document silently locks the application ("Application Submitted") with no chance to review | Applicants do not know when they have applied; cannot fix a typo after the last upload | P2 | repair (explicit submit step) | confirmed issue |
| F-SEL-010 | profile/page.tsx:60-76 | pending-with-all-docs vs under_review | One state, one message | Two different messages for the same "BUYSON is reviewing" state ("Application Submitted" card vs "Your application is being reviewed."); "pending" pill vs "Under review" pill | Minor confusion | P3 | consolidate | confirmed issue |
| F-SEL-011 | S-SEL-03 C-SEL-03-03 supplier-dashboard.tsx:125-131; profile/page.tsx:28, :175 | seller with a missing document in under_review / pending-locked / verified / suspended | "Upload" leads to an upload control, or is hidden when uploads are locked | Link always shown; Company Profile shows the upload form only when `canEdit` | Dead-end link | P2 | repair | confirmed issue |
| F-SEL-012 | S-SEL-08 invites/page.tsx:48, :62; invite-actions.tsx:21 | seller, RFQ cancelled or supplier selected (another seller) | Row says the request is closed | Pill still shows "Invited"; Accept/Decline silently disappear; no reason | Seller thinks they can still act | P2 | repair (show RFQ closed state) | confirmed issue |
| F-SEL-013 | S-SEL-14 orders/[id]/page.tsx:63-74 | seller, split-payment order with unpaid balance | Header states payment state accurately ("Downpayment paid") | Header "Paid {date}" and status pill "Paid" while a warn notice says "Balance unpaid: ₱x. The order can ship once the buyer pays it." | Payment vs fulfilment state collapsed into one misleading label | P2 | clarify | confirmed issue |
| F-SEL-014 | S-SEL-18 payouts/page.tsx:16, :20; S-SEL-03 supplier-dashboard.tsx:66, :159-161 | seller | One defined money figure per label, consistent with "BUYSON never holds buyer money" (CLAUDE.md §intro) | Dashboard "Scheduled payouts: ₱x" (sum of scheduled payouts) vs payouts page "Currently owed to you ₱y" (payable ledger balance) — different numbers, no explanation; description "What BUYSON owes your business" implies BUYSON holds the money | Seller cannot reconcile; wording conflicts with the platform's money model | P2 | clarify — needs owner decision on wording | confirmed issue |
| F-SEL-015 | S-SEL-14 orders/[id]/page.tsx:60-65; S-SEL-16 claims/[id]/page.tsx:33-38; S-SEL-15 claims/page.tsx:75; S-SEL-18 payouts/page.tsx:55 | seller | Detail pages have a back link; claim shows a link to its order; order refs in claims and payouts link to the order | No back links on order, claim, quote-form pages; claim order ref, claims-list Order column and payout Orders column are plain text | Navigation dead ends | P2 | repair | confirmed issue |
| F-SEL-016 | S-SEL-22; no error.tsx/not-found.tsx in app/(supplier) | seller hitting a missing/foreign order, claim or RFQ, or a server error | Seller-workspace error and not-found inside the shell, with "Back to Orders/Overview" | Root not-found renders the public header and "Browse the marketplace"; root error drops the shell and offers "Go home" (`/`) | Workspace leak (buy action on a seller dead end), lost context | P2 | repair (segment boundaries) | confirmed issue |
| F-SEL-017 | S-SEL-16 C-SEL-16-06 supplier-claim-actions.tsx:81-96, :151-153 | seller, open claim | Confirmation stating the refund amount and that it is sent to the buyer now | "Accept" submits at once (may start an online refund); "Item received" also one tap | Irreversible money action without a check | P2 | repair (confirm dialog) | confirmed issue |
| F-SEL-018 | S-SEL-13 "You receive" orders/page.tsx:114, :126; S-SEL-14 :102; lib/data/payouts.ts:60 | seller, courier order not yet booked | Mark the figure as an estimate until the courier price is known | "You receive" includes the buyer's delivery fee until a BUYSON booking; it drops by the booked courier price afterwards, with no indication | Seller sees a figure that later changes | P2 | clarify | confirmed issue |
| F-SEL-019 | S-SEL-06 profile-form.tsx:47-53; ninjavan-card.tsx:38-43; components/form.tsx:122 | verified seller | Unique ids per field | ProfileForm and the pickup form both render `id="city"` and `id="province"`; `Field` binds `<label for=name>`, so the pickup labels point to the first form's inputs | Screen-reader/label-click focus goes to the wrong field | P2 | repair | confirmed issue |
| F-SEL-020 | S-SEL-17 reviews/page.tsx:8-11, :45 | seller using a screen reader | Rating announced as "4 out of 5 stars" | Each review shows only "★★★★☆" glyphs, no text alternative | Rating unreadable | P2 | repair | confirmed issue |
| F-SEL-021 | Shell pill workspace-shell.tsx:134-136; supplier-dashboard.tsx:86; products/page.tsx:14; profile/page.tsx:32; S-SEL-21 account-form.tsx:107-115, :138-139, :164 | seller | One name for the selling workspace and seller-specific copy on seller pages | "supplier hub" pill, "Seller workspace" eyebrow, "Supplier storefront" eyebrow on listing management, "Supplier onboarding/automation/opportunities", "Company Profile" vs "Business profile"; My Account shows buyer copy ("Suppliers you order from or select in an RFQ see your name…", "Optional for individual buyers", "sourcing interests") and a second business name field ("Business / store name") separate from "Trading name" | Workspace and identity confusion | P2 | clarify (terminology register) | confirmed issue |
| F-SEL-022 | S-SEL-19 components/workspace-messages.tsx:12-14, :26-28 | seller opening a link to a chat where they are the buyer | Notice or labelled switch | Redirects to `/buyer/messages` silently | Silent crossing to the other workspace (check 1) | P2 | clarify (name the switch) | confirmed issue |
| F-SEL-023 | S-SEL-21 C-SEL-21-01; lib/actions/account.ts:65-68; S-SEL-06 C-SEL-06-24; logo-sync.tsx:14-16 | seller | Profile picture and company logo explained, or kept separate | Changing the personal profile picture (on either workspace's account page) replaces the company logo with no notice; the Company Profile says the logo is "Shown to buyers on your storefront"; LogoSync can toast an error about this on any page | Storefront logo changes unexpectedly | P2 | clarify (owner decision of 2026-12 to follow the picture is not explained in UI) | confirmed issue |
| F-SEL-024 | S-SEL-06 shipping-rates-form.tsx:25-27; lalamove.sql:169-170 | verified seller | Copy that matches the courier rule: buyer pays the live Lalamove price | "Courier fee charged to the buyer per order, by delivery province." The zone fee only applies when no live quote exists | Sellers think they set the delivery price | P2 | clarify — needs owner decision on whether zone fees stay | confirmed issue |
| F-SEL-025 | S-SEL-12 C-SEL-12-08 quote-form.tsx:116-124; rfq-detail.tsx:165 | seller writing a quote | Payment terms that the platform can honour | Free-text placeholder "50% downpayment, balance before shipment", while the buyer pays the full selected amount through BUYSON at selection | Quote promises terms checkout does not follow | P2 | clarify / gate — needs owner decision | confirmed issue |
| F-SEL-026 | orders/page.tsx:122, :133, :146; orders/[id]/page.tsx:63, :100, :122-127; fulfilment-actions.tsx:205-210 | seller | No COD wording while COD is off (`cod_max_order_centavos` = 0) | "Orders appear here once a buyer has paid or confirmed cash on delivery.", COD badge, "Confirmed (COD)", "Paid back directly (COD)", Handover "Collect on delivery" | Implies a capability that is off | P3 | retain behind the COD setting; clarify empty-state copy | confirmed issue |
| F-SEL-027 | Many: tabs orders/page.tsx:36-39; headings supplier-dashboard.tsx:148, :167, :200, :238, :277, :293; product-form.tsx:70, :83; product-options.tsx:51; profile/page.tsx:120, :133, :148; buttons fulfilment-actions.tsx:46, :73-91, :125, :193, :200; bulk-book.tsx:47, :53; shipping-rates-form.tsx:67; CSS `capitalize` workspace-shell.tsx:134, account-form.tsx:61, rfq-detail.tsx:443 | seller | docs/style-guide.md: Title Case for tabs, section headings, primary buttons; no CSS `capitalize` | Mixed: tabs "Needs action", "In progress"; headings "Work queue", "Recent updates", "Courier pickup", "Company logo", "Your listings", "Options and stock" next to "Application Submitted", "Shipping Fees", "Courier Handover"; buttons "Mark Delivered" and "Mark delivered" for the same action, "Save Tracking", "Save Shipping Fees", "Copy Address" next to "Save pickup settings", "Start production", "Send proof"; "Booking..." vs "Deleting…"; CSS capitalize in three places | Inconsistent voice | P3 | repair | confirmed issue |
| F-SEL-028 | nav.ts:24-29 vs page titles products/page.tsx:5, :15; auto-matching/page.tsx:7, :26; invites/page.tsx:11, :28; quotes/page.tsx:10, :24 | seller | Nav label = page title = `<title>` | "Products" -> "My Products" / "My Product Listings"; "Auto Matching" -> "Automatic Matching" / "Receive Matching Requests Automatically"; "RFQ Invitations" -> "Assigned RFQs"; "Quotations" -> "Quotation History"; detail pages use static titles "Order Details", "Claim Details", "RFQ Details" (no ref) | Orientation, tab titles indistinguishable | P3 | repair | confirmed issue |
| F-SEL-029 | S-SEL-05 product-form.tsx:147-173; catalog.ts:367; seller_listing_and_storefront_management.sql:23-43 | seller | Clear consequence and a way to see past listings | "Delete listing" archives (order history is kept, correctly) but archived listings vanish from the seller's view and can never be restored or reviewed; Delete stays enabled for suspended sellers while Edit is disabled | Permanent loss of the listing for the seller; label hides "archive" | P3 | clarify — needs owner decision on restore/archived view | confirmed issue |
| F-SEL-030 | S-SEL-01 C-SEL-01-02 workspace-shell.tsx:51-60; profile/page.tsx:83 | verified seller | Storefront preview clearly marked as the public page (new tab or "public view" label) | Same-tab jump into the public storefront (public header, buyer actions) | Mild workspace confusion | P3 | clarify | confirmed issue |
| F-SEL-031 | S-SEL-10 quotes/page.tsx:46-55 | seller | Each revision shows its state (latest/superseded/expired/selected) and the RFQ by ref or product | No status column; RFQ column may show a raw UUID; "Known total … (partial)" jargon; action "View" repeated per row | Hard to scan quote outcomes | P3 | repair | confirmed issue |
| F-SEL-032 | discovery-form.tsx:43-46, :91-94; nav.ts:27; product-form.tsx:128; board copy | seller | Acronyms explained once (RFQ, MOQ) | "RFQ" and "MOQ" used unexplained in nav, labels and help text | Jargon for small sellers | P3 | clarify | confirmed issue |
| F-SEL-033 | supplier-dashboard.tsx:89-91, :128-130; quotes/page.tsx:53-55; product-images.tsx:77-85; orders/[id]/page.tsx:188-190 | seller, screen reader | Link/button names that say what and which | "Manage profile" (vague), repeated "Upload" (no document named), repeated "View", repeated "Remove" (no image named), repeated "Open proof" (no version) | Ambiguous names out of context | P3 | repair | confirmed issue |
| F-SEL-034 | supplier-dashboard.tsx:63, :68-71, :282 | seller | Counters that are distinct and open a filtered list | "Proofs to send" is a subset of "Orders to act on" and opens the same view; "Out of stock" and the three listing counters open the unfiltered products page | Counter does not lead to the counted items | P3 | repair | confirmed issue |
| F-SEL-035 | supplier-dashboard.tsx:24-28; product pill product-form.tsx:131; auto-matching/page.tsx:31 | seller | One label per status | Product status "pending" shows "Pending" on the products page but "Pending review" on the dashboard; supplier status pill says "Verified" while copy says "approved" | Minor inconsistency | P3 | clarify | confirmed issue |
| F-SEL-036 | product-form.tsx:142; product-options.tsx:51-56 | seller with a service listing | Stock and options hidden or adapted for services | "Options and stock" shown for service listings | Confusing control | P3 | gate | confirmed issue |
| F-SEL-037 | product-images.tsx:75, :77-85 | seller | Removal confirmed or undoable; thumbnail described | "Remove" deletes the image at once; thumbnails `alt=""` | Accidental removal | P3 | repair | confirmed issue |
| F-SEL-038 | document-upload.tsx:61-69 | applicant | Document type defaults to the first missing required document | Always defaults to "DTI or SEC registration" | Wrong document kind recorded easily | P3 | repair | confirmed issue |
| F-SEL-039 | rfq-detail.tsx:37, :117-119; quote/page.tsx:24-36 | seller | Back link names the destination plainly; quote form has Cancel/back | Back link text "← RFQ invitations" (arrow read aloud) targets the list even when the seller came from Buyer Requests or Quotations; quote form has no back/cancel | Navigation continuity | P3 | repair | confirmed issue |
| F-SEL-040 | loading.tsx:3 | seller, slow load | Skeleton fits the shell's `<main>` | Adds its own `mx-auto max-w-6xl px-4 py-8` inside `<main>` (`max-w-5xl px-4 py-6`), product-grid tiles on every page | Layout jump on load | P3 | repair | confirmed issue |
| F-SEL-041 | quote-form.tsx:30-34; deals.sql:605 | seller outside Philippine time | Date picker minimum = Manila today (the database rule) | Uses the browser's local date | Edge-case refusal "Valid-until must be today or later" | P3 | repair | confirmed issue |
| F-SEL-042 | orders/[id]/page.tsx:248 | seller | Carrier shown with its label (`carrierLabel`, lib/shipping/couriers.ts:22) | Raw id ("lalamove", "jnt", "other"); the typed courier name for "other" is not shown | Unclear carrier | P3 | repair | confirmed issue |
| F-SEL-043 | orders/[id]/page.tsx:269, :288; rfq-detail-client.tsx (messages `date()`) | seller | Tracking events and status history with time (`dateTime()`) | Date only | Several same-day events indistinguishable | P3 | repair | confirmed issue |
| F-SEL-044 | claims/page.tsx:43-53; restocking-fee.tsx | seller when the platform cap is 0% | Hide or disable the fee field when fees are off | Form shown with "BUYSON's cap is 0% (0% = restocking fees are off)" | Pointless control | P3 | gate | confirmed issue |
| F-SEL-045 | supplier-claim-actions.tsx:230-232; claims/[id]/page.tsx:47, :50 | seller | Action verbs and plain words | Button "Paid back directly" reads as a status; "{n} item(s)"; "RA number" unexplained | Minor wording | P3 | clarify | confirmed issue |
| F-SEL-046 | reviews/page.tsx:42-58 | seller | Review shows what was reviewed (order/product) | Only stars, date, body | Hard to respond in context | P3 | clarify | confirmed issue |
| F-SEL-047 | supabase/migrations/20261118034455_request_board.sql:74; lib/action-result.ts:21-29 | seller not verified clicking "Send a quote" on Buyer Requests | BUYSON brand in user-facing errors | Toast "Only verified suppliers can quote. Apply to sell on TULAY first." (42501 messages pass through `dbError`) | Old brand shown to users | P2 | repair (new migration rewording) | confirmed issue |
| F-SEL-048 | rfq-detail.tsx:254-256 | seller on RFQ detail | Copy for the seller's side ("Only you and the buyer can see this conversation") | "Only you and this supplier can see this conversation." | Wrong-role copy | P2 | repair | confirmed issue |
| F-SEL-049 | rfq-detail.tsx:217-230, :304-308, :391 | seller on RFQ detail | Seller-relevant panels | "Matched suppliers" lists only the seller itself (RLS); "Compare with clarity" eyebrow and "1 supplier offer" aside are buyer framing; quote card says "indicative offer" for the seller's own quote | Buyer framing on a seller page | P3 | clarify | confirmed issue |
| F-SEL-050 | Hand-rolled formatters: product-form.tsx:28-29; shipping-rates-form.tsx:12; quote-form.tsx:16-19 (plus an empty doc comment at :19); claims/page.tsx:15-20 and restocking-fee.tsx:12-17 (duplicate `percentText`) | — | Use `centavosToInput()` (lib/format.ts:25) for peso inputs; one percent helper | Three local copies of the centavos-to-input formatter and two of `percentText` (product-options.tsx:31-36 is justified: signed values) | Drift risk in money display | P3 | consolidate | confirmed issue |

Counts: 22 surfaces, 210 controls. Findings: P0 0, P1 2 (F-SEL-001, F-SEL-004), P2 24, P3 24. Total 50.

---

## Terminology seen

| Concept | Exact words used | Where (file:line) |
| --- | --- | --- |
| Selling workspace | "supplier hub" (CSS capitalized to "Supplier Hub"); "Supplier Hub" link; "Seller workspace"; "Switch to Buying"/"Switch to Selling"; "Loading your workspace…"; "selling hub" (code comments) | workspace-shell.tsx:134-136, :152; site-header.tsx:279; supplier-dashboard.tsx:86; role-guard.tsx:37 |
| Seller / supplier | "Supplier" (eyebrows on orders, claims, payouts, reviews); "seller" only in "Seller workspace"; "supplier account", "supplier profile", "supplier business profile"; "Sell on BUYSON" | orders/page.tsx:69; supplier-dashboard.tsx:86; invites/page.tsx:35; product-form.tsx:65; discovery-form.tsx:29; respond-button.tsx:33 |
| Buyer | "Buyer", "buyer", "businesses" | orders/[id]/page.tsx:78; requests/page.tsx:24 |
| Request | "RFQ", "RFQ Invitations", "Assigned RFQs", "sourcing requests", "Sourcing request · {ref}", "Buyer Requests", "Open requests", "request", "requirement" ("View requirement") | nav.ts:27-28; invites/page.tsx:28, :57, :75; rfq-detail.tsx:105; requests/page.tsx:24 |
| Invitation | "invitation", "RFQ invitations", "automatic RFQ invitations", "Matching Requests", "Auto Matching", "Automatic Matching" | supplier-dashboard.tsx:200; discovery-form.tsx:41; auto-matching/page.tsx:7, :26; nav.ts:26 |
| Quote | "quote", "quotation", "Quotations", "Quotation History", "Submit quotation version", "Supplier quotation", "Commercial proposals", "supplier offer", "indicative offer", "Revise quote", "Review & quote", "Send a quote", "Submit / revise quote" | nav.ts:29; quotes/page.tsx:22-24; quote-form.tsx:225; rfq-detail.tsx:307, :381, :391; supplier-dashboard.tsx:215, :266; respond-button.tsx:65; invites/page.tsx:67 |
| Counteroffer | "counteroffer", "Negotiation history", "Accepted negotiation" | rfq-detail.tsx:237, :249, :349 |
| Order | "Order", "Orders", "Order Details", "order" | nav.ts:30; orders/[id]/page.tsx:14, :61 |
| Claim / return / refund | "Claim", "Claims", "claim", "change-of-mind returns", "Return", "Refund", "Replacement", "Restocking fee", "Pay the buyer back", "Paid back directly", "Refunds paid online", "RA number" | claims/page.tsx:39, :45, :49; supplier-claim-actions.tsx:107, :146, :187, :220, :231; orders/[id]/page.tsx:99-100; claims/[id]/page.tsx:50 |
| Payout | "Payouts", "Scheduled payouts", "Currently owed to you", "What BUYSON owes your business", "Payout eligible from", "Payout", "You owe" | nav.ts:33; supplier-dashboard.tsx:160; payouts/page.tsx:16, :20, :22; orders/[id]/page.tsx:106, :112 |
| Seller earnings | "You receive", "BUYSON commission", "0% during testing", "Payment gateway fee (paid by you)" | orders/page.tsx:105; orders/[id]/page.tsx:95-102 |
| Cart | none on seller pages (cart hidden for role supplier) | workspace-shell.tsx:155-166 |
| Messages | "Messages", "Conversation", "Send message", "Message"; claim thread "Messages" | messages/page.tsx:3; rfq-detail.tsx:253; claims/[id]/page.tsx:137 |
| Notifications | "Notifications", "Recent updates", "All notifications", "updates", "New" badge | notifications/page.tsx:11; supplier-dashboard.tsx:167, :175, :193 |
| Account / profile | "My Account", "Company Profile", "Business profile", "storefront profile", "Edit account details", "Edit storefront profile", "Manage profile", "company profile", "Trading name", "Business / store name", "Legal name" | nav.ts:25, :34; account-form.tsx:48, :86, :138; profile-form.tsx:28-32; supplier-dashboard.tsx:90; profile/page.tsx:81 |
| Storefront | "View my storefront", "View storefront", "Supplier storefront" (eyebrow on listings and profile), "storefront" | workspace-shell.tsx:57; profile/page.tsx:32, :83; products/page.tsx:14 |
| Listing / product | "Products", "My Products", "My Product Listings", "Your listings", "listing", "Listings", "Add a product", "Delete listing" | nav.ts:24; products/page.tsx:5, :15; product-form.tsx:83, :85, :153; supplier-dashboard.tsx:277 |
| Application / verification | "Apply to sell on BUYSON", "Start application", "Approval status", "Application Submitted", "Supplier onboarding", "approved", "verified", "Verification documents" | supplier-dashboard.tsx:99, :104, :112; profile/page.tsx:32, :63, :148 |
| Courier | "Courier pickup", "Book Lalamove Pickup", "Book {n} Pickups", "Print Waybill", "Courier Handover", "Enter Courier and Tracking Number", "Tracking", "Tracking ref", "Tracking number", "Shipping Fees", "Delivery vehicle", "Pickup address" | profile/page.tsx:110, :120; fulfilment-actions.tsx:41, :101, :125, :139, :193; bulk-book.tsx:47, :53; ninjavan-card.tsx:22, :62 |
| Status words (pills, `sentence(enum)`) | Order: Pending payment, Paid, Confirmed, In production, Shipped, Delivered, Completed, Cancelled. Invite: Invited, Accepted, Declined. Supplier: Pending, Under review, Verified, Rejected, Suspended, Restricted. Product: Draft, Pending, Approved, Rejected. Claim: Open, Awaiting return, Refund pending, Replacement pending, Rejected, Escalated, Declined, Resolved, Cancelled. Payout: Scheduled, Released, Cancelled. Shipment: Booked, Picked up, In transit, Out for delivery, Delivered, Failed attempt, Returned. Proof: Sent, Approved, Changes requested. Quote: Expired (dashboard only) | lib/supabase/database.types.ts:4116-4217; components/common.tsx:50-62 |
| Next-step phrases | "Send proof", "Send a revised proof", "Waiting for the buyer's artwork", "Waiting for the buyer to review the proof", "Start production", "Book courier pickup", "Mark ready for pickup", "Mark as handed over", "Mark picked up", "Mark delivered", "Waiting for the buyer to confirm" | lib/data/supplier.ts:93-110 |
| Primary button verbs | Save draft, Save changes, Submit for review, Save and resubmit, Save storefront profile, Save Shipping Fees, Save pickup settings, Upload, Upload image, Save options, Save stock, Save automatic matching preferences, Accept, Decline, Send a quote, Submit quotation version, Book {n} Pickups, Save Tracking, Start production, Send proof, Mark Delivered / Mark delivered, Save restocking fee, Accept, Reject, Item received, Paid back directly, Replacement sent, Reply, Save profile, Send message | files above |
| Peso format | `php()` -> "₱1,250.00", "-₱5.00", "Not provided" for null; inputs "PHP" in labels ("Unit price (PHP)"), placeholder "0.00" | lib/format.ts:5-13; quote-form.tsx:68 |
| Date format | `date()` -> "2026-12-13" (Manila); `dateTime()` -> "2026-12-13 14:05" (dashboard updates, notifications); quote form min date browser-local | lib/format.ts:47-50; quote-form.tsx:30-34 |
| Quantity format | `qty()` en-PH grouping + raw unit enum ("1,000 pcs"); "MOQ {n} {unit}" | lib/format.ts:31; product-form.tsx:128 |
