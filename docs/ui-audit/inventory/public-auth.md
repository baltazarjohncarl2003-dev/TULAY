# Inventory: PUB, AUTH, DEV

Stage A static inventory at baseline `2ad71ef`. Static review only (files read; no server, browser or database run). Browser-exercise and automated-test coverage for every surface below: `not reviewed`.

**Scope.** PUB: every route under `app/(public)/**` (18 pages, layout, loading/error files, colocated components), `app/(ai)/**`, `app/error.tsx`, `app/global-error.tsx`, `app/not-found.tsx`, `app/opengraph-image.tsx`, `app/robots.ts`, `app/sitemap.ts`, `app/messages/route.ts`, `app/rfq-files/[id]/route.ts`, `app/auth/**`. AUTH: `app/(auth)/**` and the redirect behaviour of `proxy.ts`. DEV: `app/pay/fake/**`, `app/ship/fake/**`, `app/ship/waybills`.

**Shared facts used below.**
- Peso formatter: `php()` in `lib/format.ts:5` (integer centavos, throws on floats, `null` → "Not provided"). Quantity: `qty()` `lib/format.ts:31`. Dates: `date()` (YYYY-MM-DD, Asia/Manila) and `dateTime()` (YYYY-MM-DD HH:mm) `lib/format.ts:47-50`. No hand-rolled peso formatting found in PUB/AUTH; one hand-rolled date format in DEV (F-DEV-002) and one hand-rolled percentage (`/sell`, display only, from basis-point settings).
- House style (`docs/style-guide.md:7-16`): Title Case for nav, page titles, section headings, primary buttons/CTAs; Sentence case for body, form labels, toasts, notices, status pills.
- Visitor states: **signed out**; **buying mode** and **selling mode** (cookie `tulay_mode`, set by `proxy.ts:43-46` on any real visit to `/buyer*` or `/supplier*`; default from sign-up role, `components/site-header.tsx:23-27`); **admin** (mode always null).
- Supplier status: the database value `verified` is shown as `approved` in the UI (`lib/data/catalog.ts:302,336`; badge `components/supplier-card.tsx:141-155`).

---

## PUB surfaces

### S-PUB-01 `/` — Home
- **Source:** app/(public)/page.tsx, app/(public)/category-sidebar.tsx, app/(public)/swipe-row.tsx, app/(public)/product-feed.tsx, components/product-card.tsx, components/supplier-card.tsx, components/save-button.tsx, components/message-supplier-button.tsx. Unused: app/(public)/home-carousel.tsx (returns null, imported nowhere).
- **Audience / shell:** everyone; public layout (S-PUB-02)
- **Purpose:** landing page: category sidebar, curated "popular searches", ad slots, join cards, featured suppliers, services, newest products feed.
- **Reached from:** logo in header and footer (components/site-header.tsx:197,297), ribbon "Home" (components/nav.ts:63), bottom tab "Home" (site-header.tsx:114), error/not-found "Go home" (app/error.tsx:22, app/global-error.tsx:26, app/not-found.tsx:17).
- **Data / permission:** `searchProducts`, `listSuppliers`, `getCatalogOverview`, `countLiveByCategory` (lib/data/catalog.ts, public cached reads); `getSessionUser` only to choose join cards vs ads (page.tsx:73).
- **Variants:** signed out: top ad(s) + "For Buyers"/"Sell on BUYSON" join cards + 2 more ads (4 ad slots when popular searches exist). Signed in (any role): join cards replaced by 2 more ads (6 ad slots). No live popular-search categories: a single ad replaces the popular row (page.tsx:163-165), plus the flex-1 ad (:196).
- **States present:** loading: none (no loading.tsx; Suspense only around JoinOrAds, fallback = TwoAds :201) / empty: sections hidden when empty; sidebar "Categories appear here as suppliers list products." (category-sidebar.tsx:23) / error: app/(public)/error.tsx / not-found: n/a.
- **Static review:** inspected

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-PUB-01-01 | View All | — | link | /categories (category-sidebar.tsx:18) | lg+ only | |
| C-PUB-01-02 | {category name} | — | link | /marketplace?category={slug} (category-sidebar.tsx:30) | live top categories | chevron icon aria-hidden |
| C-PUB-01-03 | {subcategory name} | — | link | /marketplace?category={slug} (category-sidebar.tsx:41) | flyout on hover / focus-within | |
| C-PUB-01-04 | "Popular search" + {Term} | same (image alt="") | link | /marketplace?q={term} (page.tsx:170) | term's category has live listings (page.tsx:147) | terms are a hardcoded list (page.tsx:20-28), see F-PUB-004 |
| C-PUB-01-05 | (chevron icon) | Scroll left | button | scrolls strip (swipe-row.tsx:21-29) | md+ | |
| C-PUB-01-06 | (chevron icon) | Scroll right | button | scrolls strip (swipe-row.tsx:30-38) | md+ | |
| C-PUB-01-07 | "Ad / Your Ad Here / Advertise to businesses actively sourcing. Contact us." | — | link | /contact (page.tsx:47-61) | 4 instances signed out, 6 signed in (:164 or :192, :196, :201/:73, :230) | placeholder ads, F-PUB-003 |
| C-PUB-01-08 | Start Sourcing | — | link | /buyers (page.tsx:79) | signed out only | |
| C-PUB-01-09 | Start Selling | — | link | /sell (page.tsx:86) | signed out only | |
| C-PUB-01-10 | View All (Featured Suppliers) | — | link | /suppliers (page.tsx:207) | ≥1 supplier | |
| C-PUB-01-11 | {business name} | — | link (full-card overlay) | /suppliers/{id} (supplier-card.tsx:195) | per supplier card | |
| C-PUB-01-12 | Approved supplier | "Approved supplier: how BUYSON verifies suppliers" | link | /how-we-verify (supplier-card.tsx:143-153) | supplier status approved | title tooltip "Business documents reviewed by BUYSON. Not a quality guarantee." |
| C-PUB-01-13 | (heart icon) | Save {business name} | button (toggle, aria-pressed) | localStorage saved list (save-button.tsx:22-34) | always | name stays "Save …" when pressed; acceptable with aria-pressed |
| C-PUB-01-14 | Request quote | — | link | /messages?supplier={id}&rfq=1 (supplier-card.tsx:236) | always | opens chat with RFQ form (lib/data/chats.ts:72) |
| C-PUB-01-15 | Message supplier | Message {business name} | button | opens header messages dropdown via `tulay:open-chat`; if none listens, /login?next={current} (message-supplier-button.tsx:61-71) | always | F-PUB-029 (label-in-name), F-AUTH-002 (admins) |
| C-PUB-01-16 | View All (Business Services) | — | link | /marketplace?type=service (page.tsx:225) | ≥1 service | |
| C-PUB-01-17 | {product title} | — | link (full-card overlay) | /products/{id} (product-card.tsx:66) | per product card | image link is aria-hidden, tabIndex -1 (:43-47) |
| C-PUB-01-18 | (heart icon) | Save {title} | button (toggle) | localStorage (product-card.tsx:62) | always | |
| C-PUB-01-19 | Compare / Added to compare | "Compare: {title}" | button (toggle, aria-pressed) | localStorage compare list; toast "You can compare up to {N} products" when full (product-card.tsx:102-113) | always | |
| C-PUB-01-20 | Approved supplier | as C-PUB-01-12 | link | /how-we-verify (product-card.tsx:88) | supplier approved | |
| C-PUB-01-21 | View All (Recommended for Your Business) | — | link | /marketplace (page.tsx:234) | ≥1 product | heading claims personalisation, F-PUB-004 |
| C-PUB-01-22 | Load more | — | button | reveals 20 more (product-feed.tsx:44) | more of the 60 loaded | also auto-loads on scroll |
| C-PUB-01-23 | See all {N} listings | — | link | /marketplace (product-feed.tsx:48) | total > 60 | else "You've seen every listing." |

### S-PUB-02 Public shell — header, ribbon, mobile menu, bottom bar, footer, compare tray
- **Source:** app/(public)/layout.tsx, components/site-header.tsx, components/nav.ts:57-81, components/compare-tray.tsx (internals of mobile-menu, mega-menu, header-search, messages-menu are audited by the SHR agent).
- **Audience / shell:** every page in `(public)`; `(auth)` uses SiteHeader + SiteFooter (no bottom bar, no compare tray); `(ai)` uses SiteHeader only; app/not-found.tsx uses SiteHeader + SiteFooter.
- **Purpose:** site navigation; links into the workspace last used.
- **Static review:** inspected

**Header/ribbon by visitor state** (site-header.tsx:58-122, nav.ts:74-81):

| Element | Signed out | Buying mode | Selling mode | Admin |
| --- | --- | --- | --- | --- |
| Logo "BUYSON" → / | yes | yes | yes | yes |
| Search "Search products" | yes | yes | yes | yes |
| Sign in / Create Account buttons (md+) | yes (→ /login, /register, no `next`) | — | — | — |
| Cart (count) → /buyer/cart | — | yes | hidden (:170) | hidden |
| Messages | — | dropdown, buyer side only, link /buyer/messages | dropdown, full list, link /supplier/messages | plain link /admin/messages |
| Account → | — | /buyer | /supplier | /admin |
| Ribbon: Categories mega menu, Home, AI Mode, Products, Services*, Suppliers, How It Works | yes | yes | yes | yes |
| Ribbon: Post a Request → /buyer/rfqs/new | yes | yes | — | yes (bounces to /admin, F-PUB-001) |
| Ribbon: Buyer Requests → /requests | yes | — | yes | yes |
| Mobile menu utility | For Buyers, Sell on BUYSON, Contact Us, Sign in, Create Account | For Buyers, Sell on BUYSON, Contact Us, Messages, Account | same as buying, hub = /supplier | same, hub = /admin |
| Bottom bar (phones) | Home, Categories, Post Request (/buyer/rfqs/new), Messages (/login), Account (/login) | Home, Categories, Post Request, Messages, Account | Home, Categories, **Buyer Requests** (/requests), Messages, Account | Home, Categories, Post Request, Messages, Account |

\* Services only when a live service exists (site-header.tsx:30-42).

**Footer** (site-header.tsx:252-323), identical for every state: Customer Service — Help Centre (/help), How It Works, Returns and Refunds, How We Verify Suppliers, Order Tracking (/buyer/orders), Contact Us. About BUYSON — About Us, Why Buy on BUYSON (/buyers), Explore Products (/marketplace), Find Suppliers (/suppliers), Browse Categories (/categories). For Suppliers — Sell on BUYSON, Buyer Requests (/requests), Supplier Hub (/supplier). Legal — Privacy Policy, Terms and Conditions, Data Privacy Requests (/contact?topic=privacy). Bottom line: "© 2026 {legal name or BUYSON}. All rights reserved." and "We process personal data under the Data Privacy Act of 2012 (RA 10173)." (+ DPO email only once set; it is a placeholder today, lib/site.ts:59).

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-PUB-02-01 | BUYSON (logo) | BUYSON | link | / (site-header.tsx:197) | always | |
| C-PUB-02-02 | Sign in | — | link | /login (site-header.tsx:129) | signed out, md+ | drops return path, F-AUTH-001 |
| C-PUB-02-03 | Create Account | — | link | /register (site-header.tsx:132) | signed out, md+ | |
| C-PUB-02-04 | Cart | "Cart" or "Cart, {n} line(s)" | link | /buyer/cart (site-header.tsx:147) | signed in non-admin, not selling | |
| C-PUB-02-05 | Messages | — | menu / link | MessagesMenu or /admin/messages (site-header.tsx:89-101) | signed in | |
| C-PUB-02-06 | Account | — | link | /buyer, /supplier or /admin (site-header.tsx:103) | signed in | |
| C-PUB-02-07 | Post a Request | — | link | /buyer/rfqs/new (nav.ts:68) | not selling mode | F-PUB-001, F-PUB-005 |
| C-PUB-02-08 | Buyer Requests | — | link | /requests (nav.ts:69) | not buying mode | |
| C-PUB-02-09 | Post Request / Buyer Requests | — | link (bottom tab) | /buyer/rfqs/new or /requests (site-header.tsx:116-118) | phones | "Post Request" ≠ ribbon "Post a Request", F-PUB-027 |
| C-PUB-02-10 | Order Tracking | — | link | /buyer/orders (site-header.tsx:260) | always (footer) | crosses to buying, F-PUB-001 |
| C-PUB-02-11 | Supplier Hub | — | link | /supplier (site-header.tsx:279) | always (footer) | "hub" jargon, F-PUB-027 |
| C-PUB-02-12 | (other footer links listed above) | — | link | as listed | always | prefetch disabled (:306) |
| C-PUB-02-13 | "{n} of {max} selected" + Compare | — | link | /compare?ids=… (compare-tray.tsx:20) | ≥1 compared item, not on /search | active with 1 item, F-PUB-014 |
| C-PUB-02-14 | Clear | — | button | clears compare list (compare-tray.tsx:23) | as above | |

### S-PUB-03 `/about` — About Us
- **Source:** app/(public)/about/page.tsx
- **Audience / shell:** everyone; public
- **Purpose:** what BUYSON is, launch focus, five-line "How it works".
- **Reached from:** footer "About Us" (site-header.tsx:267). Not in sitemap (F-PUB-022).
- **Data / permission:** static.
- **States present:** static page; error: (public)/error.tsx.
- **Static review:** inspected

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-PUB-03-01 | Browse products | — | link | /marketplace (about/page.tsx:60) | always | sentence case CTA, F-PUB-018 |
| C-PUB-03-02 | Sell on BUYSON | — | link | /sell (:63) | always | |
| C-PUB-03-03 | Contact us | — | link | /contact (:66) | always | |

### S-PUB-04 `/buyers` — For Buyers
- **Source:** app/(public)/buyers/page.tsx, components/supplier-card.tsx
- **Audience / shell:** everyone; public
- **Purpose:** buyer landing page: steps, featured categories, featured suppliers, trust cards, return windows (admin settings `report_window_*_days`, :58, :212-236).
- **Reached from:** home "Start Sourcing" (page.tsx:79), mobile menu "For Buyers" (site-header.tsx:49), footer "Why Buy on BUYSON" (:268).
- **Data / permission:** `listSuppliers`, `getCatalogOverview`, `getNumberSettings`.
- **States present:** Featured Suppliers hidden when none (:133); ReturnsCard Suspense fallback null (:185).
- **Static review:** inspected

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-PUB-04-01 | Start Sourcing | — | link | /marketplace (buyers/page.tsx:80) | always | same label goes to /buyers on home and /register on /suppliers (F-PUB-015) |
| C-PUB-04-02 | Post a Request for Quotation | — | link | /buyer/rfqs/new (:83) | always | F-PUB-005 |
| C-PUB-04-03 | {category name} | — | link | /marketplace?category={slug} (:120) | every top category (static list) | may be empty, F-PUB-025 |
| C-PUB-04-04 | View All | — | link | /suppliers (:140) | featured suppliers exist | |
| C-PUB-04-05 | SupplierCard controls (as C-PUB-01-11…15) | | | | per card | |
| C-PUB-04-06 | Read the Returns Policy | — | link | /returns (:232) | always | |
| C-PUB-04-07 | Post a Request for Quotation | — | link | /buyer/rfqs/new (:202) | always | duplicate of -02 |

### S-PUB-05 `/categories` — All Categories
- **Source:** app/(public)/categories/page.tsx
- **Audience / shell:** everyone; public
- **Purpose:** every live category with listing counts.
- **Reached from:** sidebar "View All" (category-sidebar.tsx:18), mega menu (components/mega-menu.tsx:64,113), bottom tab "Categories" (site-header.tsx:115), footer "Browse Categories" (:271). Not in sitemap.
- **Data / permission:** `countLiveByCategory`.
- **States present:** empty "No categories yet. Suppliers are adding products." (:29); loading: none.
- **Static review:** inspected

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-PUB-05-01 | Home (breadcrumb) | — | link | / (:20) | always | crumb text "All categories" vs h1 "All Categories", F-PUB-018 |
| C-PUB-05-02 | Browse the marketplace | — | link | /marketplace (:30) | empty | |
| C-PUB-05-03 | {top category} (jump list) | — | link (in-page anchor) | #{slug} (:40) | non-empty | |
| C-PUB-05-04 | {top category} | — | link | /marketplace?category={slug} (:58) | per card | count "{n} listing(s)" correct plural |
| C-PUB-05-05 | {subcategory} ({n}) | — | link | /marketplace?category={slug} (:67) | per child | |

### S-PUB-06 `/compare` — Compare Products
- **Source:** app/(public)/compare/page.tsx, compare-client.tsx, loading.tsx (GridSkeleton)
- **Audience / shell:** everyone; public
- **Purpose:** up to COMPARE_MAX listings side by side.
- **Reached from:** compare tray "Compare" (compare-tray.tsx:20) only.
- **Data / permission:** `listLiveProductsByIds`, `fetchCompareProducts` (lib/actions/catalog).
- **States present:** loading: loading.tsx + "Loading products…" (:108) / empty "Pick at least 2 products to compare." (:110) / error: load failure falls into the empty state (F-PUB-014).
- **Static review:** inspected

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-PUB-06-01 | Browse the marketplace | — | link | /marketplace (:111) | < 2 products | |
| C-PUB-06-02 | {product title} | — | link | /products/{id} (:125) | per column | |
| C-PUB-06-03 | Remove | "Remove {title}" | button | drops id, router.replace (:128-134) | per column | |
| C-PUB-06-04 | {business name} | — | link | /suppliers/{id} (:85) | supplier known | else "Unavailable" |
| C-PUB-06-05 | Request a Quote | — | link | /messages?supplier=…&product=… (:97) | per column | chat RFQ, F-PUB-005; lead time "{n} days" F-PUB-016 |

### S-PUB-07 `/contact` — Contact Us
- **Source:** app/(public)/contact/page.tsx, contact-form.tsx, lib/actions/contact (`submitContact`), lib/validation/forms.ts:395-413
- **Audience / shell:** everyone; public
- **Purpose:** contact/support/privacy-request form; support and DPO details.
- **Reached from:** mobile menu "Contact Us" (site-header.tsx:51), footer "Contact Us"/"Data Privacy Requests" (:261,287), home ad slots (page.tsx:50), about (:66), help (:66), product "Report this listing" (products/[id]/page.tsx:209), (public) error (error.tsx:17), how-we-verify (:53), returns (:199), privacy (:35,153), terms (:124).
- **Data / permission:** Server Action with Zod `contactSchema` and an idempotency key (contact-form.tsx:15-23).
- **States present:** pending "Sending…" (:81), validation toast + field errors, success toast "Message sent. We'll reply by email." Values kept on error (uncontrolled form).
- **Static review:** inspected

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-PUB-07-01 | What is this about? | — | select | topic; `?topic=privacy` preselects "Privacy: access…" (:28-39) | always | 9 topics; none for ads or listing reports, F-PUB-003, F-PUB-020 |
| C-PUB-07-02 | Full name | — | field | text, autocomplete name (:42) | always | no required marker |
| C-PUB-07-03 | Email | — | field | type=email (:45) | always | |
| C-PUB-07-04 | Order or RFQ reference (optional) | — | field | prefilled from `?reference=` (:49-51) | always | placeholder "e.g. RFQ-2026-0001" |
| C-PUB-07-05 | Message | — | field (textarea) | hint linked via aria-describedby (:52-59) | always | |
| C-PUB-07-06 | I have read the privacy policy. BUYSON will use these details only to answer this message. | — | checkbox | required by schema (:61-78) | always | error text says "privacy notice" (forms.ts:412) vs "privacy policy" |
| C-PUB-07-07 | privacy policy | — | link (inside checkbox label) | /privacy (:70) | always | |
| C-PUB-07-08 | Send message / Sending… | — | submit | `submitContact` (:80) | disabled while pending | |
| C-PUB-07-09 | National Privacy Commission | — | external-link | https://privacy.gov.ph, new tab (page.tsx:39) | always | no new-tab cue |
| C-PUB-07-10 | privacy policy | — | link | /privacy (page.tsx:42) | always | |

### S-PUB-08 `/help` — Help Centre
- **Source:** app/(public)/help/page.tsx
- **Audience / shell:** everyone; public
- **Purpose:** topic tiles linking to other pages.
- **Reached from:** footer "Help Centre" (site-header.tsx:256). Not in sitemap.
- **Data / permission:** static.
- **Static review:** inspected

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-PUB-08-01 | How BUYSON works | — | link | /how-it-works (:19) | always | |
| C-PUB-08-02 | Post a request for quotation | — | link | /buyer/rfqs/new (:20) | always | workspace page; F-PUB-001 |
| C-PUB-08-03 | Orders and tracking | — | link | /buyer/orders (:21) | always | F-PUB-001 |
| C-PUB-08-04 | Returns and refunds | — | link | /returns (:22) | always | |
| C-PUB-08-05 | Payment methods + body | — | link | /how-it-works (:24-27) | always | destination has one line on payments; tile body is the real answer |
| C-PUB-08-06 | Selling on BUYSON | — | link | /sell (:29) | always | |
| C-PUB-08-07 | Privacy and your data | — | link | /privacy (:30) | always | |
| C-PUB-08-08 | Terms and conditions | — | link | /terms (:31) | always | |
| C-PUB-08-09 | Contact us | — | link | /contact (:66) | always | |

### S-PUB-09 `/how-it-works` — How It Works
- **Source:** app/(public)/how-it-works/page.tsx
- **Audience / shell:** everyone; public
- **Purpose:** six-step buying flow and disclaimers.
- **Reached from:** ribbon "How It Works" (nav.ts:70), footer (site-header.tsx:257), /sell (:64), help (:19,24).
- **Static review:** inspected

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-PUB-09-01 | returns policy | — | link | /returns (:42) | always | |
| C-PUB-09-02 | Explore products | — | link | /marketplace (:47) | always | |
| C-PUB-09-03 | Become a supplier | — | link | /register?role=supplier (:50) | always, also signed in | F-PUB-002 |

### S-PUB-10 `/how-we-verify` — How We Verify Suppliers
- **Source:** app/(public)/how-we-verify/page.tsx, components/legal-page.tsx
- **Audience / shell:** everyone; public (LegalPage, shows `SITE.legalStatus` "Draft for legal review. Not yet in effect." lib/site.ts:62)
- **Purpose:** meaning of the Approved supplier badge.
- **Reached from:** every ApprovedBadge (supplier-card.tsx:144), footer (site-header.tsx:259). Not in sitemap.
- **Static review:** inspected

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-PUB-10-01 | Returns and Refunds | — | link | /returns (:52) | always | |
| C-PUB-10-02 | contact us | — | link | /contact?topic=order (:53) | always | |

### S-PUB-11 `/marketplace` — Marketplace (products and suppliers search)
- **Source:** app/(public)/marketplace/page.tsx, marketplace-client.tsx, params.ts, loading.tsx (GridSkeleton), components/category-chips.tsx, components/product-card.tsx, components/supplier-card.tsx
- **Audience / shell:** everyone; public
- **Purpose:** search and filter listings (server-side paging) and suppliers (client-side).
- **Reached from:** ribbon "Products" (nav.ts:65) and "Services" (:66), footer "Explore Products", header search, category links everywhere, 13 literal `/marketplace` links in app/ and components/.
- **Data / permission:** `searchProducts`, `listSuppliers`, `countLiveByCategory`, `getCatalogOverview`, `searchSupplierIds`; URL params parsed and bounded in params.ts:119-141.
- **States present:** loading: loading.tsx + aria-busy/opacity on transitions (:555) / empty: "Nothing matches those filters yet." / "No suppliers match those filters yet." (:596) / filtered-empty: same copy (not distinguished) / error: (public)/error.tsx.
- **Page title:** always "Marketplace" (page.tsx:14) whatever the query or category.
- **Static review:** inspected

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-PUB-11-01 | Home / Marketplace / {category} | — | link (breadcrumb) | / , /marketplace, /marketplace?category= (:294-314) | crumbs by category depth | |
| C-PUB-11-02 | Request Quotations | — | link | /buyer/rfqs/new (:321) | always, every state | F-PUB-001, F-PUB-005 |
| C-PUB-11-03 | Products ({n}) | — | tab | changeTab("products") (:333-352) | always | count includes services, F-PUB-019 |
| C-PUB-11-04 | Suppliers ({n}) | — | tab | changeTab("suppliers") | always | arrow/Home/End keys (:243-254) |
| C-PUB-11-05 | category chips | (see SHR) | button group | go({category}, push) (:357) | always | |
| C-PUB-11-06 | Filters | — | button (disclosure, aria-expanded) | toggles #filters (:362-371) | below lg | |
| C-PUB-11-07 | Listing type: All / Products / Services | — | radio group (fieldset+legend) | go({type}) (:381-397) | Products tab | |
| C-PUB-11-08 | Business type | — | select | go({businessType}) (:400-414) | always | |
| C-PUB-11-09 | Location | — | select | go({region}) (:417-426) | always | option "All locations" |
| C-PUB-11-10 | Min (Price range, PHP) | — | field (number, numeric) | debounced go (:433-448) | Products tab | whole pesos only; decimals silently ignored (params.ts:99-102) |
| C-PUB-11-11 | Max | — | field | debounced go (:449-464) | Products tab | |
| C-PUB-11-12 | Maximum MOQ | — | select | go({maxMoq}) (:468-476) | Products tab | "MOQ" unexplained, F-PUB-017 |
| C-PUB-11-13 | Clear filters | — | button | clearFilters (:481) | always enabled in sidebar | |
| C-PUB-11-14 | (search box) | Search the marketplace | field (search) | debounced go({q}) (:490-504) | always | placeholder = name |
| C-PUB-11-15 | Sort by | — | select | go({sort}) (:510-525) | always | label associated |
| C-PUB-11-16 | (grid icon) | Grid view | button (aria-pressed) | go({view:"grid"}) (:528-536) | Products tab | |
| C-PUB-11-17 | (list icon) | List view | button (aria-pressed) | go({view:"list"}) (:537-545) | Products tab | |
| C-PUB-11-18 | ProductCard controls (as C-PUB-01-17…20) + Quick view | "Quick view: {title}" | button / dialog-trigger | opens Quick view dialog (product-card.tsx:93-100) | per card | |
| C-PUB-11-19 | SupplierCard controls (as C-PUB-01-11…15) | | | | Suppliers tab | |
| C-PUB-11-20 | Previous / {n} / Next | "Page {n}" for numbers | button | goToPage (:111-149) | > 1 page | navigation implemented as buttons over router.replace; no hrefs |
| C-PUB-11-21 | Clear filters (empty state) | — | button | clearFilters (:604) | empty; disabled when no filter | disabled without explanation, F-PUB-019 |
| C-PUB-11-22 | Create an RFQ | — | link | /buyer/rfqs/new (:607) | empty | F-PUB-005 |
| C-PUB-11-23 | Request quote for this product | — | link | /messages?supplier=…&product=… (:654-659) | Quick view dialog | |
| C-PUB-11-24 | View full details | — | link | /products/{id} (:660-665) | Quick view dialog | |
| C-PUB-11-25 | (dialog close) | (shadcn Dialog default) | button | closes dialog | Quick view dialog | label unclear: from components/ui/dialog, not read |

### S-PUB-12 `/products/[id]` — Product detail
- **Source:** app/(public)/products/[id]/page.tsx, product-actions.tsx, loading.tsx (DetailSkeleton), components/add-to-cart.tsx, lib/actions/orders.ts:36 (`addToCart`)
- **Audience / shell:** everyone; public. Non-approved listings render only for the owner/admin with "Preview: this listing is {status} and is not public yet." (:95-97)
- **Purpose:** listing details, volume pricing, add to cart, request quote, supplier summary, more from supplier, similar listings.
- **Reached from:** every ProductCard, compare, quick view, AI basket, supplier row tiles, sitemap.
- **Data / permission:** `getProduct`, `newestListings`, `searchProducts`, `supplierReviews`, `claimSettings`; cart write is server-side and re-checks MOQ/options/stock (add-to-cart.tsx:15).
- **Variants by state:** signed out: Add to Cart → /login?next={path} (add-to-cart.tsx:55-56). Buying mode: as shown. **Selling mode:** same Add to Cart, "View cart" and "Request a Quote" as a buyer although the header hides Cart (F-PUB-001). **Own listing:** same buy and quote controls (F-PUB-013). **Admin:** same controls; checkout rejects admins (F-PUB-013). AddToCart hidden when not approved or no price (add-to-cart.tsx:25).
- **States present:** loading: loading.tsx / not-found: `notFound()` (:43,71) → app/not-found.tsx / empty sections hidden (:55).
- **Static review:** inspected

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-PUB-12-01 | Home / {top category} / {category} | — | link (breadcrumb) | / and /marketplace?category= (:98-114) | always | |
| C-PUB-12-02 | (heart icon) | Save {title} | button (toggle) | localStorage (product-actions.tsx:15) | always | |
| C-PUB-12-03 | Compare / Added to compare | — | button (aria-pressed) | compare list (product-actions.tsx:16-27) | always | |
| C-PUB-12-04 | Option | — | select | variant (add-to-cart.tsx:66-77) | listing has variants | |
| C-PUB-12-05 | Quantity | — | field (number, numeric, min=MOQ) | hint "Minimum order: {n} {unit}" (add-to-cart.tsx:79-89) | priced, approved | |
| C-PUB-12-06 | Add to Cart | — | submit | `addToCart`; toasts "Added to cart" / "Already in your cart. Cart quantity set to {n}." (add-to-cart.tsx:101) | priced, approved; every signed-in state | F-PUB-001, F-PUB-013 |
| C-PUB-12-07 | View cart | — | link | /buyer/cart (add-to-cart.tsx:104) | same as -06, incl. signed out | F-PUB-001 |
| C-PUB-12-08 | Request a Quote | — | link | /messages?supplier=…&product=… (:189) | always | F-PUB-005 |
| C-PUB-12-09 | {business name} | — | link | /suppliers/{id} (:195) | always | |
| C-PUB-12-10 | Approved supplier | as C-PUB-01-12 | link | /how-we-verify (:198) | supplier approved | |
| C-PUB-12-11 | Report this listing | — | link | /contact?topic=general&reference={uuid} (:209) | always | F-PUB-020 |
| C-PUB-12-12 | ProductCard controls (More From…, Similar Listings) | | | | when present | |

### S-PUB-13 `/requests` — Buyer Requests board
- **Source:** app/(public)/requests/page.tsx, loading.tsx (GridSkeleton), components/board-request-card.tsx, components/respond-button.tsx, components/rfq-attachments.tsx
- **Audience / shell:** everyone; public. Ribbon shows it to signed-out, selling-mode and admin visitors (nav.ts:78); bottom tab in selling mode.
- **Purpose:** public board of open buyer RFQs; suppliers ask to quote.
- **Reached from:** ribbon/bottom tab "Buyer Requests" (nav.ts:69, site-header.tsx:117), footer (:278), RespondButton sign-in return (respond-button.tsx:25), sitemap.
- **Data / permission:** `listBoardRequests`, `hasSupplierAccount` (= session has a supplier row, lib/data/board.ts:63-65); `respondToBoardRequest` decided by the database.
- **Variants:** RespondButton: signed out → "Sign in to quote"; signed in without supplier → "Sell on BUYSON to quote"; supplier already responded → "Open in your invitations"; supplier → "Send a quote".
- **States present:** loading: loading.tsx / empty "No open requests right now." (:36) / error: (public)/error.tsx.
- **Static review:** inspected

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-PUB-13-01 | Post a request | — | link | /buyer/rfqs/new (:29) | always, incl. selling mode | F-PUB-001, F-PUB-005 |
| C-PUB-13-02 | Post a request | — | link | /buyer/rfqs/new (:38) | empty | |
| C-PUB-13-03 | Browse products | — | link | /marketplace (:41) | empty | |
| C-PUB-13-04 | Photo {n} / file names | "Photo {n}" alt | link (new tab) | /rfq-files/{id} (rfq-attachments.tsx:33,77) | request has attachments | S-PUB-25 |
| C-PUB-13-05 | Sign in to quote | — | link | /login?next=/requests (respond-button.tsx:25) | signed out | drops ?page= |
| C-PUB-13-06 | Sell on BUYSON to quote | — | link | /sell (respond-button.tsx:32) | signed in, no supplier (also admins) | leads to F-PUB-002 dead end |
| C-PUB-13-07 | Open in your invitations | — | link | /supplier/rfqs/{id} (respond-button.tsx:39) | supplier, already responded | crosses to selling workspace, named only as "your invitations" |
| C-PUB-13-08 | Send a quote | — | button | `respondToBoardRequest` → toast "Added to your RFQ invitations" → /supplier/rfqs/{id} (respond-button.tsx:45-66) | supplier, not responded | F-PUB-024 |
| C-PUB-13-09 | Previous / Next | — | link | /requests?page=n (board-request-card.tsx:47,54) | > 1 page | |

### S-PUB-14 `/returns` — Returns and Refunds
- **Source:** app/(public)/returns/page.tsx, components/legal-page.tsx
- **Audience / shell:** everyone; LegalPage (draft notice)
- **Purpose:** return classes, report windows (admin settings), process, refunds.
- **Reached from:** footer (site-header.tsx:258), /buyers (:232), how-it-works (:42), how-we-verify (:52), terms (:81), sitemap.
- **States present:** Suspense fallback full-height blank (:142).
- **Static review:** inspected. Copy matches app: "Report a problem" exists (app/(buyer)/buyer/orders/[id]/report-problem.tsx:141); RA number exists (claims pages).

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-PUB-14-01 | Contact us | — | link | /contact?topic=order (returns/page.tsx:71) | always | |

### S-PUB-15 `/sell` — Sell on BUYSON
- **Source:** app/(public)/sell/page.tsx
- **Audience / shell:** everyone; public
- **Purpose:** supplier landing page: steps, benefits, fees (admin settings `fee_*`, `payout_delay_days`, :34-41), requirements, FAQ.
- **Reached from:** mobile menu (site-header.tsx:50), footer (:277), home "Start Selling" (page.tsx:86), about (:63), help (:29), board "Sell on BUYSON to quote" (respond-button.tsx:32), sitemap.
- **States present:** Suspense fallback full-height blank (:72).
- **Static review:** inspected

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-PUB-15-01 | Start Selling | — | link | /register?role=supplier (:61) | always, also signed in | F-PUB-002 |
| C-PUB-15-02 | How It Works | — | link | /how-it-works (:64) | always | the destination describes buying, not selling |
| C-PUB-15-03 | FAQ items (6) | {question} | disclosure (`<details>/<summary>`) | expand (:221-224) | always | |
| C-PUB-15-04 | Create a Supplier Account | — | link | /register?role=supplier (:232) | always | F-PUB-002 |

### S-PUB-16 `/suppliers` — Supplier Directory
- **Source:** app/(public)/suppliers/page.tsx, suppliers-client.tsx, components/supplier-row.tsx, Pagination from marketplace-client.tsx
- **Audience / shell:** everyone; public
- **Purpose:** directory of every approved supplier (client-side filters).
- **Reached from:** ribbon "Suppliers" (nav.ts:67), footer "Find Suppliers", home/buyers "View All", buyer workspace nav "Suppliers" (nav.ts:19), sitemap.
- **Data / permission:** `listSuppliers` (verified only), `getCatalogOverview`.
- **States present:** loading: Suspense GridSkeleton (:14), no loading.tsx / empty: "Published supplier profiles are coming." / filtered-empty: "No suppliers matched your search." (:186-204). Filters are component state, not in the URL (lost on Back).
- **Page title:** metadata "Suppliers", h1 "Supplier Directory".
- **Static review:** inspected

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-PUB-16-01 | (search) placeholder "Search a business, product, city, or capability..." | Search supplier directory | field (search) | filters list (:101-110) | always | |
| C-PUB-16-02 | All categories | Category | select | (:111-124) | always | no visible label |
| C-PUB-16-03 | All business types | Business type | select | (:125-136) | always | no visible label |
| C-PUB-16-04 | All provinces | Province | select | (:137-148) | always | no visible label |
| C-PUB-16-05 | Clear filters | — | button | clearFilters (:162) | any filter set | |
| C-PUB-16-06 | {business name} | — | link | /suppliers/{id} (supplier-row.tsx:25) | per row | |
| C-PUB-16-07 | Approved supplier | as C-PUB-01-12 | link | /how-we-verify (supplier-row.tsx:33) | approved | |
| C-PUB-16-08 | (heart) | Save {business name} | button | (supplier-row.tsx:43) | per row | |
| C-PUB-16-09 | View profile | — | link | /suppliers/{id} (supplier-row.tsx:44) | per row | duplicates -06 (acceptable) |
| C-PUB-16-10 | Request quote | — | link | /messages?supplier={id}&rfq=1 (supplier-row.tsx:50) | per row | |
| C-PUB-16-11 | Message supplier | Message {business name} | button | as C-PUB-01-15 | per row | F-PUB-029 |
| C-PUB-16-12 | {listing tile} | {title} (img alt="") | link | /products/{id} (supplier-row.tsx:83) | up to 4 tiles | |
| C-PUB-16-13 | Previous / {n} / Next | "Page {n}" | button | setPageState (:179-183) | > 1 page | |
| C-PUB-16-14 | Start sourcing | — | link | /register?role=buyer (:198) | empty and filtered-empty, every state | F-PUB-015 |

### S-PUB-17 `/suppliers/[id]` — Supplier storefront
- **Source:** app/(public)/suppliers/[id]/page.tsx, loading.tsx (DetailSkeleton)
- **Audience / shell:** everyone; public. Only `verified` suppliers resolve (lib/data/catalog.ts:336), so the unconditional ApprovedBadge (:75) is correct.
- **Purpose:** supplier profile, listings (paged 20), reviews, business info.
- **Reached from:** every SupplierCard/SupplierRow, product page (:195), compare (:85), sitemap.
- **States present:** loading: loading.tsx / empty "No listings published yet." / "No listings on this page." (:107) / not-found: notFound() (:41,58) / reviews hidden when no rating.
- **Variants:** own storefront and admin see the same "Request a Quote" (F-PUB-013).
- **Static review:** inspected

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-PUB-17-01 | Approved supplier | as C-PUB-01-12 | link | /how-we-verify (:75) | always | |
| C-PUB-17-02 | Request a Quote | — | link | /messages?supplier={id}&rfq=1 (:80) | always | |
| C-PUB-17-03 | Overview | — | link (in-page) | #overview (:87) | always | |
| C-PUB-17-04 | Products & Services | — | link (in-page) | #products (:88) | always | |
| C-PUB-17-05 | Business Info | — | link (in-page) | #info (:89) | always | no link to #reviews |
| C-PUB-17-06 | ProductCard controls | | | | per listing | |
| C-PUB-17-07 | Previous / Next | — | link | ?page=n#products (:112,122) | > 1 page | "Page {n} of {m}" |
| C-PUB-17-08 | (stars) | "{n} out of 5 stars" | img role | — (:140) | per review | date YYYY-MM-DD via `date()` |

### S-PUB-18 `/privacy` — Privacy Policy
- **Source:** app/(public)/privacy/page.tsx, components/legal-page.tsx, lib/site.ts
- **Audience / shell:** everyone; LegalPage with "Draft for legal review. Not yet in effect."
- **Reached from:** footer (site-header.tsx:285), sign-up checkbox (login-client.tsx:174), contact (:42,70), terms (:96), components/account-form.tsx:112, sitemap.
- **Static review:** inspected

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-PUB-18-01 | privacy request form | — | link | /contact?topic=privacy (:35) | always | |
| C-PUB-18-02 | privacy request form | — | link | /contact?topic=privacy (:153) | always | |
| C-PUB-18-03 | privacy.gov.ph | — | external-link | https://privacy.gov.ph, new tab (:156) | always | |

### S-PUB-19 `/terms` — Terms and Conditions
- **Source:** app/(public)/terms/page.tsx, components/legal-page.tsx
- **Audience / shell:** everyone; LegalPage (draft notice)
- **Reached from:** footer (site-header.tsx:286), sign-up checkbox (login-client.tsx:170), help (:31), sitemap.
- **Static review:** inspected. Unexplained term "Tawad" (:41).

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-PUB-19-01 | Returns and refunds policy | — | link | /returns (:81) | always | casing differs from the page title "Returns and Refunds" |
| C-PUB-19-02 | Privacy policy | — | link | /privacy (:96) | always | |
| C-PUB-19-03 | contact page | — | link | /contact (:124) | always | |

### S-PUB-20 `/search` — AI Mode
- **Source:** app/(ai)/layout.tsx (SiteHeader only, no footer/bottom bar), app/(ai)/search/page.tsx, search-client.tsx, actions.ts, components/ai-basket.tsx, components/ai-chat-sidebar.tsx
- **Audience / shell:** everyone; AI layout. Signed-in users get saved chat history (RLS, actions.ts:143-155).
- **Purpose:** describe needs in free text; Gemini splits them; BUYSON prices live listings; add chosen items to cart.
- **Reached from:** ribbon "AI Mode" (nav.ts:64), buyer dashboard (components/buyer-dashboard.tsx:76), buyer RFQ form (app/(buyer)/buyer/rfqs/new/rfq-form.tsx:737). Not in sitemap (fine).
- **Data / permission:** Server Actions validated with Zod (actions.ts:38-47); Gemini call rate-limited by `take_ai_call` (admin settings, :181-188); banned-term filter (:113-117).
- **Variants:** signed out: sidebar "Sign in to save your chats and find them here." + Sign in link. Selling mode/admin: same buying UI incl. "Add {n} items to cart" (F-PUB-001).
- **States present:** loading "Loading chat…", "Loading chats…", "Reading your request…" / empty "No chats yet. Your conversations will appear here." / filtered-empty "No chats match." / error "Something went wrong. Try again." (search-client.tsx:203), AI quota message (actions.ts:76) / no-match "Nothing to buy found in that…" (:87).
- **Static review:** inspected

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-PUB-20-01 | New chat | — | button | router.push("/search") (ai-chat-sidebar.tsx:191-198) | always | |
| C-PUB-20-02 | Sign in | — | link | /login?next=%2Fsearch (ai-chat-sidebar.tsx:146) | signed out | drops current ?q |
| C-PUB-20-03 | Search chats | — | field (search) | filters list (:155-162) | ≥1 chat | aria-label only |
| C-PUB-20-04 | {chat title} | — | button (aria-current) | /search?chat={id} (:106-114) | per chat | |
| C-PUB-20-05 | (trash icon) | Delete chat: {title} | button | confirm phase (:115-126) | per chat | hidden until hover on md+, visible on focus |
| C-PUB-20-06 | Delete / Cancel | — | button | deleteAiChat / back (:79-94) | confirm phase | |
| C-PUB-20-07 | (panel icon) | Open chat history | button (aria-expanded) | opens drawer dialog (:265-277) | below md | |
| C-PUB-20-08 | (x icon) | Close chat history | button | closes drawer, focus returns (:290-298) | drawer open | Escape and backdrop also close |
| C-PUB-20-09 | 4 example prompts | {prompt text} | button | send(text) (search-client.tsx:376-388) | new chat | |
| C-PUB-20-10 | (textarea) | Describe your needs | field | Enter sends, Shift+Enter newline (:426-446) | always | placeholder differs before/after first turn |
| C-PUB-20-11 | (arrow icon) | Send | submit | send(draft) (:447) | disabled while reading or empty | |
| C-PUB-20-12 | Request Quotes | — | link | /buyer/rfqs/new?need={text} (ai-basket.tsx:119-124) | need has no priced match | F-PUB-005 |
| C-PUB-20-13 | See All Results | — | link | /marketplace?q={text} (ai-basket.tsx:125-130) | same | |
| C-PUB-20-14 | Scroll left / Scroll right | — | button | SwipeRow (as C-PUB-01-05/06) | options present | |
| C-PUB-20-15 | {product title} | — | link | /products/{id} (ai-basket.tsx:231) | per option | |
| C-PUB-20-16 | Choose / Chosen ✓ / Unavailable | "…: {title}" | button (aria-pressed) | choose(row, option) (ai-basket.tsx:249-260) | disabled when blocked | |
| C-PUB-20-17 | Choose an option for {title} (sr-only) | — | select | variant (ai-basket.tsx:151-169) | included line with variants | |
| C-PUB-20-18 | Add {n} item(s) to cart | — | button | addToCart per line; signed out → /login?next=… ; toast "Added {n} items to your cart" with action "View cart" → /buyer/cart (ai-basket.tsx:68-99,185) | disabled with 0 chosen / missing option | partial success shows only per-line errors, no summary |

### S-PUB-21 `(public)/error.tsx` — Public error boundary
- **Source:** app/(public)/error.tsx
- **Audience / shell:** any public page that throws; keeps header/footer.
- **Static review:** inspected. Logs to console; Sentry TODO (:10).

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-PUB-21-01 | contact support | — | link | /contact (:17) | always | |
| C-PUB-21-02 | Try again | — | button | reset() (:20) | always | no "Go home" here, unlike root |

### S-PUB-22 `app/error.tsx` and `app/global-error.tsx` — Root error pages
- **Source:** app/error.tsx, app/global-error.tsx
- **Audience / shell:** any route without a closer boundary (root error renders without header); global-error replaces the root layout (`<html lang="en">`, :16).
- **Static review:** inspected

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-PUB-22-01 | Try again | — | button | reset() (error.tsx:21, global-error.tsx:25) | always | |
| C-PUB-22-02 | Go home | — | link | / (error.tsx:22, global-error.tsx:26) | always | "contact BUYSON support" is not a link, F-PUB-021 |

### S-PUB-23 `app/not-found.tsx` — Page not found
- **Source:** app/not-found.tsx, components/common.tsx (EmptyState)
- **Audience / shell:** every notFound(); renders SiteHeader + SiteFooter itself (no bottom bar). No metadata title (falls back to "BUYSON").
- **Static review:** inspected

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-PUB-23-01 | Browse the marketplace | — | link | /marketplace (:14) | always | both buttons primary style |
| C-PUB-23-02 | Go home | — | link | / (:17) | always | |

### S-PUB-24 `/messages` — Messages redirect (route handler)
- **Source:** app/messages/route.ts
- **Behaviour:** signed out → /login?next=/messages{search} (:12). Signed in: admin → /admin/messages; `?c=` → the chat's side; `?supplier=` → always /buyer/messages (:23-25); otherwise the mode cookie's hub. Query preserved.
- **Reached from:** every "Request quote", "Request a Quote", "Request quote for this product" link (supplier-card.tsx:236, supplier-row.tsx:51, products/[id]/page.tsx:90, compare-client.tsx:97, marketplace-client.tsx:655, suppliers/[id]/page.tsx:80).
- **Static review:** inspected. Forcing `/buyer/messages` for `?supplier=` is correct for the action but moves a selling-mode user into the buying workspace (proxy then flips the mode cookie, proxy.ts:43-46). Counted in F-PUB-001.

### S-PUB-25 `/rfq-files/[id]` — RFQ attachment redirect (route handler)
- **Source:** app/rfq-files/[id]/route.ts
- **Behaviour:** UUID check (:12); `rfq_attachment_path` RPC as the caller decides access (:14); signs a 300 s private-bucket URL and 302s (:17-24); every failure → plain-text "Not found" 404 (no page chrome).
- **Reached from:** components/rfq-attachments.tsx:33 (board cards, RFQ views).
- **Static review:** inspected, no issue (plain-text 404 is acceptable for a file link opened in a new tab).

### S-PUB-26 Metadata files — opengraph-image, robots, sitemap
- **Source:** app/opengraph-image.tsx (alt "BUYSON: Philippine B2B marketplace.", tagline "Find verified Philippine suppliers… Request quotes and order in one place."), app/robots.ts (disallows workspaces, auth, /pay, /ship, /api), app/sitemap.ts (11 static pages + suppliers + products).
- **Static review:** inspected. Sitemap omits /about, /help, /how-we-verify, /categories (F-PUB-022). Root metadata title template "%s · BUYSON" (app/layout.tsx:18).

---

## AUTH surfaces

### S-AUTH-01 `/login` — Sign in (default mode)
- **Source:** app/(auth)/layout.tsx (SiteHeader + SiteFooter, robots noindex), app/(auth)/login/page.tsx, login-client.tsx, actions.ts, lib/auth.ts:109-131, lib/next-path.ts:41-49
- **Audience / shell:** signed out; auth layout. Signed-in **active** users are redirected to their last hub before render (page.tsx:10), ignoring `?next=` (F-AUTH-002). Suspended signed-in users see the form.
- **Purpose:** password sign-in; also hosts sign-up (`?new=1`) and forgot (`?forgot=1`) modes.
- **Reached from:** header "Sign in" (site-header.tsx:129), mobile menu, signed-out bottom tabs Messages/Account (site-header.tsx:61-62), proxy redirect (proxy.ts:35-39), requireRole (lib/auth.ts:141), /messages route, MessageSupplierButton, AddToCart, AI basket, RespondButton, register "Sign in" (register/page.tsx:74), sign-out (actions.ts:73), /auth/confirm failures.
- **Data / permission:** sign-in runs in the browser (Supabase per-IP limits, login-client.tsx:18-30), then `finishSignIn` re-checks status and picks the landing page with `landingAfterSignIn` (`safeNextPath(next)` or last hub; admins always /mfa).
- **States present:** pending (button disabled), errors via toast: "Please fix the highlighted fields.", "Confirm your email first…", "Too many attempts…", "Wrong email or password.", suspended; notices `?suspended=1` "This account is suspended. Contact BUYSON support." and `?link=expired` (:119-122); success = redirect + flash "signed_in".
- **Static review:** inspected

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-AUTH-01-01 | Your business email | — | field (email, autocomplete email) | (login-client.tsx:236-241) | always | |
| C-AUTH-01-02 | Password | — | field (password, current-password, maxLength 50) | (:131-133) | always | |
| C-AUTH-01-03 | Forgot password? | — | link | /login?forgot=1 (:134) | always | drops `next`, F-AUTH-001 |
| C-AUTH-01-04 | Sign in | — | submit | signIn → finishSignIn (:137) | disabled while pending | |
| C-AUTH-01-05 | Send the confirmation link again | — | button (type=button) | resendConfirmation; toast "Confirmation link sent" (:140-150) | after "email not confirmed" | |
| C-AUTH-01-06 | Create an account | — | link | /register?next=… (:198) | always | keeps `next` |
| C-AUTH-01-07 | (dev box) "Local test accounts … password Tulay1234 … Mailpit" | — | text | — (:220-228) | NODE_ENV ≠ production | gated, see DEV notes |

### S-AUTH-02 `/login?new=1` — Create account (sign-up mode)
- **Source:** login-client.tsx:152-184, lib/validation/forms.ts (`signUpSchema`)
- **Audience / shell:** signed out (signed-in active users bounce to hub)
- **Purpose:** email/password sign-up; stores role, name, `next` (validated) and terms timestamp in user metadata (:38-42).
- **Reached from:** /register "Create buyer account" / "Create supplier account" (register/page.tsx:38,57).
- **States present:** sent state "Check your email." / "We sent a confirmation link to {email}. Open it to continue." (:103-111); weak password field error; account-enumeration-safe success.
- **Static review:** inspected

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-AUTH-02-01 | Your full name | — | field (autocomplete name) | (:154-156) | always | placeholder "e.g. Alex Reyes" |
| C-AUTH-02-02 | Your business email | — | field (email) | (:157) | always | |
| C-AUTH-02-03 | Password | — | field (new-password) | (:248-250) | always | hint "8 to 50 characters…" is a separate `<p>` not linked, F-AUTH-006 |
| C-AUTH-02-04 | Confirm password | — | field (new-password) | (:252-254) | always | |
| C-AUTH-02-05 | I'm here as a... | — | select: "Buyer: source products" / "Supplier: find customers" | default from `?role=` (:159-164) | always | asked again after /register, F-AUTH-008 |
| C-AUTH-02-06 | I agree to the Terms and the Privacy Policy. | — | checkbox | acceptTerms (:165-180) | always | empty `<Label>` from Field label "" and aria-invalid lands on the wrapper label, F-AUTH-006; agrees to drafts, F-AUTH-009 |
| C-AUTH-02-07 | Terms | — | link (new tab) | /terms (:170) | always | no new-tab cue |
| C-AUTH-02-08 | Privacy Policy | — | link (new tab) | /privacy (:174) | always | |
| C-AUTH-02-09 | Create account | — | submit | signUp (:181) | disabled while pending | header says "Create Account", F-AUTH-007 |
| C-AUTH-02-10 | Sign in ("Already have an account?") | — | link | /login?next=… (:205) | always | |
| C-AUTH-02-11 | Use a different email | — | button | clears sent state (:125) | sent state | |

### S-AUTH-03 `/login?forgot=1` — Reset your password (request)
- **Source:** login-client.tsx:185-191, actions.ts:38-46
- **Audience / shell:** signed out only. A signed-in user sent here (expired reset proof, reset-password/page.tsx:25) is bounced to the hub before the notice shows (F-AUTH-005).
- **States present:** sent "If an account uses this email, we sent a reset link to {email}." (:109); `?link=expired` notice "That link is invalid or has expired. Sign in, or request a new reset link."
- **Static review:** inspected

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-AUTH-03-01 | Your business email | — | field (email) | (:187) | always | |
| C-AUTH-03-02 | Send reset link | — | submit | requestPasswordReset (:188) | disabled while pending | |
| C-AUTH-03-03 | Sign in ("Remembered it?") | — | link | /login?next=… (:205) | always | |
| C-AUTH-03-04 | Use a different email | — | button | (:125) | sent state | |

### S-AUTH-04 `/register` — Join BUYSON (role chooser)
- **Source:** app/(auth)/register/page.tsx
- **Audience / shell:** anyone; no redirect for signed-in users (unlike /login).
- **Purpose:** choose buyer or supplier, then the sign-up form.
- **Reached from:** header "Create Account" (site-header.tsx:132), login "Create an account" (login-client.tsx:198), /sell (:61,232), how-it-works (:50), suppliers empty state (:199).
- **States present:** `?role=` highlights a card and orders it first (:29,71); `?next=` validated (:28).
- **Static review:** inspected

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-AUTH-04-01 | Create buyer account | — | link | /login?new=1&role=buyer[&next] (:38) | always | signed-in users bounce to their hub, F-PUB-002 |
| C-AUTH-04-02 | Create supplier account | — | link | /login?new=1&role=supplier[&next] (:57) | always | same |
| C-AUTH-04-03 | Sign in | — | link | /login (:74) | always | drops the validated `next`, F-AUTH-001 |

Notice copy: "One account can buy and sell. Start as either; you can switch any time from your hub." (:78) — "hub" jargon, F-PUB-027.

### S-AUTH-05 `/mfa` — Two-step verification
- **Source:** app/(auth)/mfa/page.tsx, mfa-client.tsx, actions.ts
- **Audience / shell:** signed in; mandatory for admins each session (lib/auth.ts:129,145); optional enrolment for other accounts (required before an admin role can be granted, actions.ts:11-15). Signed out → /login (page.tsx:25, no `next`). aal2 → last hub (:26).
- **Reached from:** redirects only (lib/auth.ts:129,145; login/actions.ts:65). No link in any account page (grep) — non-admin enrolment is unlinked.
- **States present:** no factor: description + "Set up authenticator app"; enrolment: QR + secret; factor: code form. Errors via toast ("That code is wrong or has expired.", ADMIN_WITHOUT_FACTOR, "Could not start authenticator setup. Try again.").
- **Static review:** inspected

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-AUTH-05-01 | Set up authenticator app | — | button | enrollTotp (mfa-client.tsx:44-48) | no factor yet | always fails for an admin without a factor, F-AUTH-004 |
| C-AUTH-05-02 | (QR image) | Authenticator QR code | img | — (:52) | enrolment started | |
| C-AUTH-05-03 | Six-digit code | — | field (inputMode numeric, one-time-code, maxLength 6) | (:60-70) | factor exists or enrolling | |
| C-AUTH-05-04 | Verify and continue | — | submit | verifyTotp → lastHomeFor (:71) | disabled while pending | lands on hub home, not the original page, F-AUTH-003 |

No sign-out or "use another account" control on this page (F-AUTH-004).

### S-AUTH-06 `/reset-password` — Set a new password
- **Source:** app/(auth)/reset-password/page.tsx, reset-password-form.tsx, login/actions.ts:48-66
- **Audience / shell:** signed in **and** holding the 15-minute signed reset proof cookie (page.tsx:25); otherwise → /login?forgot=1&link=expired.
- **Reached from:** /auth/confirm recovery POST (app/auth/confirm/route.ts:56).
- **States present:** errors "Your reset link has expired. Request a new one.", "Use a password you haven't used here before.", weak password; success redirect (admins → /mfa) + flash "password_updated".
- **Static review:** inspected

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-AUTH-06-01 | Password | — | field (new-password) | NewPasswordFields | always | hint not linked, F-AUTH-006 |
| C-AUTH-06-02 | Confirm password | — | field | | always | |
| C-AUTH-06-03 | Save new password | — | submit | updatePassword (reset-password-form.tsx:21) | disabled while pending | |

### S-AUTH-07 `/auth/continue` — Email link landing
- **Source:** app/(auth)/auth/continue/page.tsx; linked from supabase/templates/confirm-email.html:3 and reset-password.html:3, and from GET /auth/confirm (route.ts:18-20).
- **Purpose:** one click POST so mail scanners don't consume the token.
- **Variants:** `type=recovery` → "Reset your password." / "Continue to choose a new password." / button "Continue"; anything else → "Confirm your email." / "One click and your BUYSON account is ready." / "Confirm my email". Missing or bad token still shows the button; the POST then returns /login?link=expired.
- **Static review:** inspected

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-AUTH-07-01 | Confirm my email / Continue | — | submit (native form POST) | /auth/confirm (:33-38) | always | no double-submit guard (native form); a second POST of a used token lands on ?link=expired |

### S-AUTH-08 `/auth/confirm` — Token verification (route handler)
- **Source:** app/auth/confirm/route.ts (+ route.test.ts)
- **Behaviour:** GET forwards to /auth/continue (:18-20). POST requires same-site Origin (:23-36), verifies OTP; failure → /login?link=expired; suspended → /login?suspended=1; email → `landingAfterSignIn` (validated `next` from sign-up metadata) + flash "confirmed"; recovery → /reset-password with a 15-minute httpOnly signed cookie. Relative Location headers (:15).
- **Static review:** inspected, no issue.

### S-AUTH-09 `proxy.ts` — Signed-out redirects and return destinations
- **Source:** proxy.ts, lib/next-path.ts, lib/mode.ts, lib/auth.ts:119-149
- **Behaviour:** only `/buyer*`, `/supplier*`, `/admin*` are gated (proxy.ts:9,33); signed out → 307 /login?next={path+search}, refreshed cookies copied. `next` is not validated in the proxy but every consumer runs `safeNextPath` (rejects non-`/`, `//`, backslash, control chars, >512 chars, dot-segment tricks, and `/login` / `/mfa` targets; lib/next-path.ts:41-49). Loops: none found — /login is never gated by the proxy; /login and /mfa can't be a `next`; requireRole sends suspended users to /login?suspended=1 which renders (no redirect back). `PATH_HEADER` is overwritten by the proxy (:13). Mode cookie is set on real (non-prefetch) hub visits (:43-46).
- **Gaps (findings):** admin `next` is always dropped (F-AUTH-003); signed-in visitors to /login ignore `next` (F-AUTH-002); `/register`, `/reset-password`, `/auth/continue` are accepted as `next` targets (harmless: each either renders or redirects once; not logged as a finding).
- **Static review:** inspected

### S-AUTH-10 Auth layout
- **Source:** app/(auth)/layout.tsx — SiteHeader + SiteFooter, `robots: { index: false }`. Header on auth pages shows the full ribbon and "Sign in"/"Create Account" buttons beside the sign-in form. No controls of its own.
- **Static review:** inspected, no issue.

---

## DEV surfaces

### S-DEV-01 `/pay/fake/[ref]` — Test payment page
- **Source:** app/pay/fake/[ref]/page.tsx, pay-buttons.tsx, lib/actions/orders.ts:354 (`simulateFakePayment`), lib/payments/index.ts:9-15, lib/env.ts:7-11
- **Audience / shell:** root layout only (no site header/footer). Who can reach it: the payment's buyer (RLS on `getPaymentByRef`; anyone else gets notFound, :26-27). Reached from the fake provider's `redirectUrl` `/pay/fake/{ref}` at checkout (lib/payments/fake.ts:38,41). Not in robots-allowed paths (/pay disallowed).
- **Production gating:** the page itself does not check the provider; the fake provider cannot be selected in production (`assertFakesAllowed` throws unless NODE_ENV≠production or VERCEL_ENV=preview), so no `fake_` refs are created there, and `simulateFakePayment` would throw. Indirect gating only (F-DEV-001).
- **States present:** status pill; non-pending → "Back to my orders"; errors via toast (`useServerAction`).
- **Static review:** inspected

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-DEV-01-01 | Pay now (simulate success) | — | button | simulateFakePayment(ref,"paid") → toast "Payment recorded" → /buyer/orders (pay-buttons.tsx:108) | status pending | |
| C-DEV-01-02 | Simulate a failed payment | — | button | simulateFakePayment(ref,"failed") → toast "Failed payment recorded" → /buyer/orders (:111) | status pending | |
| C-DEV-01-03 | Back to my orders | — | link | /buyer/orders (page.tsx:86) | status not pending | |

### S-DEV-02 `/ship/fake/[ref]` — Test courier page
- **Source:** app/ship/fake/[ref]/page.tsx, courier-buttons.tsx, lib/actions/delivery.ts:256 (`simulateTracking`), lib/auth.ts:89-98 (`canPlayCourier`)
- **Audience / shell:** root layout only. Who can reach it: the order's supplier or an admin with `support` (page.tsx:148); buyers and others get notFound. Linked from app/(supplier)/supplier/orders/[id]/fulfilment-actions.tsx:104.
- **Production gating:** same indirect gating as S-DEV-01 (`getCourier()` throws for "fake" in production; page renders only for existing `carrier = 'fake'` shipments).
- **Static review:** inspected

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-DEV-02-01 | Picked up | — | button | simulateTracking(ref,"picked_up") (courier-buttons.tsx:195-207) | not delivered/returned | all steps enabled in any order |
| C-DEV-02-02 | In transit | — | button | "in_transit" | same | |
| C-DEV-02-03 | Out for delivery | — | button | "out_for_delivery" | same | |
| C-DEV-02-04 | Delivered | — | button | "delivered" | same | |
| C-DEV-02-05 | Failed attempt | — | button | "failed_attempt" | same | |
| C-DEV-02-06 | Returned to sender | — | button | window.confirm then "returned" (:201) | same | |

### S-DEV-03 `/ship/waybills` — Printable waybills
- **Source:** app/ship/waybills/page.tsx
- **Audience / shell:** root layout only; supplier accounts (`mySupplierId`, :30). Orders filtered to the caller's own sales with a non-manual shipment (:34-36); otherwise notFound. Not a fake page: works for any booked courier; **not** gated off in production (correctly). robots noindex.
- **Reached from:** app/(supplier)/supplier/orders/bulk-book.tsx:43, app/(supplier)/supplier/orders/[id]/fulfilment-actions.tsx:100 (new tab).
- **Controls:** none (print via browser; copy "Print on A6 labels (File, Print)."). QR/Code128 SVGs are injected via `dangerouslySetInnerHTML` from `waybillCodes` (server-generated). Footer line "COD: collect ₱…" or "PREPAID: do not collect cash" (:101).
- **Static review:** inspected, no issue.

---

## Findings

| ID | Where (surface / control, file:line) | Role / state / viewport | Expected | Actual | Impact | P | Disposition (proposed) | Status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| F-PUB-001 | Public pages linking into the buyer workspace: C-PUB-12-06/07 (components/add-to-cart.tsx:101-106), C-PUB-12-08, C-PUB-11-02 (marketplace-client.tsx:321), C-PUB-11-22, C-PUB-13-01/02 (requests/page.tsx:29,38), C-PUB-20-18 (ai-basket.tsx:94-95,185), C-PUB-02-10 footer "Order Tracking" (site-header.tsx:260), help tiles (help/page.tsx:20-21), every "Request quote" → /messages?supplier= (app/messages/route.ts:23-25); admin: ribbon "Post a Request", bottom "Post Request", footer "Supplier Hub"/"Order Tracking", Add to Cart | selling mode and admin, all viewports | Selling mode keeps no buying control (the header already hides Cart and Post a Request for this reason, site-header.tsx:111,170); any crossing is the labelled workspace switch. Admins are not offered controls they cannot use. | A selling-mode user still sees Add to Cart, View cart, Request a Quote, Request Quotations, "Post a request" (on the board the selling ribbon points to), "Order Tracking" and AI "Add … to cart". Following any of them lands in /buyer/* and the proxy silently flips the mode cookie to buying (proxy.ts:43-46). Admins following buyer/supplier links are silently redirected to /admin (lib/auth.ts:144). | Workspace confusion; seller ends up in the buying hub without being told. | P1 | gate (hide or label as "Switch to buying") | confirmed issue |
| F-PUB-002 | C-PUB-15-01/04 (sell/page.tsx:61,232), C-PUB-09-03 (how-it-works/page.tsx:50), C-PUB-13-06 (respond-button.tsx:32 → /sell), C-AUTH-04-01/02 (register/page.tsx:38,57), login Gate (login/page.tsx:10) | signed-in buyer (one account buys and sells) | A signed-in buyer who clicks "Start Selling" / "Create a Supplier Account" / "Become a supplier" / "Sell on BUYSON to quote" reaches supplier onboarding (/supplier). | They go to /register?role=supplier; its "Create supplier account" goes to /login?new=1, whose Gate redirects an active session to the last hub (/buyer). The user is returned to the buyer hub with no explanation; /register itself never notices the session. | Blocked essential task (start selling) from every public entry point. | P1 | repair (route signed-in users to /supplier) | confirmed issue |
| F-PUB-003 | C-PUB-01-07, page.tsx:46-70,164,192,196,201,230 | all visitors; 4 slots signed out, 6 signed in | No dummy content; promotions only once the admin promotions table exists (the page's own HomeCarousel comment, home-carousel.tsx:1-2, says "no banners rather than invented campaigns"). | Up to six dashed "Ad / Your Ad Here / Advertise to businesses actively sourcing. Contact us." boxes, including one stretched to fill the sidebar height (:196). They link to /contact, which has no advertising topic (forms.ts:395-405). Signed-in users get more ads, replacing the join cards. | Looks unfinished; dominates the first screen. | P2 | remove (or gate until real campaigns) — needs owner decision | confirmed issue |
| F-PUB-004 | Home headings: "Popular searches"/"Popular search" (page.tsx:17-28,167,175), "Recommended for Your Business" (:234), "Featured Suppliers" (:207, also buyers/page.tsx:138) | all | Labels describe what is shown. | "Popular search" tiles are a hardcoded list (comment: "curated… move to… search analytics once BUYSON records what buyers search for"); "Recommended for Your Business" is the 60 newest products for everyone; "Featured Suppliers" is the first four by newest listing / business type, not curated. | Fabricated popularity and personalisation claims. | P2 | clarify (e.g. "Search ideas", "New Listings", "Suppliers") — needs owner decision | confirmed issue |
| F-PUB-005 | RFQ entry points: ribbon "Post a Request" (nav.ts:68), bottom "Post Request" (site-header.tsx:118), /buyers "Post a Request for Quotation" (buyers/page.tsx:84,203), /requests "Post a request" (:30,39), help "Post a request for quotation" (help/page.tsx:20), marketplace "Request Quotations" (:322) and "Create an RFQ" (:608) with body "submit a new sourcing request" (:600), AI "Request Quotes" (ai-basket.tsx:123) — all → /buyer/rfqs/new; vs "Request quote" (supplier-card.tsx:239, supplier-row.tsx:54), "Request a Quote" (products/[id]/page.tsx:190, suppliers/[id]/page.tsx:81, compare-client.tsx:98), "Request quote for this product" (marketplace-client.tsx:658) — all → a chat with one supplier | all | One name per action, and different names for "post a request to many suppliers" and "ask this supplier for a quote". | Nine label variants and two casings for two different actions; near-identical labels ("Request Quotations" vs "Request a Quote") lead to different places (public RFQ form vs private chat). "RFQ" is used without explanation. | Users cannot predict where a quote button goes. | P2 | consolidate | confirmed issue |
| F-PUB-006 | S-PUB-07, contact/page.tsx:16,23-28,37-38; lib/site.ts:51-60 | all | Contact details shown, or the empty box hidden. Service-time promises confirmed by the owner. | With today's placeholder SITE values, the "Customer support" card shows only its heading (every Row hidden by `isSet`); the DPO card shows no name or email. Copy promises "We reply by email within 2 business days" and DPO "within 15 working days" (hardcoded). | Empty box; promises with no stated contact behind them. | P2 | repair (hide empty card) + owner decision on response times and support email (open item in CLAUDE.md) | confirmed issue |
| F-PUB-007 | S-PUB-18, privacy/page.tsx:32-36, 153-154 | all (placeholder SITE values) | Grammatical sentences whether or not the DPO is set. | Renders "Our Data Protection Officer (DPO). Contact the DPO, or through our privacy request form." (fragment) and "…privacy request form . We will verify…" (stray space before the period, `{" "}` then a false expression). | Legal text looks broken. | P2 | repair | confirmed issue |
| F-PUB-008 | S-PUB-18, privacy/page.tsx:100-104, 127, 159-163 | all | Privacy notice matches what the product does. | (a) Processors list omits Google Gemini, which receives AI Mode text (app/(ai)/search/actions.ts:57-71). (b) "We use only essential cookies that keep you signed in and protect your session" — the site also sets a one-year `tulay_mode` preference cookie (proxy.ts:45) and keeps saved/compare lists in browser storage. (c) "Multi-factor authentication… for suppliers changing payout accounts" — no supplier payout MFA check was found in lib/actions or migrations (only admin sub-role MFA checks). | Inaccurate legal statements. | P2 | clarify — needs owner/legal decision | confirmed issue ((c) needs confirmation by the SEL agent) |
| F-PUB-009 | S-PUB-10, how-we-verify/page.tsx:34 | all | Trust statement matches behaviour. | "Every product listing is also reviewed by BUYSON before it appears on the marketplace." Since 2ad71ef (owner decision 2026-12-08) a verified supplier's edits to a live listing (details, options, images) go live at once with no second review. | Overstated review claim. | P2 | clarify | confirmed issue |
| F-PUB-010 | S-PUB-16 notice suppliers-client.tsx:207-211 vs S-PUB-10 how-we-verify/page.tsx:17-19, S-PUB-17 notice suppliers/[id]/page.tsx:165-168 | all | One consistent statement of what approval means. | Directory: "BUYSON does not guarantee the supplier's identity…"; How We Verify: staff reviewed registration documents and "It tells you the business is registered." | Contradictory trust claims on adjacent pages. | P2 | consolidate | confirmed issue |
| F-PUB-011 | S-PUB-12, products/[id]/page.tsx:20-24,31-38,151-153 | all | Buyer-facing return copy without internal terms, consistent with /returns. | Standard: "report issues within the admin-set window after delivery" ("admin-set" is internal), followed by a second line with the real days. Final sale: "no returns except items not as described" and, below it, "Final sale: report transit damage within {n} days"; /returns says final sale is "Not returnable, except where the law gives you a remedy for defective goods." | Jargon and three different final-sale promises. | P2 | repair (one line per class, settings-driven) | confirmed issue |
| F-PUB-012 | S-PUB-12, products/[id]/page.tsx:169-171 next to Add to Cart (:187); quick view notice marketplace-client.tsx:652 | all | Price copy matches the purchase path. | "Indicative price. Final price comes in the supplier's quote." sits beside Add to Cart, which buys at the listed (tiered) price. The quick view says "Buy at listed prices, or request a quote for custom terms." but offers no buy control. | Buyer unsure whether the listed price is binding. | P2 | clarify | confirmed issue |
| F-PUB-013 | S-PUB-12 C-PUB-12-06/08, S-PUB-17 C-PUB-17-02, SupplierCard/Row quote and message controls | signed-in seller on own listing/storefront; admin | Own listing/storefront and admin views do not offer buy/quote/message actions that cannot succeed. | Owner sees Add to Cart (cart insert succeeds; checkout later raises "You cannot buy your own listing", supabase/migrations/20261112113125_money.sql:452) and Request a Quote (chat panel toast "This is your own business.", components/chat-panel.tsx:366). Admins see Add to Cart (checkout raises "Admin accounts cannot buy", money.sql:418). | Dead-end actions discovered late. | P2 | gate | confirmed issue |
| F-PUB-014 | S-PUB-06 compare-client.tsx:43-45,61,109-114; compare-tray.tsx:17-22 | all | A failed load says so; Compare offered once 2 items are chosen. | A failed `fetchCompareProducts` leaves `picked` empty and shows "Pick at least 2 products to compare." The tray's "Compare" link is active with 1 item and leads to that same message. | Error hidden as empty state. | P2 | repair | confirmed issue |
| F-PUB-015 | S-PUB-16 suppliers-client.tsx:186-204 | all, esp. signed in | Empty-state action fits the state. | Both empty states (no suppliers, and "No suppliers matched your search.") offer "Start sourcing" → /register?role=buyer, even to signed-in users. Help text says "Try a broader search or all regions." but the filter is "All provinces". Filters are not kept in the URL (Back loses them, unlike /marketplace). | Wrong destination; inconsistent label. | P2 | repair | confirmed issue |
| F-PUB-016 | "{n} days": compare-client.tsx:77, marketplace-client.tsx:649, products/[id]/page.tsx:150, suppliers/[id]/page.tsx:161, supplier-row.tsx:69; "{n} yrs in business": supplier-card.tsx:222, supplier-row.tsx:36, products/[id]/page.tsx:205 | all | Correct singular. | "1 days", "1 yrs in business". | Minor wording. | P3 | repair | confirmed issue |
| F-PUB-017 | Price-unknown and MOQ wording: "Ask for price" (product-card.tsx:72, products/[id]/page.tsx:161, compare-client.tsx:74), "Ask supplier" (marketplace-client.tsx:645), "Price on request" (ai-basket.tsx:240, supplier-row.tsx:102, add-to-cart.tsx:94), "Quote only" (products/[id]/page.tsx:179); "Min. order" / "Minimum order" / "MOQ from" / "Typical MOQ" / "Maximum MOQ"; "Lead time" / "Lead days"; "Returns" / "Return class" | all | One term per concept. | Four phrasings for "no listed price"; MOQ shown under five labels, "MOQ" unexplained in filters; quick view uses "Lead days" and "Return class". | Inconsistent copy. | P3 | consolidate | confirmed issue |
| F-PUB-018 | Title Case CTAs/headings per style guide: about "Browse products", "Contact us", h2 "Launch focus", "How it works" (about/page.tsx:31,47,61,67); how-it-works "Explore products", "Become a supplier", step h2s (:33,48,51); help "Contact us", topic titles (:19-31,67); not-found "Browse the marketplace", "Go home", "Page not found"; categories crumb "All categories" vs h1 "All Categories" (:23,25); /requests "Post a request", eyebrow "Buyer requests" (:25,30); suppliers "Start sourcing" (:202); contact "Send message"; compare "Request a Quote" vs card "Request quote" | all | Title Case for headings and primary CTAs (docs/style-guide.md:7-12). | Mixed Title Case and sentence case within the same family of pages. | Inconsistent. | P3 | repair | confirmed issue |
| F-PUB-019 | S-PUB-11 marketplace-client.tsx:329,595-611 | all | Empty-state text matches cause; disabled control explained; tab label accurate. | "Nothing matches those filters yet." appears with no filters (search-only or empty catalog) and the empty-state "Clear filters" is then disabled with no explanation; tab "Products ({n})" counts services too. | Misleading state. | P3 | clarify | confirmed issue |
| F-PUB-020 | C-PUB-12-11 products/[id]/page.tsx:209; contact-form.tsx:49-50 | all | A report topic and a readable reference. | "Report this listing" opens the form on "General question" with the product UUID in a field whose placeholder is "e.g. RFQ-2026-0001". | Reports hard to triage. | P3 | repair | confirmed issue |
| F-PUB-021 | app/error.tsx:17, app/global-error.tsx:16,21, app/not-found.tsx (no metadata), app/(public)/error.tsx (no Go home) | all | Consistent recovery: support link, page title, lang. | Root errors say "contact BUYSON support" without a link (the public one links /contact); global-error uses `lang="en"` (root is "en-PH"); not-found has no title (tab reads "BUYSON"); public error has no "Go home". | Minor recovery gaps. | P3 | repair | confirmed issue |
| F-PUB-022 | app/sitemap.ts:5 | crawlers | Public content pages listed. | /about, /help, /how-we-verify, /categories missing. | SEO only. | P3 | repair | confirmed issue |
| F-PUB-023 | app/(public)/home-carousel.tsx:1-5 | — | No dead code. | `HomeCarousel` returns null and is imported nowhere. | Clutter. | P3 | remove | confirmed issue |
| F-PUB-024 | C-PUB-13-08 respond-button.tsx:55-56,65; requests/page.tsx:27 | supplier | Button says what happens. | "Send a quote" only adds the request to "your RFQ invitations" and navigates to /supplier/rfqs/{id}; the quote is written later. Page copy says suppliers "can ask to quote". | Verb overpromises; moves workspace. | P2 | clarify (e.g. "Quote on This Request") | confirmed issue |
| F-PUB-025 | S-PUB-04 buyers/page.tsx:118 | all | Only categories with listings (as on home, page.tsx:147, and /categories). | "Featured Categories" lists every top category (`LAUNCH_CATEGORIES`, lib/categories.ts:61), including empty ones. | Leads to empty results. | P3 | repair | confirmed issue |
| F-PUB-026 | /buyers (:49,53), /sell (:58,96,112-114,133), /help (:27), /how-it-works (:12-13), opengraph-image.tsx:31 | all | Capability claims match what is live. | Copy presents PayMongo methods, Lalamove tracking "from pickup to handover" and "Reliable Payouts" as working; the app runs fake providers until the business permit (owner memory: integrations wait for permit). | Possible overpromise once public. | P3 | clarify — needs owner decision | confirmed issue |
| F-PUB-027 | Naming: footer "Supplier Hub" (site-header.tsx:279), register notice "switch any time from your hub" (register/page.tsx:78); "Buyer Requests" names both /requests (nav.ts:69) and /supplier/requests (nav.ts:28); bottom "Post Request" vs ribbon "Post a Request" | all | One name per place; no internal "hub". | "Hub" is internal vocabulary; one label for two different pages; two forms of the same nav label. | Comprehension. | P3 | consolidate | confirmed issue |
| F-PUB-028 | C-PUB-07-06 contact-form.tsx:70; lib/validation/forms.ts:412 | all | Error text names the same document as the label. | Label "privacy policy", error "Please confirm you have read the privacy notice"; no required marker on any contact field. | Minor. | P3 | repair | confirmed issue |
| F-PUB-029 | C-PUB-01-15 / C-PUB-16-11, components/message-supplier-button.tsx:59,74 (shared; consumers: SupplierCard, SupplierRow) | screen-reader / voice users | Accessible name contains the visible label (WCAG 2.5.3). | Visible "Message supplier", name "Message {business name}". | Voice command "click Message supplier" may fail. | P3 | repair (e.g. "Message supplier: {name}") | confirmed issue |
| F-AUTH-001 | C-PUB-02-02/03 site-header.tsx:129,132; C-AUTH-01-03 login-client.tsx:134; C-AUTH-04-03 register/page.tsx:74; C-PUB-13-05 respond-button.tsx:25; mfa/page.tsx:25 | signed out | Sign-in entry points keep the page the visitor was on. | Header "Sign in"/"Create Account" carry no `next`; "Forgot password?" and register's "Sign in" drop an existing `next` (register even computes `keepNext`, :28, then omits it); board sign-in drops `?page=`. | Visitor lands on the hub home instead of the product they were viewing. | P2 | repair | confirmed issue |
| F-AUTH-002 | login/page.tsx:10; message-supplier-button.tsx:68-70; site-header.tsx:89-94 | signed in (esp. admin) | A signed-in user sent to /login?next=X goes to X (or is told why not). | Gate redirects every active session to `lastHomeFor(role)` and ignores `next`. Admin headers have no MessagesMenu, so "Message supplier" falls through to /login?next=… and the admin lands on /admin. | Silent wrong destination. | P2 | repair | confirmed issue |
| F-AUTH-003 | lib/auth.ts:129,145; mfa/actions.ts:46 | admin | Deep link (e.g. /admin/orders/123 from an email) survives sign-in and MFA. | `landingAfterSignIn` returns "/mfa" without `next`; requireRole sends aal1 admins to "/mfa" without `next`; verifyTotp redirects to /admin. | Admin loses the target page every session. | P2 | repair | confirmed issue |
| F-AUTH-004 | S-AUTH-05 mfa-client.tsx:44-48; mfa/actions.ts:24 | admin without a verified factor | No control that can never succeed; a way out (sign out / other account). | "Set up authenticator app" is shown and always fails with the toast "Admin accounts must have two-step verification set up before they get the admin role…"; the page has no sign-out link. Non-admin enrolment (needed before an admin grant) is reachable only by typing /mfa. | Stuck admin; unlinked staff onboarding step. | P2 | repair | confirmed issue |
| F-AUTH-005 | reset-password/page.tsx:25 → login/page.tsx:10 | signed in after a recovery link, proof expired (15 min) | "That link is invalid or has expired…" on the forgot form. | The recovery link already signed the user in; the redirect to /login?forgot=1&link=expired is bounced by the Gate to the hub, so the notice never appears and the user is signed in without having reset. | Confusing recovery. | P2 | repair | confirmed issue |
| F-AUTH-006 | login-client.tsx:165-180, 248-251 | screen-reader users | Hint and errors programmatically tied to the control; no empty labels. | Password rule "8 to 50 characters…" is a sibling `<p>`, not Field `hint` (not in aria-describedby). Terms checkbox: Field label "" renders an empty `<label for="acceptTerms">`, and Field's aria-invalid/aria-describedby are cloned onto the wrapping `<label>`, not the checkbox. Terms/Privacy links open new tabs without a cue. | Errors/hints not announced. | P3 | repair | confirmed issue |
| F-AUTH-007 | login-client.tsx:54-58,103,181; reset-password-form.tsx:15; auth/continue/page.tsx:27; mfa-client.tsx:36 vs mfa/page.tsx:7; metadata titles | all | Title Case headings without trailing periods; one form per label. | H1s "Welcome back.", "Let's get you growing.", "Reset your password.", "Check your email.", "Set a new password.", "Confirm your email."; button "Create account" vs header "Create Account"; card "Two-step verification" vs title "Two-Step Verification". | Inconsistent. | P3 | repair | confirmed issue |
| F-AUTH-008 | login-client.tsx:159-164, 213-217; register/page.tsx | sign-up | Ask once; plain words. | Role chosen on /register is asked again ("I'm here as a..."); the sign-in card footer on all three modes says "Suppliers must pass review before receiving RFQ invitations." (jargon, unrelated to signing in). | Minor friction. | P3 | consolidate | confirmed issue |
| F-AUTH-009 | C-AUTH-02-06 login-client.tsx:165-180; components/legal-page.tsx:13; lib/site.ts:62 | sign-up | Users agree to terms that are in effect. | Sign-up requires agreeing to Terms and Privacy Policy pages that each state "Draft for legal review. Not yet in effect." | Legal ambiguity. | P2 | needs owner decision | confirmed issue |
| F-AUTH-010 | login-client.tsx:119; login/actions.ts:14; lib/auth.ts:143 | suspended, still signed in | Notice links to support; signed-in-but-suspended header does not offer hub links that bounce back. | "This account is suspended. Contact BUYSON support." has no link; header Account/Messages icons send the user back to /login?suspended=1. | Minor dead end. | P3 | repair | confirmed issue |
| F-DEV-001 | S-DEV-01/02 page files (no provider check); lib/env.ts:7-11 | production | Fake pages refuse to render outside dev/preview. | Gating is indirect: pages render if a `fake_` payment / `fake` shipment row exists; buttons then throw (`assertFakesAllowed`) and the user sees the generic "Could not reach the server…" toast. Today no such rows can be created in production, so impact is theoretical. | Defence in depth only. | P3 | gate (notFound when provider ≠ fake) | confirmed issue |
| F-DEV-002 | pay/fake/[ref]/page.tsx:46-47,70-75 | dev/preview tester | Shared formatters and current business rules. | Method shown raw lower case via `label()` (e.g. "qrph"); "Expires" uses a hand-rolled `toLocaleString("en-PH", dateStyle medium)` instead of `dateTime()`; downpayment copy still offers "rest due on delivery" (COD is off). Courier page shows "COD to collect". | Test page differs from real UI. | P3 | repair | confirmed issue |

**Counts.** Surfaces: 39 (PUB 26, AUTH 10, DEV 3). Controls: 226 table rows (C-IDs). Findings: 41 — P0 0, P1 2, P2 20, P3 19.

## Terminology seen

| Concept | Exact words used | Where (file:line) |
| --- | --- | --- |
| Workspaces | "Account" (header icon), "Supplier Hub", "hub" ("switch any time from your hub"), "Business Profile"/"Company Profile" (workspace nav), "Order Tracking" | site-header.tsx:103,279,260; register/page.tsx:78; nav.ts:11,25 |
| Buying / selling mode | not shown to users on public pages (cookie only) | lib/mode.ts:7 |
| Seller | "Supplier", "supplier", "Sell on BUYSON", "Become a supplier", "Create a Supplier Account", "Supplier: find customers", "seller" (not seen in UI) | sell/page.tsx:62,233; how-it-works:51; login-client.tsx:162 |
| Supplier status | "Approved supplier" (DB `verified`) | supplier-card.tsx:152 |
| Business type | Manufacturer, Supplier, Wholesaler, Distributor, Service provider | supplier-card.tsx:129-135 |
| Buyer | "Buyer", "For Buyers", "Why Buy on BUYSON", "Buyer: source products" | site-header.tsx:49,268; login-client.tsx:161 |
| Request (to many suppliers) | "Post a Request", "Post Request", "Post a request", "Post a Request for Quotation", "Post a request for quotation", "Request Quotations", "Create an RFQ", "sourcing request", "Request Quotes", "requests for quotation", "RFQ", "Buyer Requests", "What buyers need", "RFQ invitations", "My RFQs", "New Request" | nav.ts:68-69; site-header.tsx:118; requests/page.tsx:25-30; buyers/page.tsx:84; help:20; marketplace-client.tsx:322,600,608; ai-basket.tsx:123; nav.ts:12,18,27 |
| Quote (from one supplier) | "Request quote", "Request a Quote", "Request quote for this product", "Send a quote", "Sign in to quote", "quotation", "quote", "Compare Quotes", "offers", "Tawad" | supplier-card.tsx:239; products/[id]:190; marketplace-client.tsx:658; respond-button.tsx:26,65; buyers:42; terms:36,41 |
| Order / purchase | "order", "Orders and tracking", "Order Tracking", "Back to my orders", "Receive Orders and Quotes" | help:21; site-header.tsx:260; pay/fake:87; sell:92 |
| Claim / return / refund | "Returns and Refunds", "Returns and refunds", "Report a problem", "claim", "dispute", "Return Authorization number", "Returns" | site-header.tsx:258; returns:184-187; buyers:181,219 |
| Payout | "payouts are released {n} days after delivery", "Reliable Payouts", "Get Paid" | sell/page.tsx:94-96,112-114 |
| Cart | "Cart", "Add to Cart", "View cart", "Add {n} items to cart", "Added to cart" | site-header.tsx:153; add-to-cart.tsx:53,102,105; ai-basket.tsx:94,186 |
| Messages | "Messages", "Message supplier", "chat", "New chat", "Chat history" | site-header.tsx:75; message-supplier-button.tsx:74; ai-chat-sidebar.tsx:197,253 |
| Notifications | not present on PUB/AUTH surfaces | — |
| Account / profile | "Account", "My Account" (workspace nav), "Create Account", "Create an account", "Create account", "Join BUYSON" | site-header.tsx:66,76; login-client.tsx:182,199; register:66 |
| Storefront | "profile", "View profile", "Supplier Directory", "Products & Services", "Business Info", "Registered name" | supplier-row.tsx:48; suppliers-client.tsx:93; suppliers/[id]:88-95 |
| Listing | "listing", "Products", "Services", "Marketplace", "All Products", "Explore Products", "Browse products", "Explore products" | nav.ts:65; marketplace page.tsx:14; marketplace-client.tsx:317; about:61; how-it-works:48 |
| Price unknown | "Ask for price", "Ask supplier", "Price on request", "Quote only", "Not provided" | see F-PUB-017 |
| MOQ | "Min. order", "Minimum order", "MOQ from", "Typical MOQ", "Maximum MOQ", "Lowest MOQ" | product-card.tsx:81; marketplace-client.tsx:640,468; supplier-row.tsx:72; suppliers/[id]:160; params.ts:91 |
| Lead time | "Lead time", "Lead days", "Typical lead time", "To confirm" | compare-client.tsx:77; marketplace-client.tsx:649; suppliers/[id]:161 |
| Return class | "standard", "custom", "final sale", "Standard", "Custom", "Final sale", "Returns", "Return class" | returns:153-154; compare-client.tsx:80; marketplace-client.tsx:650 |
| Status words | "Preview: this listing is {status}", "pending" (payment), "Picked up", "In transit", "Out for delivery", "Delivered", "Failed attempt", "Returned to sender", "suspended" | products/[id]:96; courier-buttons.tsx:181-186; login-client.tsx:119 |
| Primary button verbs | Sign in, Create account, Send reset link, Save new password, Verify and continue, Confirm my email, Continue, Send message, Add to Cart, Request a Quote, Start Sourcing, Start Selling, Send a quote, Load more, Choose, Pay now (simulate success) | as cited above |
| Money format | `php()` "₱1,234.50"; "/ {unit}" suffix; budgets "of your ₱… budget"; fees as "{bps/100}%" and "3% + ₱15.00" | lib/format.ts:5; ai-basket.tsx:182; sell/page.tsx:81-83 |
| Date format | `date()` YYYY-MM-DD (reviews, board "Posted", "Needed by"); legal pages "November 30, 2026"; fake pay "medium/short en-PH" | lib/format.ts:47; board-request-card.tsx:25,30; legal pages; pay/fake:47 |
| Support / help | "Help Centre", "How can we help?", "Contact Us", "contact support", "contact BUYSON support", "We're here to help" | site-header.tsx:256; help:39; error.tsx:17; app/error.tsx:17; contact:14 |

## Could not determine

- Contents and accessible names inside components/ui/dialog (quick-view close button), components/category-chips.tsx, mega-menu, header-search, messages-menu and mobile-menu internals (SHR agent).
- Whether the buyer messages page uses `rfq=1` beyond `loadChatTarget` (lib/data/chats.ts:72) opening the RFQ form — inferred, not exercised.
- F-PUB-008(c): no payout-account MFA found by grep; the SEL agent should confirm whether payout account changes exist and how they are protected.
