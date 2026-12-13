# Inventory: ADM (`/admin/**`)

Stage A static inventory. Baseline commit `2ad71ef`. Static review only: no browser exercise, no automated test run (coverage fields "browser" and "automated" are `not reviewed` for every surface below).

## Context

- **Guard.** `app/(admin)/admin/layout.tsx:6` wraps every page in `RoleGuard role="admin"` (`components/role-guard.tsx:11-24`), which calls `requireRole("admin")` (`lib/auth.ts:137-147`): signed out goes to `/login?next=…`, suspended to `/login?suspended=1`, non-admin to its last workspace, admin without MFA (`aal !== "aal2"`) to `/mfa`. `metadata.robots.index=false` (layout.tsx:3).
- **Sub-roles.** `admin_sub_role` = `verifier | support | finance | super_admin` (`lib/supabase/database.types.ts`, Enums). `canAdmin(user, ...roles)` (`lib/auth.ts:34-36`) is true for `super_admin` or any listed role. The database mirror is `public.has_admin_role(...)` (migration `20261109141047_foundation.sql:95-107`, also requires aal2 and `super_admin` always passes). `is_admin()` = any sub-role.
- **Nav filter.** `ROLE_NAV.admin` (`components/nav.ts:36-54`) with `roles`; filtered in `AdminNav` (`components/workspace-shell.tsx:85-88`) by `canAdmin`. Fallback while streaming shows only items with no `roles` (`workspace-shell.tsx:103`).
- **Shared formatter.** Money: `php(centavos)` in `lib/format.ts:5-13` (throws on non-integer; `null` → "Not provided"). Form input: `toCentavos` / `centavosToInput` (`lib/format.ts:16-29`). Dates: `date()` YYYY-MM-DD and `dateTime()` YYYY-MM-DD HH:mm, both Asia/Manila (`lib/format.ts:45-50`). Status text: `sentence()` via `StatusPill` (`components/common.tsx:50-62`); `label()` (`lib/format.ts:51`) only swaps `_` for space and keeps lowercase.
- **House style** (`docs/style-guide.md:7-13`): Title Case for nav, tabs, page titles, section headings and primary buttons; Sentence case for body, labels, toasts, notices, table cells and status pills.

### Sub-role matrix (nav vs page vs database)

| Route | Nav item (nav.ts line) `roles` | Page-level check | Rows come back for (RLS) | Mutations and the role the database demands |
| --- | --- | --- | --- | --- |
| `/admin` | Overview (37), all | none | work queue counts per `canAdmin` (lib/data/admin.ts:421-429) | none |
| `/admin/products` | Review Products (38), verifier | **none** (banner only, page.tsx:34) | any admin (`products: admins`, is_admin) | approve / reject / take down: verifier (`admin_review_product`, catalog.sql:381) |
| `/admin/promotions` | Campaigns (39), all | none | n/a (static stub) | none |
| `/admin/rfqs` | RFQ Queue (40), support | **none** (banner only, page.tsx:33) | support (rfqs policy, deals.sql:846) | approve / needs info / reject: support (`admin_review_rfq`); invite: support (`admin_invite_suppliers`) |
| `/admin/rfqs/[id]` | — | none; non-support gets 404 | support | as above |
| `/admin/suppliers` | Supplier Reviews (41), verifier | **none** (banner only, page.tsx:39) | any admin (`suppliers: admins`); owner name/email via `admin_supplier_owners` (is_admin); signed document URLs only for verifier | start review / verify / reject / suspend / restrict / reactivate: verifier (`admin_set_supplier_status`, foundation.sql:363) |
| `/admin/transactions` | Transactions (42), finance + support | **none, not even `requireRole` in the page** | **support only** (`selections` policy, deals.sql:873-878) | none |
| `/admin/orders` | Orders (43), finance + support | finance or support (page.tsx:21) | finance or support | refund: finance (`admin_create_refund`) |
| `/admin/orders/[id]` | — | finance or support (page.tsx:19) | finance or support | courier forms + record return: support (page.tsx:156,161; RPCs require support) |
| `/admin/claims` | Claims (44), **support** | **finance or support** (page.tsx:35) | finance or support (claims policy, after_sales.sql:613-618) | none |
| `/admin/claims/[id]` | — | none; verifier gets 404 | finance or support | decide: support (page.tsx:159; `admin_decide_claim`); message: support (`add_claim_message`) |
| `/admin/reviews` | Reviews (45), support | support (page.tsx:21) | support | hide / unhide: support (`admin_hide_review`) |
| `/admin/shipments` | Shipments (46), **support** | **finance or support** (page.tsx:74) | with visible order (finance or support) | none |
| `/admin/payments` | Payments (47), finance + support | finance or support (page.tsx:76) | payments: finance or support; refunds: finance (or visible order) | refund unmatched / retry / send again: finance |
| `/admin/payouts` | Payouts (48), finance | finance (page.tsx:16) | finance | mark released: finance (`admin_release_payout`) |
| `/admin/ledger` | Ledger (49), finance | finance (page.tsx:29) | finance | none (read-only) |
| `/admin/users` | Users (50), support | support (page.tsx:28) | any admin (profiles); sub-roles only super admin | suspend / reactivate: support, but admin targets need super_admin (foundation.sql:417-419); grant / remove roles: super_admin |
| `/admin/settings` | Settings (51), **super_admin** | **none** (any admin, read-only) | any (platform_settings public) | settings + terms: super_admin; commission step: **finance**; synonyms + banned terms: **verifier** |
| `/admin/audit` | Audit Log (52), super_admin | **none** | super_admin (audit_log policy, foundation.sql:544) | none |
| `/admin/messages` | — (header icon, support only: workspace-shell.tsx:90-98) | support (page.tsx:15) | support | mark handled: support |
| `/admin/notifications` | — (bell icon, all) | none | own rows | mark read on view |
| `/admin/account` | My Account (53), all | none | own profile | save profile, avatar |

---

## Surfaces

### S-ADM-01 Admin shell (layout, header, sidebar and mobile nav)
- **Source:** app/(admin)/admin/layout.tsx; components/role-guard.tsx; components/workspace-shell.tsx; components/workspace-nav.tsx; components/nav.ts:36-54
- **Audience / shell:** admin (any sub-role), WorkspaceShell(admin)
- **Purpose:** frame, role guard, sub-role-filtered navigation.
- **Reached from:** every `/admin/*` URL; sign-in lands admins on `/mfa` then `/admin` (lib/auth.ts:129).
- **Data / permission:** `requireRole("admin")` in `Guarded` (role-guard.tsx:21-24); nav filtered by `canAdmin` (workspace-shell.tsx:87); Messages icon only for support (workspace-shell.tsx:92).
- **States present:** loading `WorkspaceFallback` (role-guard.tsx:26-40, sr-only "Loading your workspace…") present / nav fallback shows only unrestricted items (workspace-shell.tsx:103) present / expired session: redirect present.
- **Static review:** inspected

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-ADM-01-01 | logo + "BUYSON" (text sr-only below lg) | "BUYSON" | link | `/` (public home) (workspace-shell.tsx:119) | always | other hubs go to own home; see F-ADM-025 |
| C-ADM-01-02 | "Back to Marketplace" (sr-only below md) | — | link | `/marketplace` (129-132) | always (admin branch of the non-supplier ternary) | F-ADM-025 |
| C-ADM-01-03 | (chip) "admin hub" | — | text | — (134-136) | sm and up | CSS `capitalize`; F-ADM-027 |
| C-ADM-01-04 | message icon | "Messages" | link | `/admin/messages` (94) | support or super_admin | no unread count |
| C-ADM-01-05 | bell icon + red dot | "Notifications, N unread" (fallback "Notifications") | link | `/admin/notifications` (40, 176) | always | counts all sides (`countUnreadNotifications(null)`) |
| C-ADM-01-06 | avatar + name (name lg and up) | "My account: {name}" | link | `/admin/account` (64) | always | |
| C-ADM-01-07 | "Log Out" (icon only below sm) | "Log Out" | submit | `signOut` server action (186-191) | always | |
| C-ADM-01-08 | "Overview" | — | link (nav) | `/admin` | all admins | rendered twice (mobile scroller `aria-label="Workspace mobile"`, sidebar `aria-label="Workspace"`) |
| C-ADM-01-09 | "Review Products" | — | link (nav) | `/admin/products` | verifier | |
| C-ADM-01-10 | "Campaigns" | — | link (nav) | `/admin/promotions` | all | leads to a stub; F-ADM-021 |
| C-ADM-01-11 | "RFQ Queue" | — | link (nav) | `/admin/rfqs` | support | |
| C-ADM-01-12 | "Supplier Reviews" | — | link (nav) | `/admin/suppliers` | verifier | |
| C-ADM-01-13 | "Transactions" | — | link (nav) | `/admin/transactions` | finance, support | finance gets no rows; F-ADM-003 |
| C-ADM-01-14 | "Orders" | — | link (nav) | `/admin/orders` | finance, support | |
| C-ADM-01-15 | "Claims" | — | link (nav) | `/admin/claims` | support | page also allows finance; F-ADM-006 |
| C-ADM-01-16 | "Reviews" | — | link (nav) | `/admin/reviews` | support | |
| C-ADM-01-17 | "Shipments" | — | link (nav) | `/admin/shipments` | support | page also allows finance; F-ADM-006 |
| C-ADM-01-18 | "Payments" | — | link (nav) | `/admin/payments` | finance, support | |
| C-ADM-01-19 | "Payouts" | — | link (nav) | `/admin/payouts` | finance | |
| C-ADM-01-20 | "Ledger" | — | link (nav) | `/admin/ledger` | finance | |
| C-ADM-01-21 | "Users" | — | link (nav) | `/admin/users` | support | |
| C-ADM-01-22 | "Settings" | — | link (nav) | `/admin/settings` | super_admin | finance and verifier also edit here; F-ADM-004 |
| C-ADM-01-23 | "Audit Log" | — | link (nav) | `/admin/audit` | super_admin | |
| C-ADM-01-24 | "My Account" | — | link (nav) | `/admin/account` | all | |

Active item: `aria-current="page"`, longest-prefix match (workspace-nav.tsx:35-37). No skip link found in this shell (main has `id="main" tabIndex={-1}`, workspace-shell.tsx:200; whether a skip link exists in the root layout is SHR scope).

### S-ADM-02 `app/(admin)/admin/loading.tsx` — Route loading skeleton
- **Source:** app/(admin)/admin/loading.tsx:1-14
- **Audience / shell:** admin, inside shell
- **Purpose:** skeleton while a page streams.
- **Reached from:** any admin navigation
- **Data / permission:** none
- **States present:** loading (role="status", aria-busy, visible "Loading…") present
- **Static review:** inspected, no issue (layout width `max-w-6xl` inside a `max-w-5xl` main is cosmetic only)

No controls.

### S-ADM-03 `app/(admin)/admin/error.tsx` — Admin error boundary
- **Source:** app/(admin)/admin/error.tsx:1-15
- **Audience / shell:** admin, keeps shell
- **Purpose:** page failed to load.
- **Reached from:** any thrown loader error (e.g. `fail(error)` in lib/data/admin.ts:19-21)
- **Data / permission:** none
- **States present:** error (role="alert", H1 "This page could not load", "Check your connection and try again. If it keeps happening, tell a super admin.", digest as "Reference: …") present
- **Static review:** inspected, no issue

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-ADM-03-01 | Try again | — | button | `reset()` (error.tsx:12) | always | sentence case primary button (F-ADM-027) |

### S-ADM-04 Admin not-found (absent)
- **Source:** none under `app/(admin)`; `notFound()` is called in orders/[id]/page.tsx:28, claims/[id]/page.tsx:132,139, rfqs/[id]/page.tsx:18. Nearest boundary is `app/not-found.tsx` (outside the admin layout).
- **Audience / shell:** admin, but rendered with the public SiteHeader/SiteFooter (app/not-found.tsx:9,23)
- **Purpose:** unknown or unreadable record.
- **Reached from:** bad id, or a sub-role RLS hides the record (F-ADM-008)
- **Data / permission:** —
- **States present:** not-found present but outside the workspace
- **Static review:** confirmed issue (F-ADM-009)

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-ADM-04-01 | Browse the marketplace | — | link | `/marketplace` (app/not-found.tsx:14) | always | buyer destination offered to admin |
| C-ADM-04-02 | Go home | — | link | `/` (17) | always | |

### S-ADM-05 `/admin` — Overview (work queue)
- **Source:** app/(admin)/admin/page.tsx; components/dashboard-overview.tsx (admin branch); lib/data/admin.ts:416-439 (`adminWorkQueue`)
- **Audience / shell:** all admins, WorkspaceShell(admin)
- **Purpose:** greeting, counts of waiting work per sub-role, quick links, last 5 notifications.
- **Reached from:** nav "Overview" (components/nav.ts:37); sign-in landing (lib/auth.ts:110)
- **Data / permission:** `adminWorkQueue(me)` counts only for sub-roles held (admin.ts:422-428); `listMyNotifications(null, 5)`.
- **States present:** loading (S-ADM-02) present / empty queue "Nothing is waiting for you." + "Work that needs your roles will be listed here." (dashboard-overview.tsx:164-165) present / notifications empty "All caught up." + "Notifications about your sourcing activity will appear here." (148-149) present (wording F-ADM-024) / error via S-ADM-03.
- **Static review:** confirmed issue
- **Metadata title:** "Overview" (page.tsx:3) → "Overview · BUYSON" (same as buyer and seller overviews; F-ADM-026)

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-ADM-05-01 | View review queue | — | link | `/admin/rfqs` (dashboard-overview.tsx:15,74) | all admins | support-only page; F-ADM-010 |
| C-ADM-05-02 | Review supplier accounts ↗ | "Review supplier accounts" (↗ aria-hidden) | link | `/admin/suppliers` (30) | all admins | verifier page; F-ADM-010 |
| C-ADM-05-03 | Review sourcing requests ↗ | "Review sourcing requests" | link | `/admin/rfqs` (31) | all admins | duplicate of C-ADM-05-01; F-ADM-010 |
| C-ADM-05-04 | Track transactions ↗ | "Track transactions" | link | `/admin/transactions` (32) | all admins | support-only rows; F-ADM-003 |
| C-ADM-05-05 | "{n}" + "supplier(s) to review" | — | link (card) | `/admin/suppliers` (admin.ts:431) | verifier, count > 0 | plural handled |
| C-ADM-05-06 | "{n}" + "listing(s) to review" | — | link (card) | `/admin/products` (432) | verifier, count > 0 | |
| C-ADM-05-07 | "{n}" + "request(s) to review" | — | link (card) | `/admin/rfqs` (433) | support, count > 0 | |
| C-ADM-05-08 | "{n}" + "escalated claim(s)" | — | link (card) | `/admin/claims` (434) | support, count > 0 | finance can open Claims but gets no count |
| C-ADM-05-09 | "{n}" + "payment(s) to check" | — | link (card) | `/admin/payments` (435) | finance or support, count > 0 | counts every `needs_review`, including ones already refunded (payments page counts only unrefunded) |
| C-ADM-05-10 | "{n}" + "scheduled payout(s)" | — | link (card) | `/admin/payouts` (436) | finance, count > 0 | |
| C-ADM-05-11 | "{n}" + "open contact message(s)" | — | link (card) | `/admin/messages` (437) | support, count > 0 | |
| C-ADM-05-12 | notification title | — | link | `n.link` (135) | when the notification has a link | plain text otherwise |

Copy on the page: eyebrow "Your BUYSON admin space" (69, CSS uppercase), H1 "Good to see you, {firstName}." (71), "Make your next business move, all from one place." (72), "Your business at a glance" / H2 "Workspace overview" (87-88), "Keep moving" / "Quick actions", "Stay in the loop" / "Recent updates" (F-ADM-024).

### S-ADM-06 `/admin/products` — Review Product Listings
- **Source:** app/(admin)/admin/products/page.tsx; ./review-buttons.tsx; ../suppliers/status-tabs.tsx; ../orders/list-controls.tsx (`NeedsRole`, `Pager`); lib/data/admin.ts:275-340
- **Audience / shell:** nav: verifier; page: any admin (read), verifier (act)
- **Purpose:** moderate submitted listings; take down live ones.
- **Reached from:** nav "Review Products" (nav.ts:38); work-queue card (admin.ts:432); DB notification link `'/admin/products'` (migrations)
- **Data / permission:** `listAdminProducts` (`requireRole("admin")`, RLS any admin); `canReview = canAdmin(user,"verifier")` (page.tsx:25); `reviewProduct` → `admin_review_product` requires verifier.
- **States present:** empty "Nothing waiting for review." / filtered "No listings match." (page.tsx:38) present / permission: banner "Needs the verifier role. Ask a super admin to grant it." (page.tsx:34, list-controls.tsx:94) but rows still shown (F-ADM-011) / no-image "No images uploaded." / tiers and options "None" present.
- **Static review:** confirmed issue
- **Metadata title:** "Product Review"; H1 "Review Product Listings"; eyebrow "Marketplace moderation" (F-ADM-026)

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-ADM-06-01 | Pending review | — | tab (link, `aria-current`) | `?` (status "") | always | nav `aria-label="Filter by status"` (status-tabs.tsx:126); "Live" tab vs pill "Approved" F-ADM-029 |
| C-ADM-06-02 | Live | — | tab (link) | `?status=approved` | always | |
| C-ADM-06-03 | Rejected | — | tab (link) | `?status=rejected` | always | |
| C-ADM-06-04 | All | — | tab (link) | `?status=all` | always | includes `archived` |
| C-ADM-06-05 | (placeholder "Product title") | "Product title" | field (search) | GET `q` | always | no visible label |
| C-ADM-06-06 | Search | — | submit | GET form | always | |
| C-ADM-06-07 | Clear | — | link | `?status=…` without q | when q set | |
| C-ADM-06-08 | Full preview | — | disclosure (`<details>`) | expands images, description, tiers, options, review note (page.tsx:60-108) | per row | same name every row (F-ADM-032) |
| C-ADM-06-09 | Approve | — | button | `reviewProduct({status:"approved"})` (review-buttons.tsx:154-156) | verifier, status pending | one click, toast "Listing approved" |
| C-ADM-06-10 | Reject / Take down | — | dialog-trigger | opens S-ADM-07 (review-buttons.tsx:185-187) | verifier, status pending (Reject) or approved (Take down, destructive) | |
| C-ADM-06-11 | (text) Rejected | — | text | — | verifier, status rejected (review-buttons.tsx:17) | never rendered: page only mounts buttons for pending/approved (page.tsx:123) |
| C-ADM-06-12 | Previous / Next | — | link | `?…&page=n` (list-controls.tsx:83-92) | when pages > 1 | nav `aria-label="Pages"`; "N results · page x of y" |

Money: tiers `php(unitPriceCentavos)` "each"; options `(+/-php(|delta|))`; indicative price `php` or "Quote only" (page.tsx:83,98,118). MOQ `qty(moq) unit`. Submitted `date()`.

### S-ADM-07 Dialog — Reject listing / Take down live listing
- **Source:** app/(admin)/admin/products/review-buttons.tsx:55-87
- **Audience / shell:** verifier
- **Purpose:** reason for rejection or take-down.
- **Reached from:** C-ADM-06-10
- **Data / permission:** `reviewProduct({status:"rejected", reason})`; DB verifier
- **States present:** validation "Give a reason (at least 3 characters)" (role="alert") present; title does not name the product (F-ADM-017)
- **Static review:** confirmed issue

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-ADM-07-01 | (textarea, no visible label) | "Reason" | field | state `reason`, max 500 | always | error not linked by aria-describedby (F-ADM-042) |
| C-ADM-07-02 | Cancel | — | button (type=button) | close | always | |
| C-ADM-07-03 | Reject / Take down | — | button (destructive) | `confirmReject` (review-buttons.tsx:29-40) | disabled while pending | toast "Listing rejected" / "Listing taken down" |

### S-ADM-08 `/admin/promotions` — Homepage Campaigns (stub)
- **Source:** app/(admin)/admin/promotions/page.tsx:1-17
- **Audience / shell:** all admins
- **Purpose:** placeholder for rotating home banners.
- **Reached from:** nav "Campaigns" (nav.ts:39)
- **Data / permission:** none
- **States present:** EmptyState "Coming soon" + "Campaign banners are not available yet, so nothing can be saved here. Nothing is shown on the home page." present
- **Static review:** confirmed issue (F-ADM-021)
- **Metadata title:** "Homepage Campaigns"; eyebrow "Home page merchandising" ("Homepage" vs "Home page" in the same file)

No controls.

### S-ADM-09 `/admin/rfqs` — RFQ Review Queue
- **Source:** app/(admin)/admin/rfqs/page.tsx; ./rfq-queue-actions.tsx; lib/data/deals.ts:210-240 (`loadDealPage("admin_rfqs")`)
- **Audience / shell:** nav: support; page: any admin (support to act)
- **Purpose:** review submitted requests (approve / needs info / reject) and invite suppliers.
- **Reached from:** nav "RFQ Queue" (nav.ts:40); overview CTA and quick action (dashboard-overview.tsx:15,31); work-queue card (admin.ts:433); messages page link (messages/page.tsx:88); RFQ detail back link (components/rfq-detail.tsx:38)
- **Data / permission:** RLS rfqs: support; `can = canAdmin(user,"support")` (page.tsx:23). Page 1 with no status filter prepends every `under_review` RFQ unpaged (deals.ts:228-236).
- **States present:** empty "No requests yet." / filtered "No requests match." / non-support "Nothing to show." + NeedsRole banner (page.tsx:33,37) present.
- **Static review:** confirmed issue (F-ADM-022, F-ADM-034)
- **Metadata title:** "RFQ Review Queue" (nav "RFQ Queue"); eyebrow "Sourcing operations"

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-ADM-09-01 | All | — | tab (link) | `?` | always | |
| C-ADM-09-02 | Under review / Needs information / Matching / Invited / Quoting / Supplier selected / Cancelled | — | tab (link) ×7 | `?status=<status>` (page.tsx:14-15) | always | hand-built sentence case, not Title Case (F-ADM-027) |
| C-ADM-09-03 | (placeholder "RFQ number or product") | "RFQ number or product" | field (search) | GET q | always | |
| C-ADM-09-04 | Search | — | submit | GET | always | |
| C-ADM-09-05 | Clear | — | link | drops q | q set | |
| C-ADM-09-06 | View | — | link | `/admin/rfqs/{id}` (rfq-queue-actions.tsx:90-93) | every card | same name each card (F-ADM-032) |
| C-ADM-09-07 | Approve | — | button | `reviewRfq({decision:"approve"})` (50-52) | support, status under_review | one click; toast "RFQ approved"; DB auto-invites |
| C-ADM-09-08 | Needs information | — | dialog-trigger | S-ADM-10 | support, under_review | |
| C-ADM-09-09 | Reject | — | dialog-trigger | S-ADM-10 | support, under_review | outline (not destructive) |
| C-ADM-09-10 | Manual match | — | dialog-trigger | S-ADM-11 | support, status matching/invited/quoting | not disabled while pending |
| C-ADM-09-11 | Previous / Next | — | link | Pager | pages > 1 | count excludes the prepended review rows (F-ADM-034) |

Card text: ref, product (CardTitle), `qty(quantity) unit · city, province`, "Supplier invites: N".

### S-ADM-10 Dialog — Ask the buyer for more information / Reject RFQ
- **Source:** app/(admin)/admin/rfqs/rfq-queue-actions.tsx:17-25, 113-141
- **Audience / shell:** support
- **Purpose:** note for the buyer with the decision.
- **Reached from:** C-ADM-09-08, C-ADM-09-09, and the same buttons on S-ADM-12
- **Data / permission:** `reviewRfq`; DB support, note required
- **States present:** validation "Give a note (at least 3 characters)" present; title does not name the RFQ ref (F-ADM-017)
- **Static review:** confirmed issue

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-ADM-10-01 | (textarea, no visible label) | "Note" | field | state, max 500 | always | not told the note is shown to the buyer |
| C-ADM-10-02 | Cancel | — | button | close | always | |
| C-ADM-10-03 | Send request / Reject | — | button | `confirmNote` | disabled while pending | Reject is not destructive-styled |

### S-ADM-11 Dialog — Assign suppliers (Manual match)
- **Source:** app/(admin)/admin/rfqs/rfq-queue-actions.tsx:143-198
- **Audience / shell:** support
- **Purpose:** invite chosen verified suppliers.
- **Reached from:** C-ADM-09-10 (queue and detail)
- **Data / permission:** `listSuppliers()` (public verified suppliers); `inviteSuppliers` → `admin_invite_suppliers` (support, invite cap `rfq_max_invites`)
- **States present:** empty "Approve a supplier first." present; validation via toast (`assignSuppliersSchema`) present
- **Static review:** inspected

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-ADM-11-01 | (placeholder "Find by name, city or category") | "Find a supplier" | field (search, client filter) | state `find` | always | inside the submit form; Enter submits the invite form |
| C-ADM-11-02 | {business name} / {category} · {city} | label wraps checkbox | checkbox (per supplier) | `supplierIds[]` | disabled + "Already invited" when invited | hidden (not removed) when filtered out |
| C-ADM-11-03 | Cancel | — | button | close | always | |
| C-ADM-11-04 | Send RFQ invitations | — | submit | `onAssign` → `inviteSuppliers` | disabled when no suppliers or pending | toast "Invitations sent" |

### S-ADM-12 `/admin/rfqs/[id]` — RFQ Details
- **Source:** app/(admin)/admin/rfqs/[id]/page.tsx; ../rfq-queue-actions.tsx; ../suggested-invite.tsx; components/rfq-detail.tsx (role "admin")
- **Audience / shell:** support (others get 404)
- **Purpose:** full request, invites, quotes, negotiation and conversation; review and matching actions.
- **Reached from:** C-ADM-09-06; DB notification link `'/admin/rfqs/'||id` (migrations)
- **Data / permission:** `loadDeal(id)` RLS support; draft hidden (page.tsx:17); `can = canAdmin(user,"support")`. Composer disabled for admin (`composer = "none"`, rfq-detail.tsx:98).
- **States present:** not-found for draft, unknown id or non-support (F-ADM-008/009) / "No suggestions." / "No supplier invitations recorded yet." / "No counteroffers yet." / "Messages become available after an eligible supplier is invited to this RFQ." / cancelled Notice "This request was cancelled." present.
- **Static review:** confirmed issue
- **Metadata title:** "RFQ Details"; H1 = product name, eyebrow "Sourcing request · {ref}"

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-ADM-12-01 | Approve / Needs information / Reject / Manual match | — | button / dialog-trigger | as C-ADM-09-07..10 (`showView={false}`) | support, by status | rendered above the H1 (page.tsx:26-36 before RfqDetail) F-ADM-045 |
| C-ADM-12-02 | Invite | — | button | `inviteSuppliers(rfqId,{supplierIds:[id]})` (suggested-invite.tsx:12) | support, status matching/invited/quoting, not invited | one click; same name each row (F-ADM-032); "Score {n}" unexplained |
| C-ADM-12-03 | (text) Already invited | — | text | — | invited | |
| C-ADM-12-04 | ← RFQ queue | — | link | `/admin/rfqs` (rfq-detail.tsx:38,117) | always | |
| C-ADM-12-05 | RFQ attachment links, quote cards, offer items, thread tabs | — | link/button | shared RfqDetail (SHR) | admin cannot respond (`role !== "admin"`, rfq-detail.tsx:243) | detailed in SHR inventory |

Copy: Conversation panel "Only you and this supplier can see this conversation." shown to admin (rfq-detail.tsx:256-258) (F-ADM-014). Money: target budget `php` or "Not specified".

### S-ADM-13 `/admin/suppliers` — Supplier Review
- **Source:** app/(admin)/admin/suppliers/page.tsx; ./supplier-review-buttons.tsx; ./status-tabs.tsx; lib/data/admin.ts:50-126
- **Audience / shell:** nav: verifier; page: any admin (verifier to act and open documents)
- **Purpose:** review supplier applications and change supplier status.
- **Reached from:** nav "Supplier Reviews" (nav.ts:41); overview quick action "Review supplier accounts" (dashboard-overview.tsx:30); work-queue card (admin.ts:431); DB notification `'/admin/suppliers'`
- **Data / permission:** `listSupplierApplications` (any admin via RLS + `admin_supplier_owners` is_admin); document URLs signed for 300 s (admin.ts:13,93), null for non-verifiers per storage policy; `setSupplierStatus` → verifier.
- **States present:** empty "The review queue is empty." / filtered "No suppliers match." / non-verifier "Nothing to show." + banner (page.tsx:39,50) present; "No documents uploaded yet." present; Notice "Verify only companies whose documents match their application. Document links expire after 5 minutes; reload the page for fresh links. Every decision is logged." present.
- **Static review:** confirmed issue
- **Metadata title:** "Supplier Review" (nav "Supplier Reviews"); eyebrow "Trust operations"; description "Approve only companies…" while the button says "Verify" (F-ADM-038)

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-ADM-13-01 | Review queue / Pending / Under review / Verified / Rejected / Suspended / Restricted / All | — | tab (link) ×8 | `?status=…` (page.tsx:14-23) | always | sentence-case tabs (F-ADM-027) |
| C-ADM-13-02 | (placeholder "Business or legal name") | "Business or legal name" | field (search) | GET q | always | |
| C-ADM-13-03 | Search / Clear | — | submit / link | GET | Clear when q set | |
| C-ADM-13-04 | {file name} | — | external-link (new tab, `rel="noreferrer"`) | signed URL (page.tsx:94) | verifier (URL present) | no "(opens in a new tab)" text |
| C-ADM-13-05 | (text) "{file} (verifier role needed to open)" | — | text | — | non-verifier | |
| C-ADM-13-06 | Start review | — | button | `setSupplierStatus(under_review)` (supplier-review-buttons.tsx:62-65) | verifier, pending | one click; toast "Review started" |
| C-ADM-13-07 | Verify | — | button | `setSupplierStatus(verified)` (66-74) | verifier, pending/under_review; disabled without documents + hint "Verify needs the supplier's documents." | one click, no confirmation (F-ADM-038) |
| C-ADM-13-08 | Reactivate | — | button | `setSupplierStatus(verified)` (78-82) | verifier, restricted/suspended | one click |
| C-ADM-13-09 | Reject | — | dialog-trigger (destructive) | S-ADM-14 | verifier, pending/under_review | |
| C-ADM-13-10 | Suspend | — | dialog-trigger (destructive) | S-ADM-14 | verifier, verified/restricted | |
| C-ADM-13-11 | Restrict | — | dialog-trigger (destructive) | S-ADM-14 | verifier, verified | consequence of "restricted" vs "suspended" never explained |
| C-ADM-13-12 | (text) Waiting for the supplier to resubmit. | — | text | — | verifier, rejected | |
| C-ADM-13-13 | Previous / Next | — | link | Pager | pages > 1 | |

Card text: business name, legal name · city, province, StatusPill, description, "Category: … · MOQ n · Lead n days", "Applicant: name (email) · Submitted YYYY-MM-DD", "Earlier decisions" (`label(toStatus)` lowercase).

### S-ADM-14 Dialog — Reject application / Suspend supplier / Restrict supplier
- **Source:** app/(admin)/admin/suppliers/supplier-review-buttons.tsx:14-18, 99-131
- **Audience / shell:** verifier
- **Purpose:** reason for a negative status change.
- **Reached from:** C-ADM-13-09..11
- **Data / permission:** `setSupplierStatus({status, reason})`; DB verifier, reason required
- **States present:** validation "Give a reason (at least 3 characters)" present; title does not name the supplier nor what happens to listings and orders (F-ADM-017)
- **Static review:** confirmed issue

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-ADM-14-01 | Reason | — (Label htmlFor="reason") | field | textarea max 500 | always | |
| C-ADM-14-02 | Cancel | — | button | close | always | |
| C-ADM-14-03 | Reject / Suspend / Restrict | — | button (destructive) | `confirmReason` | disabled while pending | toasts "Supplier rejected/suspended/restricted"; reason sent untrimmed (server trims) |

### S-ADM-15 `/admin/transactions` — Recorded Supplier Selections
- **Source:** app/(admin)/admin/transactions/page.tsx; lib/data/deals.ts (`loadDealPage("admin_selections")`); lib/data/admin-money.ts:367-379
- **Audience / shell:** nav: finance + support; data: support only
- **Purpose:** trace each RFQ supplier selection to its order.
- **Reached from:** nav "Transactions" (nav.ts:42); overview quick action "Track transactions" (dashboard-overview.tsx:32)
- **Data / permission:** no `requireRole` or `canAdmin` in the page (layout guard only); selections RLS support (deals.sql:873-878); orders RLS finance or support.
- **States present:** empty "No selections recorded yet." (page.tsx:26) present, but also shown to finance/verifier who cannot read rows (F-ADM-003) / no search or filter / pager only when pages > 1 (79).
- **Static review:** confirmed issue
- **Metadata title:** "Transactions"; H1 "Recorded Supplier Selections"; eyebrow "Commercial tracking" (F-ADM-026)

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-ADM-15-01 | {order ref} | — | link | `/admin/orders/{id}` (63) | when a non-cancelled order exists | "Not paid" otherwise (F-ADM-030) |
| C-ADM-15-02 | Previous / Next | — | link | Pager | pages > 1 | |

Cells: selection ref, RFQ ref (unlinked; raw UUID fallback), "{buyer name}, {business}" ("Unknown"), supplier, `php(amountCentavos)` + " (estimate)", StatusPill (always "Recorded"), order ref + order StatusPill.

### S-ADM-16 `/admin/orders` — Orders
- **Source:** app/(admin)/admin/orders/page.tsx; ./refund-form.tsx; ./list-controls.tsx; lib/data/admin-money.ts:54-99
- **Audience / shell:** finance or support (refund: finance)
- **Purpose:** every order with commission, gateway fee, refunds; refund entry point.
- **Reached from:** nav "Orders" (nav.ts:43); order detail back link (orders/[id]/page.tsx:50)
- **Data / permission:** page check `canAdmin(user,"finance","support")` (page.tsx:21); `canRefund = canAdmin(user,"finance")` (32); `adminRefund` → `admin_create_refund` finance, capped at refundable.
- **States present:** NeedsRole "finance or support" (25) / empty "No orders yet." / filtered "No orders match." (40) present.
- **Static review:** inspected (refund dialog findings on S-ADM-17)
- **Metadata title:** "Orders"; eyebrow "Finance" (support also uses it, F-ADM-028)

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-ADM-16-01 | (placeholder "Order ref, buyer email, supplier or payment ref") | same | field (search) | GET q (list-controls.tsx:27) | always | |
| C-ADM-16-02 | All statuses / pending payment / paid / confirmed / in production / shipped / delivered / completed / cancelled | "Filter by status" | select | GET status | always | options lowercase via `label()` (F-ADM-027) |
| C-ADM-16-03 | Search | — | submit | GET | always | |
| C-ADM-16-04 | Clear | — | link | `?` | q or status set | |
| C-ADM-16-05 | {order ref} | — | link | `/admin/orders/{id}` (61) | every row | |
| C-ADM-16-06 | Refund | — | dialog-trigger | S-ADM-17 (refund-form.tsx:49-51) | finance, paid, refundable > 0 | same name each row (F-ADM-032) |
| C-ADM-16-07 | Previous / Next | — | link | Pager | pages > 1 | |

Money: Total, Commission, Gateway fee, Refunded all `php` (page.tsx:66-69); Paid `date(paidAt)` ("—" when unpaid).

### S-ADM-17 Dialog — Refund order
- **Source:** app/(admin)/admin/orders/refund-form.tsx:25-79
- **Audience / shell:** finance
- **Purpose:** part or full refund of the online payment.
- **Reached from:** C-ADM-16-06
- **Data / permission:** `adminRefund` (Zod `refundSchema` in lib/actions/orders.ts:~385-401), DB finance; idempotency key per dialog, renewed after success (refund-form.tsx:36,42-44).
- **States present:** field errors via `Field` / toast "Please fix the highlighted fields." / success toast "Refund sent" only after `settleRefundGroup` ok; gateway failures return error text "The refund is not confirmed yet. BUYSON finance can retry it from Payments." (lib/refunds.ts:39) (addresses the finance admin in the third person).
- **Static review:** confirmed issue (F-ADM-017, F-ADM-033)

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-ADM-17-01 | Amount (pesos) — hint "For example 1250.00" | — | field (`inputMode="decimal"`) | prefilled with full refundable (hand-rolled `pesosText`, refund-form.tsx:20-23) | always | full amount prefilled by default |
| C-ADM-17-02 | Reason | — | field (textarea, max 500) | | always | |
| C-ADM-17-03 | Cancel | — | button | close | always | |
| C-ADM-17-04 | Send refund | — | submit | `useServerForm` → `adminRefund` | disabled while pending | dialog title "Refund order" and description "Up to ₱x can still be refunded." do not name the order ref (F-ADM-017) |

### S-ADM-18 `/admin/orders/[id]` — Order Details
- **Source:** app/(admin)/admin/orders/[id]/page.tsx; ./courier-support-forms.tsx; ./record-return.tsx; lib/data/orders.ts (`getOrder`, `signedOrderFileUrls`); lib/data/claims.ts (`claimsForOrder`)
- **Audience / shell:** finance or support; courier forms and returns: support
- **Purpose:** buyer, totals, payment and refunds, delivery, items, artwork/proofs, status history; courier repair tools.
- **Reached from:** orders list, payments, payouts, ledger, shipments, claims list, claim detail, reviews, transactions, audit log (see grep list at file end); DB notifications `'/admin/orders/'||id`
- **Data / permission:** page check finance or support (19); `notFound()` when RLS hides (28).
- **States present:** NeedsRole (22-23) / not-found (S-ADM-04) / "Buyer details are not available." / "No tracking events yet." / "No shipment booked yet." / "No artwork uploaded." / "No proof sent yet." / "No history yet." present. No refund control here (F-ADM-037).
- **Static review:** confirmed issue
- **Metadata title:** "Order Details"; H1 = order ref; eyebrow "Order"; description "{supplier} · placed YYYY-MM-DD HH:mm"

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-ADM-18-01 | Back to orders | — | link | `/admin/orders` (50) | always | |
| C-ADM-18-02 | Claim {ref} ({status}) | — | link | `/admin/claims/{id}` (105) | per claim on the order | status lowercase via `label()` |
| C-ADM-18-03 | Track on Lalamove | — | external-link (new tab) | `shipment.shareLink` (135) | share link present | no new-tab notice |
| C-ADM-18-04 | {artwork file name} | — | external-link (new tab) | signed URL (213) | custom order, URL present | |
| C-ADM-18-05 | Open proof | — | external-link (new tab) | signed URL (242) | custom order, URL present | same name each proof |
| C-ADM-18-06 | (textarea) | "Reason: Release booking claim" | field | ReasonForm (courier-support-forms.tsx:105-111) | support, booking claimed | |
| C-ADM-18-07 | Release Booking Claim | — | button | `adminReleaseCourierBooking` (140-147) | support, `courierBookingClaimedAt` set | no confirmation (F-ADM-005); toast "Booking claim released" |
| C-ADM-18-08 | Lalamove order ID | label wraps input | field | RecordBookingForm (48-51) | support, claimed and no shipment | |
| C-ADM-18-09 | Booked price (₱) | label wraps input | field (`inputMode="decimal"`) | (52-55) | same | parsed with `toCentavos` on server (lib/actions/delivery.ts:354-366) |
| C-ADM-18-10 | Tracking link (optional) | label wraps input | field | (56-59) | same | no `type="url"` |
| C-ADM-18-11 | Record Courier Booking | — | button | `adminRecordCourierBooking` (66-68) | same | may settle an excess-shipping refund to the buyer (delivery.ts:367-371) without saying so (F-ADM-005) |
| C-ADM-18-12 | (textarea) | "Reason: Void courier booking" | field | ReasonForm | support, non-manual shipment status booked | |
| C-ADM-18-13 | Void Courier Booking | — | button | `adminVoidShipment` (150-157) | same | reverses the courier booking money; no confirmation (F-ADM-005) |
| C-ADM-18-14 | (textarea) | "Reason: Mark delivered" | field | ReasonForm | support, non-manual shipment, order paid/confirmed/in_production/shipped | |
| C-ADM-18-15 | Mark Delivered | — | button | `adminMarkDelivered` (159-166) | same | starts payout hold and report windows; no confirmation (F-ADM-005) |
| C-ADM-18-16 | (textarea, placeholder "Reason (for example: returned to sender after two attempts)") | "Reason for the returned parcel" | field | RecordReturn (record-return.tsx:31-38) | support, manual shipment, order shipped | no heading, unlike the other forms |
| C-ADM-18-17 | Record Returned Parcel | — | button | `recordParcelReturned` (record-return.tsx:45-47) | same | cancels the order and refunds stock orders; no confirmation (F-ADM-005) |

Money (all `php`): Items, Delivery, Order total, Commission, Gateway fee, Paid online, Refunded, "Collected on delivery" (COD only), Delivery top-up due, Courier price, per-refund amount, item Unit price / Line total. Copy "Courier booking: No claim" / "In progress or unknown since …" (120) (F-ADM-036). Status history and tracking events use lowercase `label()` (149, 265).

### S-ADM-19 `/admin/claims` — Claims
- **Source:** app/(admin)/admin/claims/page.tsx; lib/data/admin-money.ts:383-415; lib/data/claims.ts (`claimSettings`)
- **Audience / shell:** nav: support; page: finance or support
- **Purpose:** list all claims, escalated and overdue first.
- **Reached from:** nav "Claims" (nav.ts:44); work-queue card (admin.ts:434); DB notification `'/admin/claims/'`
- **Data / permission:** page check `canAdmin(user,"finance","support")` (35); RLS support or finance.
- **States present:** NeedsRole "support or finance" (39) / Notice "{n} claim(s) is/are waiting for a BUYSON decision. Show them" (54-58) / empty "No claims yet." / filtered "No claims match." present.
- **Static review:** confirmed issue (F-ADM-006)
- **Metadata title:** "Claims"; eyebrow "After-sales"

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-ADM-19-01 | Show them | — | link | `?status=escalated` (56) | escalated > 0 | |
| C-ADM-19-02 | (placeholder "Claim ref or order ref") | same | field (search) | GET q | always | |
| C-ADM-19-03 | All statuses / open / awaiting return / refund pending / replacement pending / rejected / escalated / declined / resolved / cancelled | "Filter by status" | select | GET status | always | lowercase options |
| C-ADM-19-04 | Search / Clear | — | submit / link | GET | Clear when filtered | |
| C-ADM-19-05 | {claim ref} | — | link | `/admin/claims/{id}` (84) | every row | |
| C-ADM-19-06 | {order ref} | — | link | `/admin/orders/{id}` (90) | when order present | |
| C-ADM-19-07 | Previous / Next | — | link | Pager | pages > 1 | |

Cells: Type `label(type)` lowercase ("damage"), StatusPill, Opened `date()`.

### S-ADM-20 `/admin/claims/[id]` — Claim Details
- **Source:** app/(admin)/admin/claims/[id]/page.tsx; ./decide-claim.tsx; components/claim-thread.tsx; lib/data/admin-money.ts:421-430 (`claimableLeft`)
- **Audience / shell:** finance or support (verifier: 404); decide and post: support
- **Purpose:** claim facts, evidence, outcome, history, three-way thread; decide escalated claims.
- **Reached from:** claims list (claims/page.tsx:84), messages page (messages/page.tsx:73), order detail (orders/[id]/page.tsx:105), audit log (audit/page.tsx:15); DB notifications
- **Data / permission:** no page sub-role check; `getClaim` RLS (finance or support) → `notFound()` (132); DecideClaim only when `canAdmin(user,"support")` and status escalated (158-165).
- **States present:** not-found / non-support escalated "Needs the support role to decide this claim." / "No items." / "No files." / "No response yet." / "No history yet." / thread "No messages yet." present. No back link to Claims. Composer shown for closed claims and to finance (F-ADM-013).
- **Static review:** confirmed issue
- **Metadata title:** "Claim Details"; H1 = claim ref; eyebrow "After-sales"; "{type} claim on order {ref} from {supplier}"

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-ADM-20-01 | {order ref} (in H2 "Order …") | — | link | `/admin/orders/{id}` (171) | always | |
| C-ADM-20-02 | {evidence file name} | — | external-link (new tab, `rel="noreferrer"`) | signed URL (219) | URL present | |
| C-ADM-20-03 | Refund / Replacement / Decline | — | radio ×3 (fieldset legend "Outcome") | form | support, escalated | error not linked to the group |
| C-ADM-20-04 | Refund amount (pesos) — hint "Up to ₱x can still be refunded on this order" | — | field (`inputMode="decimal"`, placeholder "0.00") | `toCentavos` | support, escalated | always shown, even for Replacement/Decline (F-ADM-044) |
| C-ADM-20-05 | Ask for the item back | label wraps input | checkbox | `returnRequired` | support, escalated | |
| C-ADM-20-06 | Decision note — hint "Shown to the buyer and the supplier." | — | field (textarea, max 1000) | | support, escalated | |
| C-ADM-20-07 | Submit decision | — | submit | opens S-ADM-21 first (decide-claim.tsx:55-71) | disabled while pending | |
| C-ADM-20-08 | Message (placeholder "Write to the supplier or BUYSON support") | — | field (textarea, max 2000) | ClaimThread (claim-thread.tsx:82-84) | always (no `closed`, no `viewer` passed: page.tsx:281-286) | wrong placeholder for admin (F-ADM-013) |
| C-ADM-20-09 | Send message | — | submit | `addClaimMessage` | disabled while pending | finance gets "Claim not found" from DB (F-ADM-013) |

Money: Order total, item `quantity × php(unit) = php(line)` (quantity not `qty()`-formatted, no unit), Agreed refund / Restocking fee (null when 0), Refunded online `php (status)`, Paid back by supplier `php · ref`. Rows: "Return required" "Yes, paid by {buyer|supplier}", "RA number" (F-ADM-044). History `label()` lowercase + `date()`.

### S-ADM-21 Dialog — Confirm decision
- **Source:** app/(admin)/admin/claims/[id]/decide-claim.tsx:126-148
- **Audience / shell:** support
- **Purpose:** confirm a final claim decision.
- **Reached from:** C-ADM-20-07 after client validation passes
- **Data / permission:** `adminDecideClaim` (Zod `decideSchema`, lib/actions/claims.ts:201-228); DB support; refund settled through gateway.
- **States present:** consequence copy per outcome: "Refund ₱x to the buyer[, after the item comes back]. This cannot be undone." / "The supplier will be asked to send a replacement. This cannot be undone." / "Decline this claim. Declining is final on BUYSON." present; success toast "Decision recorded".
- **Static review:** inspected, no issue (object named implicitly by being on the claim page)

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-ADM-21-01 | Go back | — | button | close | always | |
| C-ADM-21-02 | Confirm refund / Confirm replacement / Confirm decline | — | button | `requestSubmit()` with confirmed flag | disabled while pending | |

### S-ADM-22 `/admin/reviews` — Reviews
- **Source:** app/(admin)/admin/reviews/page.tsx; ./hide-review.tsx; lib/data/admin-money.ts:440-459
- **Audience / shell:** support
- **Purpose:** hide abusive reviews from storefronts and product pages.
- **Reached from:** nav "Reviews" (nav.ts:45)
- **Data / permission:** page check support (21); `admin_hide_review` support.
- **States present:** NeedsRole / empty "No reviews yet." present; no filter, search or paging; newest 200 only, not disclosed (F-ADM-034).
- **Static review:** confirmed issue
- **Metadata title:** "Reviews"; eyebrow "Trust operations"

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-ADM-22-01 | ★★★★ (n/5) | "n out of 5 stars" (role="img") | text | — | always | |
| C-ADM-22-02 | Order {ref} | — | link | `/admin/orders/{id}` (51) | order present ("order unknown" otherwise) | |
| C-ADM-22-03 | Hide | — | dialog-trigger | S-ADM-23 | visible review | same name each card (F-ADM-032) |
| C-ADM-22-04 | Unhide | — | button | `adminHideReview(id,false)` (hide-review.tsx:21) | hidden review | one click; toast "Review unhidden" |

### S-ADM-23 Dialog — Hide this review?
- **Source:** app/(admin)/admin/reviews/hide-review.tsx:48-76
- **Audience / shell:** support
- **Purpose:** reason for hiding.
- **Reached from:** C-ADM-22-03
- **Data / permission:** `adminHideReview(id,true,reason)`; DB support, reason ≥ 3
- **States present:** validation "Give a reason (at least 3 characters)" present; description "Hidden reviews are removed from supplier storefronts and product pages. Give a reason."
- **Static review:** inspected (does not name the review/supplier, F-ADM-017)

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-ADM-23-01 | (placeholder "Reason (required)") | "Reason (required)" | field | textarea max 500 | always | |
| C-ADM-23-02 | Cancel | — | button | close | always | |
| C-ADM-23-03 | Hide review | — | button | `confirmHide` | disabled while pending | toast "Review hidden" |

### S-ADM-24 `/admin/shipments` — Shipments
- **Source:** app/(admin)/admin/shipments/page.tsx; lib/data/admin-money.ts:305-362; lib/data/settings.ts (`getNumberSettings`)
- **Audience / shell:** nav: support; page: finance or support
- **Purpose:** every courier shipment; problems and stale shipments.
- **Reached from:** nav "Shipments" (nav.ts:46); DB notifications `'/admin/shipments'`
- **Data / permission:** page check finance or support (74); `shipment_stale_days` admin setting (66).
- **States present:** NeedsRole / Notice "{n} shipment(s) need(s) attention (returned or failed, order still open)." + problem table when unfiltered (93-96) / empty "No shipments yet." / filtered "No shipments match." present.
- **Static review:** confirmed issue (F-ADM-006, F-ADM-031)
- **Metadata title:** "Shipments"; eyebrow "Delivery"; description includes stale days from setting

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-ADM-24-01 | (placeholder "Order ref or tracking ref") | same | field (search) | GET q | always | |
| C-ADM-24-02 | All statuses / problem / stale / booked / picked up / in transit / out for delivery / delivered / failed attempt / returned | "Filter by status" | select | GET status | always | "problem"/"stale" are not statuses |
| C-ADM-24-03 | Search / Clear | — | submit / link | GET | | |
| C-ADM-24-04 | {order ref} | — | link | `/admin/orders/{id}` (35) | order present | both tables |
| C-ADM-24-05 | Previous / Next | — | link | Pager | pages > 1 | |

Cells: carrier (`carrierLabel`) + "manual" tag, tracking ref, StatusPill (red override for problems), COD `php` or "—", Last update `date()`.

### S-ADM-25 `/admin/payments` — Payments
- **Source:** app/(admin)/admin/payments/page.tsx; ./refund-actions.tsx; ./unmatched-refund.tsx; lib/data/admin-money.ts:103-199
- **Audience / shell:** finance or support (refund tables and actions: finance)
- **Purpose:** gateway payments; unmatched payment refunds; refunds needing action; refund history.
- **Reached from:** nav "Payments" (nav.ts:47); work-queue card (admin.ts:435); DB notifications `'/admin/payments'`; error text "BUYSON finance can retry it from Payments." (lib/refunds.ts:39,43,67)
- **Data / permission:** page check finance or support (76); `canAct = canAdmin(user,"finance")` (88).
- **States present:** NeedsRole / Notices "{n} payment(s) did not match an open checkout and still need a refund." and "{n} refund(s) need(s) action: retry the pending ones and send failed ones again." / empty "No payments yet." / filtered "No payments match." / "No completed refunds yet." / non-finance NeedsRole "finance" at the bottom present.
- **Static review:** confirmed issue
- **Metadata title:** "Payments"; eyebrow "Finance"

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-ADM-25-01 | (placeholder "Gateway ref or order ref") | same | field (search) | GET q | always | column says "Provider ref" (F-ADM-035) |
| C-ADM-25-02 | All statuses / pending / paid / failed / expired / needs review | "Filter by status" | select | GET status | always | |
| C-ADM-25-03 | Search / Clear | — | submit / link | GET | | |
| C-ADM-25-04 | {order ref}(s) | — | link | `/admin/orders/{id}` (148) | per linked order | |
| C-ADM-25-05 | Refund in full | — | button | `adminRefundUnmatched(paymentId, key)` (unmatched-refund.tsx:13-21) | finance, status needs_review, no live refund | one click, no confirmation (F-ADM-002); becomes disabled "Refund sent" |
| C-ADM-25-06 | (text) Refund + StatusPill | — | text | — | needs_review with refund | |
| C-ADM-25-07 | {order ref} / "Unmatched payment" | — | link / text | `/admin/orders/{id}` (41) | refund tables | |
| C-ADM-25-08 | Retry | — | button | `retryRefund(id)` (refund-actions.tsx:12) | finance, refund pending | one click; toast "Refund sent again" |
| C-ADM-25-09 | Send again | — | button | `reissueRefund(id, newKey)` (refund-actions.tsx:14) | finance, failed and not re-sent | one click creates a new refund (F-ADM-002) |
| C-ADM-25-10 | Previous / Next (payments) | — | link | Pager `page` | pages > 1 | |
| C-ADM-25-11 | Previous / Next (refunds) | — | link | Pager `rpage` (193) | finance, pages > 1 | |

Money: Amount `php`; Fee `php(feeCentavos ?? 0)` (156) shows ₱0.00 for unknown (F-ADM-015); refund Amount `php`. Dates `date()`.

### S-ADM-26 `/admin/payouts` — Payouts
- **Source:** app/(admin)/admin/payouts/page.tsx; ./release-payout.tsx; lib/data/admin-money.ts:203-253; lib/data/orders.ts (`payoutDelayDays`)
- **Audience / shell:** finance
- **Purpose:** supplier payouts; record a release.
- **Reached from:** nav "Payouts" (nav.ts:48); work-queue card (admin.ts:436); DB notifications `'/admin/payouts'`
- **Data / permission:** page check finance (16); `admin_release_payout` finance (refuses cancelled, already released, out-of-date payouts) but not before `scheduled_at` (F-ADM-001).
- **States present:** NeedsRole / Notice "Payouts are scheduled {delay} days after delivery (admin setting). Releasing records that the money was sent to the supplier." / empty "No payouts scheduled yet." / filtered "No payouts match." / "Check before release" tag when warnings present.
- **Static review:** confirmed issue
- **Metadata title:** "Payouts"; eyebrow "Finance"

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-ADM-26-01 | (placeholder "Payout ref or supplier") | same | field (search) | GET q | always | |
| C-ADM-26-02 | All statuses / scheduled / released / cancelled | "Filter by status" | select | GET status | always | |
| C-ADM-26-03 | Search / Clear | — | submit / link | GET | | |
| C-ADM-26-04 | {order ref}(s) | — | link | `/admin/orders/{id}` (76) | per order | |
| C-ADM-26-05 | Mark released | — | dialog-trigger | S-ADM-27 | status scheduled (any scheduled date) | same name each row (F-ADM-032); offered before the hold ends (F-ADM-001) |
| C-ADM-26-06 | Previous / Next | — | link | Pager | pages > 1 | |

Money: Amount `php`; Scheduled / Released `date()`.

### S-ADM-27 Dialog — Mark payout released
- **Source:** app/(admin)/admin/payouts/release-payout.tsx:30-62
- **Audience / shell:** finance
- **Purpose:** confirm that the money was sent.
- **Reached from:** C-ADM-26-05
- **Data / permission:** `releasePayout(id, reference)` (no Zod on `providerRef`, only `String().slice(0,200)`: lib/actions/orders.ts:443-448)
- **States present:** description "Records that ₱x ({ref}) was sent to {supplier}." present; warnings list (role="alert") + "Check before sending ₱x to {supplier}." present; "Orders: … / none listed" present. Does not show the scheduled date or warn when it is in the future (F-ADM-001).
- **Static review:** confirmed issue

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-ADM-27-01 | Transfer reference (optional) | — | field | max 200 | always | |
| C-ADM-27-02 | Cancel | — | button | close | always | |
| C-ADM-27-03 | Mark released | — | button | `releasePayout` | disabled while pending | toast "Payout released" |

### S-ADM-28 `/admin/ledger` — Ledger
- **Source:** app/(admin)/admin/ledger/page.tsx; lib/data/admin-money.ts:257-301
- **Audience / shell:** finance
- **Purpose:** read-only double-entry ledger with account balances.
- **Reached from:** nav "Ledger" (nav.ts:49)
- **Data / permission:** page check finance (29); RLS finance.
- **States present:** NeedsRole / Notice "Every transaction balances: debits equal credits. Entries are never edited; mistakes are fixed with reversing entries." / empty "No ledger entries yet." / filtered "No entries match." present. Append-only respected: no edit or delete control.
- **Static review:** confirmed issue (F-ADM-016)
- **Metadata title:** "Ledger"; eyebrow "Finance"; description "Every money movement, double-entry. …"

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-ADM-28-01 | (placeholder "Order ref, supplier or memo") | same | field (search) | GET q | always | |
| C-ADM-28-02 | All statuses / gateway clearing / supplier payable / courier payable / platform revenue / unmatched payments | "Filter by status" | select | GET status (= account) | always | names differ from the cards (F-ADM-016) |
| C-ADM-28-03 | Search / Clear | — | submit / link | GET | | |
| C-ADM-28-04 | {order ref} | — | link | `/admin/orders/{id}` (90) | entry has order | |
| C-ADM-28-05 | Previous / Next | — | link | Pager | pages > 1 | |

Money: balance cards `php(balances[a] ?? 0)` for "Gateway clearing", "Owed to suppliers", "Owed to courier (shipping)", "BUYSON revenue", "Unmatched payments" (page.tsx:12-18,58); Debit/Credit `php` (₱0.00 shown on the empty side). Date `date()` only (audit log uses `dateTime`).

### S-ADM-29 `/admin/users` — Users
- **Source:** app/(admin)/admin/users/page.tsx; ./user-actions.tsx; lib/data/admin.ts:344-409
- **Audience / shell:** support (role management: super_admin)
- **Purpose:** find accounts, suspend/reactivate, manage admin sub-roles.
- **Reached from:** nav "Users" (nav.ts:50); audit log target link `?q={id}` (audit/page.tsx:16); messages "Account" link (messages/page.tsx:53)
- **Data / permission:** page check support (28); `canManageRoles = canAdmin(user,"super_admin")` (38); own row shows "This is you" (78-79).
- **States present:** NeedsRole / empty "No accounts yet." / filtered "No accounts match." present.
- **Static review:** confirmed issue
- **Metadata title:** "Users"; eyebrow "Trust operations"

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-ADM-29-01 | All / Active / Suspended | — | tab (link) | `?status=…` | always | |
| C-ADM-29-02 | (placeholder "Email, name, business or account id") | same | field (search) | GET q | always | |
| C-ADM-29-03 | Search / Clear | — | submit / link | GET | | |
| C-ADM-29-04 | Suspend / Reactivate | — | dialog-trigger | S-ADM-30 (user-actions.tsx:50-61) | support, not self | shown on admin rows to support-only admins; DB refuses (F-ADM-012) |
| C-ADM-29-05 | Admin roles | — | dialog-trigger | S-ADM-31 (62-66) | super_admin, not self | |
| C-ADM-29-06 | Previous / Next | — | link | Pager | pages > 1 | |

Cells: name or "(no name)" + email; Role `label(role)` + sub-roles `label()` ("super admin") (F-ADM-040, F-ADM-027); Business; StatusPill; Joined `date()`.

### S-ADM-30 Dialog — Suspend / Reactivate {name}
- **Source:** app/(admin)/admin/users/user-actions.tsx:68-103
- **Audience / shell:** support (admin targets: super_admin)
- **Purpose:** change account status with reason.
- **Reached from:** C-ADM-29-04
- **Data / permission:** `setAccountStatus`; DB support, reason ≥ 3, cannot change self, admin targets need super_admin
- **States present:** title names the person; description "The person is signed out at their next request and cannot buy or sell until reactivated." / "The person can sign in and trade again." present; validation present.
- **Static review:** inspected, no issue

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-ADM-30-01 | (textarea, no visible label) | "Reason" | field | max 500 | always | |
| C-ADM-30-02 | Cancel | — | button | close | always | |
| C-ADM-30-03 | Suspend / Reactivate | — | button | `confirmStatus` | disabled while pending | toasts "Account suspended" / "Account reactivated" |

### S-ADM-31 Dialog — Admin roles for {name}
- **Source:** app/(admin)/admin/users/user-actions.tsx:105-147
- **Audience / shell:** super_admin
- **Purpose:** grant or remove sub-roles.
- **Reached from:** C-ADM-29-05
- **Data / permission:** `changeAdminRole` → `admin_grant_role` / `admin_revoke_role` (super_admin; supplier accounts refused; MFA required for grantee; cannot remove own super_admin)
- **States present:** description "Removing the last role turns this account back into a buyer." / "Granting a role makes this an admin account. Supplier accounts cannot be admins; use a separate account." present; toasts "{role} granted/removed".
- **Static review:** confirmed issue (F-ADM-039, F-ADM-032)

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-ADM-31-01..04 | Grant / Remove (rows "verifier", "support", "finance", "super admin" + "(held)") | "Grant" / "Remove" (role name not in the name) | button ×4 | `changeAdminRole({userId, subRole, grant})` (127-135) | super_admin | one click, including granting super_admin; dialog closes after one change |
| C-ADM-31-05 | Close | — | button | close | always | |

### S-ADM-32 `/admin/settings` — Settings
- **Source:** app/(admin)/admin/settings/page.tsx; ./settings-client.tsx; ./terms-editor.tsx; lib/data/admin.ts:130-185; lib/actions/admin.ts
- **Audience / shell:** nav: super_admin; page: any admin (read); edit per card: settings + terms super_admin, commission finance, synonyms + banned items verifier
- **Purpose:** platform settings (39 keys in `platform_settings`), commission schedule, search synonyms, banned items, agreement terms per return class.
- **Reached from:** nav "Settings" (nav.ts:51) only; no other link (F-ADM-004)
- **Data / permission:** no page sub-role gate; `can` flags (page.tsx:34,36); DB: `admin_update_setting` super_admin, `admin_add_commission_schedule` finance, `admin_add/remove_search_synonym` and `admin_add/remove_banned_term` verifier, `admin_update_terms` super_admin.
- **States present:** Notice "Only super admins can change settings, finance admins can schedule commission and verifiers can edit search synonyms and banned items. Every change is logged." / read-only notes ("Read only. Changing settings needs the super admin role.", "Scheduling a step needs the finance role.", "Changing synonyms needs the verifier role.", "Changing banned items needs the verifier role.") / "No synonyms yet." / "No banned items." present; commission schedule has no empty-state text (empty table) (F-ADM-033).
- **Static review:** confirmed issue
- **Metadata title:** "Settings"; eyebrow "Platform"; description "Business values the app reads instead of hardcoding."

All 39 setting keys are inserted by migrations and read by SQL or app code, except `support_email` (foundation.sql:238, "OPEN ITEM: public support email address."), which nothing reads (F-ADM-046).

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-ADM-32-01 | {setting key with spaces, e.g. "cod max order centavos"} + hint "{description} Now: {converted}. Last changed …" | `aria-label` = same key text | field ×39 (one form each) | `updateSetting` (settings-client.tsx:166-195) | disabled unless super_admin | label `htmlFor="value"` vs input `id={key}`; duplicate ids `value-hint`/`value-error` (F-ADM-018); raw key labels and centavos entry (F-ADM-019) |
| C-ADM-32-02 | (badge) Open item | — | text | — | description starts "OPEN ITEM" | |
| C-ADM-32-03 | Save | — | submit ×39 | per setting | super_admin | no confirmation for fee/COD values (F-ADM-019); same name ×39 |
| C-ADM-32-04 | Rate (%) | — | field (`inputMode="decimal"`, placeholder "0.00") | AddScheduleForm (270-272) | finance | |
| C-ADM-32-05 | Starts on (Philippine time, midnight) | — | field (date) | (273-275) | finance | |
| C-ADM-32-06 | Category (All categories + top-level categories) | — | select | (276-285) | finance | |
| C-ADM-32-07 | Note (optional) | — | field | max 300 | finance | |
| C-ADM-32-08 | Schedule step | — | submit | `addCommissionSchedule(raw, key)` (258-267) | finance | idempotency key kept until success; toast "Commission step scheduled" |
| C-ADM-32-09 | Remove | "Remove {term} and {synonym}" | button | `removeSearchSynonym` (224-233) | verifier | one click |
| C-ADM-32-10 | Word / Also finds | — | field ×2 | SynonymsCard form | verifier | |
| C-ADM-32-11 | Add synonym | — | submit | `addSearchSynonym` | verifier | |
| C-ADM-32-12 | Remove | "Remove {term}" | button | `removeBannedTerm` (124-133) | verifier | one click |
| C-ADM-32-13 | Word or phrase | — | field | BannedTermsCard | verifier | |
| C-ADM-32-14 | Add banned item | — | submit | `addBannedTerm` | verifier | |
| C-ADM-32-15 | (textarea) Standard / Custom / Final sale terms | "{label} terms" | field ×3 (readOnly unless super_admin) | TermsForm (terms-editor.tsx:97-104) | always visible | "n / 5000" counter |
| C-ADM-32-16 | Save | — | button ×3 | `updateTerms` (108-113) | super_admin; disabled unless changed and valid | toast "Terms saved" |

Commission table: Starts (hand-rolled `toLocaleDateString`, settings-client.tsx:72), Category or "All categories", Rate `x.yy%` from bps, Note. Copy: "Steps can only start in the future and are never edited. The rate in force at checkout is frozen on each order." Terms copy "… Drafts: pending legal review."

### S-ADM-33 `/admin/audit` — Audit Log
- **Source:** app/(admin)/admin/audit/page.tsx; lib/data/admin.ts:187-270
- **Audience / shell:** nav: super_admin; page: any admin (RLS returns rows only to super_admin)
- **Purpose:** who changed what; filters.
- **Reached from:** nav "Audit Log" (nav.ts:52)
- **Data / permission:** `requireRole("admin")` only (page.tsx:137); Zod-parsed filters (admin.ts:202-225).
- **States present:** empty "No entries to show." + "Only super admins can read the audit log." / filtered "No entries match." (168-170) present; no NeedsRole gate (F-ADM-007). Append-only respected: no edit or delete control.
- **Static review:** confirmed issue
- **Metadata title:** "Audit Log"; eyebrow "Trust operations"

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-ADM-33-01 | (placeholder "Action, e.g. refund") | "Action contains" | field | GET action, max 40 | always | |
| C-ADM-33-02 | (placeholder "Target id (order, user...)") | "Target id" | field | GET target (exact match) | always | |
| C-ADM-33-03 | (placeholder "Actor name or email") | "Actor name or email" | field | GET actor | always | |
| C-ADM-33-04 | (date) | "From date" | field (date) | GET from (Manila day start) | always | |
| C-ADM-33-05 | (date) | "To date" | field (date) | GET to | always | |
| C-ADM-33-06 | Filter | — | submit | GET | always | |
| C-ADM-33-07 | Clear | — | link | `?` | any filter | |
| C-ADM-33-08 | "{table} · {id first 8}" | — | link | `/admin/orders/{id}`, `/admin/claims/{id}`, `/admin/users?q={id}` (targetHref, 122-127) | orders, claims, profiles | plain text for other tables |
| C-ADM-33-09 | (all actions) | — | link | `?target={id}` (201) | every row | same name each row (F-ADM-032) |
| C-ADM-33-10 | Previous / Next | — | link | `pageHref` (223-230) | pages > 1 | "N entries · page x of y" |

Cells: When `dateTime()`, Action `<code>`, Actor name or 8-char id or "system", Details raw JSON.

### S-ADM-34 `/admin/messages` — Messages
- **Source:** app/(admin)/admin/messages/page.tsx; ./handle-button.tsx; lib/data/admin.ts:441-492
- **Audience / shell:** support (no sidebar item; header icon for support)
- **Purpose:** contact form inbox and claim threads.
- **Reached from:** header icon (workspace-shell.tsx:94); work-queue card (admin.ts:437); DB notifications `'/admin/messages'`
- **Data / permission:** page check support (15); `admin_handle_contact_message` support.
- **States present:** NeedsRole / "No contact messages yet." / "No claims yet." present; contact list capped at 100, claims at 50, not disclosed (F-ADM-034).
- **Static review:** confirmed issue (F-ADM-029)
- **Metadata title:** "Messages"; eyebrow "Support"

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-ADM-34-01 | Mark handled | — | button | `handleContactMessage(id)` (handle-button.tsx:9) | support, open message | one click; toast "Marked handled"; handled ones show pill "Resolved" |
| C-ADM-34-02 | {email} | — | link (mailto) | `mailto:{email}` (51) | always | |
| C-ADM-34-03 | Account | — | link | `/admin/users?q={userId}` (53) | message from a signed-in user | same name each card |
| C-ADM-34-04 | {claim ref} | — | link | `/admin/claims/{id}` (73) | per claim | |
| C-ADM-34-05 | RFQ queue | — | link | `/admin/rfqs` (88) | always (also for non-support) | |

Card: topic label (`CONTACT_TOPICS`) + "Privacy request" tag for `privacy_*`, message, "name · email · Ref … · YYYY-MM-DD HH:mm · Account · Handled …".

### S-ADM-35 `/admin/notifications` — Notifications
- **Source:** app/(admin)/admin/notifications/page.tsx; components/notifications-list.tsx (`side={null}`)
- **Audience / shell:** all admins
- **Purpose:** latest 50 notifications; viewing marks them read.
- **Reached from:** header bell (workspace-shell.tsx:40,176)
- **Data / permission:** `listMyNotifications(null)`; `markNotificationsRead(null)` on mount (notifications-list.tsx:58-64).
- **States present:** empty per tab ("No notifications yet" + "Updates on your orders, quotes and claims show up here.", "No order updates", "No quote or request updates", "No claim updates", "No system notices") present; error toast on mark-read failure present.
- **Static review:** inspected (copy is trader-oriented; shared component, SHR)
- **Metadata title:** "Notifications"; H1 "Notifications", description "Your latest 50 updates, newest first. Opening this page marks them read."

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-ADM-35-01..05 | All (n) / Orders (n) / Quotes & Requests (n) / Claims (n) / System (n) | — | button (aria-pressed) ×5 | client filter (77-88) | always | group `aria-label="Filter notifications"`; "&" in a Title Case label |
| C-ADM-35-06 | {title} + body + time | — ("Unread: " sr-only prefix when unread) | link | `n.link` (126) | internal link | plain row otherwise |

### S-ADM-36 `/admin/account` — My Account
- **Source:** app/(admin)/admin/account/page.tsx; components/account-form.tsx (role "admin", section "all"); components/avatar-upload.tsx
- **Audience / shell:** all admins
- **Purpose:** show held sub-roles; edit own profile and avatar.
- **Reached from:** nav "My Account" (nav.ts:53); header avatar link (workspace-shell.tsx:64)
- **Data / permission:** `requireRole("admin")`, `getMyProfile()`, `saveProfile(raw,"all")`.
- **States present:** Notice "Your admin roles: {roles}" or "none yet. Ask a super admin to grant one." present; field errors and toast "Profile saved" present. No H1 on the page (first heading is the H2 name in AccountForm, account-form.tsx:58) (F-ADM-023).
- **Static review:** confirmed issue
- **Metadata title:** "My Account"

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-ADM-36-01 | avatar upload controls | (see SHR inventory, components/avatar-upload.tsx) | upload | avatar | always | |
| C-ADM-36-02 | Full name | — | field (`autoComplete="name"`, required) | | always | required not marked visually |
| C-ADM-36-03 | Verified email (read-only) | — | field (email, readOnly) | | always | |
| C-ADM-36-04 | Contact mobile | — | field (tel, placeholder "09XXXXXXXXX") | | always | |
| C-ADM-36-05 | Business / store name | — | field (placeholder "Optional for individual buyers") | | always | buyer copy (F-ADM-023) |
| C-ADM-36-06 | Industry | — | field | | always | |
| C-ADM-36-07 | City / municipality | — | field | | always | |
| C-ADM-36-08 | Province / region | — | field | | always | |
| C-ADM-36-09 | Business website (HTTPS) | — | field (url) | | always | |
| C-ADM-36-10 | About your business (optional) | — | field (textarea, placeholder "Describe your business and sourcing interests") | | always | |
| C-ADM-36-11 | Save profile | — | submit | `saveProfile` | disabled while pending | |
| C-ADM-36-12 | privacy notice | — | link | `/privacy` (account-form.tsx:112) | always | |

Side card: role chip "admin" (CSS `capitalize`), StatusPill, "Last updated: YYYY-MM-DD", "Your account type and sign-in email cannot be changed here.", "Profile n% complete" + progress + "Add: …".

---

## Findings

| ID | Where (surface / control, file:line) | Role / state / viewport | Expected | Actual | Impact | P | Disposition (proposed) | Status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| F-ADM-001 | S-ADM-26 / C-ADM-26-05, S-ADM-27; payouts/page.tsx:83, release-payout.tsx:30-62; DB `admin_release_payout` (20261201135935_money_audit_payouts_and_ledger.sql:90-127) | finance; scheduled payout whose `scheduled_at` is in the future | Payouts release 7 days after delivery (CLAUDE.md business rules); a payout still in its hold should not be releasable, or the dialog should warn and show the scheduled date | "Mark released" shows for every `scheduled` payout regardless of date; the dialog never shows the scheduled date; the RPC has no `scheduled_at <= now()` check | Supplier can be paid before the claim window that the hold protects | P1 | gate (needs owner decision on early release) | confirmed issue |
| F-ADM-002 | S-ADM-25 / C-ADM-25-05 unmatched-refund.tsx:13-26; C-ADM-25-09 refund-actions.tsx:10-21 | finance | Refunds that move money confirm first, naming the payment and amount | "Refund in full" sends a full gateway refund on one click; "Send again" creates a new refund with a fresh idempotency key on one click; neither names the amount | Accidental money movement; no chance to check the payment | P1 | repair (confirm dialog naming payment ref and amount) | confirmed issue |
| F-ADM-003 | S-ADM-15; transactions/page.tsx:11-26; nav.ts:42; dashboard-overview.tsx:32; RLS deals.sql:873-878 | finance-only (and verifier via overview quick action) | Nav shows only pages the sub-role can use, or the page shows NeedsRole | Nav shows "Transactions" to finance, but selections are support-only; the page has no role check and shows "No selections recorded yet." | Finance is told there are no transactions when it simply cannot see them | P2 | repair (align nav to support or widen RLS; add NeedsRole) | confirmed issue |
| F-ADM-004 | S-ADM-32; nav.ts:51; settings/page.tsx:27,34 | finance (commission), verifier (synonyms, banned items) | Every sub-role that can act on a page can reach it from the nav | "Settings" nav item is `roles: ["super_admin"]`, yet finance schedules commission and verifiers edit synonyms and banned items only on this page; no other link exists | Finance and verifiers cannot find their tools without typing the URL | P1 | repair (nav roles `["finance","verifier"]` or move those cards) | confirmed issue |
| F-ADM-005 | S-ADM-18 / C-ADM-18-07, -11, -13, -15, -17; courier-support-forms.tsx:127-168, record-return.tsx:183-219 | support | Irreversible order-status and money actions confirm, naming the order and the consequence | "Release Booking Claim", "Record Courier Booking" (may auto-refund excess shipping, delivery.ts:367-371), "Void Courier Booking", "Mark Delivered" (starts payout hold) and "Record Returned Parcel" (cancels order, refunds stock orders) run on one click after a reason; outline styling, no confirmation | Wrong click changes order status and money with no undo | P1 | repair (confirm dialog per action) | confirmed issue |
| F-ADM-006 | nav.ts:44,46 vs claims/page.tsx:35 and shipments/page.tsx:74 | finance-only | Nav and page agree | Claims and Shipments nav items are support-only, but both pages admit finance (and RLS returns rows to finance) | Finance has working pages with no nav entry | P2 | repair (add finance to nav roles, or gate pages to support) | confirmed issue |
| F-ADM-007 | S-ADM-33; audit/page.tsx:137,149-170 | verifier, support, finance | Pages hidden from a sub-role show NeedsRole (as orders/payouts/ledger do) | No sub-role check; non-super admins get the filter form, "No entries to show." and, after filtering, "No entries match." | Permission-denied disguised as empty or no-match | P2 | repair (NeedsRole "super admin" before filters) | confirmed issue |
| F-ADM-008 | S-ADM-12 rfqs/[id]/page.tsx:15-18; S-ADM-20 claims/[id]/page.tsx:131-132 | non-support on RFQ detail; verifier on claim detail | Permission-denied state | RLS hides the row and the page calls `notFound()` | Admin is told the record does not exist | P2 | repair (check sub-role first, show NeedsRole) | confirmed issue |
| F-ADM-009 | S-ADM-04; no `app/(admin)/admin/not-found.tsx`; app/not-found.tsx:9-23 | any admin, bad id | Not-found inside the admin shell with a way back to the admin list | Root not-found renders with the public SiteHeader/Footer, offering "Browse the marketplace" and "Go home" | Admin is dropped out of the workspace | P2 | repair (admin not-found boundary) | confirmed issue |
| F-ADM-010 | S-ADM-05 / C-ADM-05-01..04; dashboard-overview.tsx:15,29-33 | verifier, finance, support | Quick links filtered by sub-role like the nav | CTA "View review queue" and quick actions "Review supplier accounts", "Review sourcing requests", "Track transactions" show to every admin; two of them point to `/admin/rfqs` | Links to pages the admin cannot use; duplicate links | P2 | repair (filter with `canAdmin`; drop duplicate) | confirmed issue |
| F-ADM-011 | S-ADM-06 products/page.tsx:22-34; S-ADM-13 suppliers/page.tsx:26-39; S-ADM-09 rfqs/page.tsx:18-33 | non-verifier (products, suppliers); non-support (rfqs) | Consistent rule: either gate before loading data (orders/payouts pattern) or show read-only on purpose | Nav hides these pages, but the pages load and show full product and applicant details (incl. owner name and email) to any admin with a banner | Inconsistent sub-role boundary; applicant PII visible to finance/support without an evident need | P2 | gate (needs owner decision on read access) | confirmed issue |
| F-ADM-012 | S-ADM-29 / C-ADM-29-04; users/page.tsx:77-89; DB foundation.sql:417-419 | support-only, admin target row | Controls that the database will refuse are hidden or explained | "Suspend" shows on admin accounts; the RPC answers "Only a super admin can change an admin account" | Failed action after typing a reason | P2 | repair (hide for admin rows unless super_admin) | confirmed issue |
| F-ADM-013 | S-ADM-20 / C-ADM-20-08, -09; claims/[id]/page.tsx:281-286; claim-thread.tsx:17-19,80 | admin; closed claims; finance | Admin placeholder; no composer on closed claims; composer only for roles that can post | `viewer` not passed, so placeholder reads "Write to the supplier or BUYSON support"; `closed` not passed, so closed claims get a composer ("This claim is closed" on send); finance sees the composer but the DB returns "Claim not found" | Wrong addressee copy; failed sends with misleading error | P2 | repair (pass `viewer="admin"`, `closed`, hide for non-support) | confirmed issue |
| F-ADM-014 | S-ADM-12; components/rfq-detail.tsx:256-258 (consumer: admin RFQ detail) | admin (also buyer/seller, SHR) | Accurate privacy statement | "Only you and this supplier can see this conversation." is shown to support, who is reading it; support can read every thread by RLS | False privacy claim | P2 | clarify (reword; group with SHR) | confirmed issue |
| F-ADM-015 | S-ADM-25; payments/page.tsx:156 | finance, support | Unknown fee shown as unknown | `php(p.feeCentavos ?? 0)` prints ₱0.00 when the fee is null; `php(null)` would print "Not provided" | Zero and unknown fees look the same | P2 | repair | confirmed issue |
| F-ADM-016 | S-ADM-28 / C-ADM-28-02; ledger/page.tsx:64; list-controls.tsx:30-37 | finance | Account filter labelled as an account filter with the same names as the cards | Select is named "Filter by status", first option "All statuses", options "gateway clearing", "supplier payable"… while cards say "Owed to suppliers", "BUYSON revenue" | Two names per account; filter mislabelled | P2 | repair (`ListFilters` label prop; reuse ACCOUNT_NAME) | confirmed issue |
| F-ADM-017 | S-ADM-17 refund-form.tsx:55-57; S-ADM-07 review-buttons.tsx:58; S-ADM-14 supplier-review-buttons.tsx:14-18; S-ADM-10 rfq-queue-actions.tsx:17-25; S-ADM-23 hide-review.tsx:50-52 | finance, verifier, support | Confirmation names the object and the consequence | Titles "Refund order", "Reject listing"/"Take down live listing", "Reject application"/"Suspend supplier"/"Restrict supplier", "Reject RFQ", "Hide this review?" name no order ref, product, supplier or RFQ; suspend/restrict never say what happens to listings and orders | Easy to act on the wrong row from a list | P2 | repair | confirmed issue |
| F-ADM-018 | S-ADM-32 / C-ADM-32-01; settings-client.tsx:176-185; components/form.tsx:110-122 | screen reader, keyboard | Each setting's label, hint and error belong to its own input | `Field name="value"` renders `<label for="value">` but the input is `id={key}`; every one of the 39 forms emits `id="value-hint"` (and `value-error`), so each input's `aria-describedby` resolves to the first setting's hint | Wrong hint read for 38 settings; clicking a label does nothing | P2 | repair | confirmed issue |
| F-ADM-019 | S-ADM-32 / C-ADM-32-01, -03; settings-client.tsx:155-195 | super_admin | Money settings entered in pesos; settings that change fees or switch COD on confirm, and COD warns that it needs an owner decision (CLAUDE.md: COD off) | Labels are raw keys ("cod max order centavos", "fee card bps"); values are typed in centavos/bps (hint converts); "Save" applies at once; nothing warns that `cod_max_order_centavos` > 0 turns COD on | Mis-typed fee or accidental COD enablement | P2 | clarify + gate | confirmed issue |
| F-ADM-021 | S-ADM-08; nav.ts:39; promotions/page.tsx | all admins | Nav shows only working features | "Campaigns" opens "Coming soon … nothing can be saved here"; nav says "Campaigns", title "Homepage Campaigns", eyebrow "Home page merchandising" | Dead nav item | P2 | remove (or gate until built; needs owner decision) | confirmed issue |
| F-ADM-022 | S-ADM-09, S-ADM-10, S-ADM-11; rfq-queue-actions.tsx:57-75; save_rfq still sets `under_review` (20261112105243_deals.sql, save_rfq) | support | Owner decision 2026-11-24 (project memory "RFQs go live, no approval"): no BUYSON approval of requests and no manual matching | Queue still offers Approve / Needs information / Reject on `under_review`, and "Manual match" | Feature contradicts a recorded owner decision | P2 | needs owner decision (remove or retain) | confirmed issue |
| F-ADM-023 | S-ADM-36; account/page.tsx:30-36; account-form.tsx:45-49,105-166 | all admins | Staff account page without trading copy, with an H1 | Admin gets "Suppliers you order from or select in an RFQ see your name, business name, email and mobile number…", business/industry/"About your business" fields ("Describe your business and sourcing interests"), "Profile n% complete. Add: business name, industry…", and no H1 | Irrelevant tasks and false statements for staff | P2 | clarify (admin variant) | confirmed issue |
| F-ADM-024 | S-ADM-05; dashboard-overview.tsx:69-72,87-88,149 | all admins | Admin-appropriate copy | "Make your next business move", "Your business at a glance", "Notifications about your sourcing activity will appear here."; H1 "Good to see you, ." when the profile has no name | Trader copy in staff workspace | P3 | clarify | confirmed issue |
| F-ADM-025 | S-ADM-01 / C-ADM-01-01, -02; workspace-shell.tsx:118-132 | all admins | Logo keeps the admin in the admin hub (comment at line 118 says each hub's logo stays in that hub) | Admin logo goes to `/` and the bar offers "Back to Marketplace" | Leaves the workspace; marketplace is not an admin task | P3 | repair | confirmed issue |
| F-ADM-026 | page metadata vs nav vs H1: products/page.tsx:12,29; suppliers/page.tsx:12,35; transactions/page.tsx:9,21; rfqs/page.tsx:12,29; promotions/page.tsx:3; page.tsx:3; orders/page.tsx:10 | all | One name per page; admin tab titles distinguishable | "Review Products" / "Product Review" / "Review Product Listings"; "Supplier Reviews" / "Supplier Review"; "Transactions" / "Recorded Supplier Selections"; "RFQ Queue" / "RFQ Review Queue"; "Campaigns" / "Homepage Campaigns"; tab titles "Overview · BUYSON", "Orders · BUYSON" identical to buyer/seller pages | Hard to orient and to tell tabs apart | P3 | consolidate | confirmed issue |
| F-ADM-027 | Casing across ADM (style guide: Title Case for primary buttons, tabs, headings; Sentence case for cells and pills; no CSS `capitalize`) | all | House style | Sentence-case primary buttons ("Send refund", "Mark released", "Take down", "Start review", "Submit decision", "Schedule step", "Add synonym", "Add banned item", "Hide review", "Send RFQ invitations", "Refund in full", "Try again", "Admin roles") while courier buttons are Title Case ("Record Courier Booking", "Mark Delivered"); sentence-case tabs ("Pending review", "Review queue", "Under review", RFQ tabs) and headings ("Platform settings", "Commission schedule", "Refunds needing action", "Decide this claim", "Payment and refunds"); lowercase `label()` in cells, history, filter options and roles ("in production", "super admin", "damage", "manual", "system"); CSS `capitalize` on "admin hub" (workspace-shell.tsx:134) and role chip (account-form.tsx:61) | Inconsistent look; style guide violated | P3 | repair | confirmed issue |
| F-ADM-028 | orders/page.tsx:16, payments/page.tsx:71, orders/[id]/page.tsx:22; list-controls.tsx:94; claims/page.tsx:39 | support | Labels that fit everyone who uses the page | Eyebrow "Finance" on pages support also uses; NeedsRole text "finance or support" here, "support or finance" on Claims | Minor confusion | P3 | clarify | confirmed issue |
| F-ADM-029 | products tabs vs pill (products/page.tsx:16 vs StatusPill "Approved"); messages HandleButton "Mark handled" vs pill "Resolved" (messages/page.tsx:46) and "Handled …" text (54) | verifier, support | Status label matches its action and backend value | Tab "Live" filters `approved` rows shown as "Approved"; a handled contact message shows the claim status word "Resolved" | Two words for one state | P3 | clarify | confirmed issue |
| F-ADM-030 | S-ADM-15; transactions/page.tsx:36-70,79 | support | Useful columns and links | Status column always "Recorded" (only selection status); "Not paid" when there is no order or only a cancelled one; RFQ ref unlinked and raw UUID fallback; buyer cell "Name, " when no business; no search; pager hidden on one page unlike other lists | Low-information table | P3 | repair | confirmed issue |
| F-ADM-031 | S-ADM-24; shipments/page.tsx:26,54,91-106 | finance, support | No dead columns; each row once | COD column though COD is off (`cod_max_order_centavos` = 0) so always "—"; problem shipments listed in the problem table and again in the main list | Noise | P3 | remove / consolidate | confirmed issue |
| F-ADM-032 | C-ADM-12-02 "Invite", C-ADM-22-03 "Hide"/"Unhide", C-ADM-31-01..04 "Grant"/"Remove", C-ADM-16-06 "Refund", C-ADM-26-05 "Mark released", C-ADM-09-06 "View", C-ADM-06-08 "Full preview", C-ADM-33-09 "(all actions)", C-ADM-34-03 "Account", C-ADM-34-01 "Mark handled", C-ADM-32-03 "Save" ×39 | screen reader | Repeated row actions name their row (as banned-term and synonym Remove buttons already do) | Identical accessible names in every row | Screen-reader users cannot tell rows apart from a links/buttons list | P3 | repair | confirmed issue |
| F-ADM-033 | refund-form.tsx:20-23; settings-client.tsx:72,74,159 | finance, super_admin | Shared helpers (`centavosToInput`, `date`) | `pesosText` duplicates `centavosToInput`; commission start date hand-formatted with `toLocaleDateString`; bps→% written twice; commission table has no empty-state text | Drift risk | P3 | consolidate | confirmed issue |
| F-ADM-034 | listAdminReviews limit 200 (admin-money.ts:443-447); listContactMessages 100 (admin.ts:464); listClaimThreads 50 (admin.ts:489); RFQ pager count (deals.ts:228-236) | support | Lists say when they are truncated; counts match what is shown | Silent caps; RFQ "N results" excludes the unpaged review-queue rows | Older items invisible without notice | P3 | clarify | confirmed issue |
| F-ADM-035 | S-ADM-25; payments/page.tsx:116,131,133,189 | support; finance | Consistent terms; no empty columns | Placeholder "Gateway ref" vs column "Provider ref"; "Action" column header shown to support with no controls; heading "Refunds" lists only succeeded refunds | Minor confusion | P3 | clarify | confirmed issue |
| F-ADM-036 | S-ADM-18; orders/[id]/page.tsx:118-121 | support, finance | Plain terms | "Courier booking: No claim" / "In progress or unknown since …" uses "claim" (an internal lock) next to buyer claims on the same page | Term collision | P3 | clarify | confirmed issue |
| F-ADM-037 | S-ADM-18; orders/[id]/page.tsx (no RefundForm) vs orders/page.tsx:74-78 | finance | Refund available where the order is reviewed | Refund only from the list row; the detail page (with refunds and claims) has none | Extra navigation for a core finance task | P3 | repair | confirmed issue |
| F-ADM-038 | S-ADM-13 / C-ADM-13-06..08; suppliers/page.tsx:36; supplier-review-buttons.tsx:62-82 | verifier | Status-changing actions confirm; copy uses the backend word | "Verify", "Reactivate", "Start review" act on one click; description says "Approve only companies…" while the status and button say "Verify"/"Verified" | Accidental verification; mixed terms | P3 | repair + clarify | confirmed issue |
| F-ADM-039 | S-ADM-31; user-actions.tsx:116-138 | super_admin | Granting `super_admin` (or any role) confirms and names the role in the button | "Grant"/"Remove" act on one click; buttons do not include the role name | Privilege change by mis-click | P2 | repair | confirmed issue |
| F-ADM-040 | S-ADM-29; users/page.tsx:69 | support | Role column reflects the one-account model (every account buys and sells, owner decision 2026-11-11) | Shows sign-up role "buyer"/"supplier"/"admin" (lowercase) | Implies a buyer cannot sell | P3 | clarify | confirmed issue |
| F-ADM-042 | review-buttons.tsx:196-209; supplier-review-buttons.tsx:222-234; rfq-queue-actions.tsx:196-207; courier-support-forms.tsx:105-116; record-return.tsx:201-213; user-actions.tsx:181-192; decide-claim.tsx:99-103 | screen reader | Errors linked with `aria-describedby`; reason fields with visible labels | `role="alert"` paragraphs are not referenced by the field; most reason textareas have only `aria-label` (no visible label); outcome radio error not tied to the group | Field-level error context lost after the alert | P3 | repair | confirmed issue |
| F-ADM-044 | S-ADM-20; claims/[id]/page.tsx:147-156,198,249-250; decide-claim.tsx:106-108 | support, finance | Back link; formatted quantity with unit; plain terms; fields relevant to the chosen outcome | No link back to Claims; `{i.quantity} ×` without `qty()` or unit; "RA number" unexplained; "Yes, paid by buyer" raw value; refund amount field shown for Replacement and Decline | Minor friction | P3 | repair | confirmed issue |
| F-ADM-045 | S-ADM-12; rfqs/[id]/page.tsx:26-58 | support | Page H1 first, then actions | Action buttons and "Suggested suppliers" render above the RfqDetail H1; "Score {n}" unexplained | Heading order and meaning unclear | P3 | repair | confirmed issue |
| F-ADM-046 | S-ADM-32; `support_email` (20261109141047_foundation.sql:238) | super_admin | Every setting on the page is read somewhere | `support_email` is editable but nothing reads it (OPEN ITEM per CLAUDE.md) | Saving it has no effect | P3 | retain (needs owner decision; already an open item) | confirmed issue |

**Inspected, no issue (selected):** ledger and audit log offer no edit/delete (append-only respected); every admin money cell uses `php` with integer centavos (exceptions noted in F-ADM-015, F-ADM-033); dates use Manila `date`/`dateTime`; claim decision dialog (S-ADM-21) and payout dialog (S-ADM-27) name amount and party; suspend dialog (S-ADM-30) names the person and consequence; every mutation is enforced by a `has_admin_role` check in its RPC (listed in the matrix).

---

## Terminology seen

| Concept | Exact words used | Where (file:line) |
| --- | --- | --- |
| Workspace | "admin hub" (CSS-capitalized); "Your BUYSON admin space"; "Workspace overview"; nav names "Workspace" / "Workspace mobile"; "Loading your workspace…" | workspace-shell.tsx:135; dashboard-overview.tsx:69,88; workspace-nav.tsx:45,63; role-guard.tsx:37 |
| Seller vs supplier | "Supplier" everywhere ("Supplier Reviews", "Supplier", "Owed to suppliers", "Supplier reply", "Supplier response", "Paid back by supplier"); "seller", "vendor" not used | nav.ts:41; ledger/page.tsx:14; reviews/page.tsx:65; claims/[id]/page.tsx:232,246 |
| Supplier approval | "Verify" / "Verified" / "Reactivate"; "Approve only companies…"; "admin-approved suppliers"; "Approve a supplier first." | supplier-review-buttons.tsx:73,80; suppliers/page.tsx:36; rfq-queue-actions.tsx:150,162 |
| Buyer | "Buyer", "buyer" | orders/[id]/page.tsx:59; claims/[id]/page.tsx:176 |
| Request | "RFQ", "RFQ Queue", "RFQ Review Queue", "Review sourcing requests", "requests to review", "Sourcing request · {ref}", "Sourcing request conversations", "RFQ number or product" | nav.ts:40; rfqs/page.tsx:29; dashboard-overview.tsx:31; admin.ts:433; rfq-detail.tsx:105; messages/page.tsx:88 |
| Quote / offer | "Negotiation history", "counteroffers", "Quotes & Requests" (notifications tab) | rfq-detail.tsx:239,250; notifications-list.tsx:31 |
| Selection | "Recorded Supplier Selections", "No selections recorded yet." | transactions/page.tsx:21,26 |
| Order | "Order", "Orders", "Order Details", "order ref" | orders/page.tsx:17; orders/[id]/page.tsx:14 |
| Claim / return / refund | "Claim", "escalated claim", "Decide this claim", "Refund", "Refund order", "Refund in full", "Send again", "Retry", "Return required", "Record Returned Parcel", "Ask for the item back", "RA number", "Restocking fee", "Paid back by supplier" | claims/page.tsx:31; decide-claim.tsx:84,112; refund-form.tsx:56; unmatched-refund.tsx:24; record-return.tsx:46; claims/[id]/page.tsx:240-250 |
| Payout | "Payouts", "Mark released", "Mark payout released", "scheduled payout", "Transfer reference" | nav.ts:48; release-payout.tsx:37,43,59; admin.ts:436 |
| Ledger accounts | "Gateway clearing", "Owed to suppliers", "Owed to courier (shipping)", "BUYSON revenue", "Unmatched payments" (cards) vs "gateway clearing", "supplier payable", "courier payable", "platform revenue" (filter) | ledger/page.tsx:12-18,64 |
| Payment refs | "Gateway ref", "Provider ref", "payment ref", "Lalamove order ID", "Tracking ref", "Transfer reference" | payments/page.tsx:116,131; orders/page.tsx:37; orders/[id]/page.tsx:89,128; courier-support-forms.tsx:49 |
| Cart | not present in ADM | — |
| Messages | "Messages" (icon, page), "Contact messages", "Claim threads", "Conversation", "Message", "Send message" | workspace-shell.tsx:94; messages/page.tsx:23,32,65; rfq-detail.tsx:254; claim-thread.tsx:82,87 |
| Notifications | "Notifications", "Recent updates", "Stay in the loop", "All caught up." | notifications/page.tsx:49; dashboard-overview.tsx:127-148 |
| Account / profile | "My Account", "My account: {name}", "Personal and business details", "Save profile", "Your admin roles:" | nav.ts:53; workspace-shell.tsx:64; account-form.tsx:46; account/page.tsx:32 |
| Storefront | "supplier storefronts" | reviews/page.tsx:18; hide-review.tsx:52 |
| Product moderation | "Review Products", "Product Review", "Review Product Listings", "Pending review", "Live", "Take down", "Full preview", "Indicative price", "Quote only", "Return class" | nav.ts:38; products/page.tsx:12,29,15-16,48,61,118; review-buttons.tsx:51 |
| Admin sub-roles | "verifier", "support", "finance", "super admin" (lowercase via `label()`); "Needs the {role} role. Ask a super admin to grant it." | user-actions.tsx:111,121; list-controls.tsx:94 |
| Status words | Pills via `sentence()`: "Pending", "Under review", "Verified", "Approved", "Rejected", "Suspended", "Restricted", "Paid", "Pending payment", "In production", "Needs review", "Scheduled", "Released", "Escalated", "Resolved", "Recorded", "Succeeded", "Failed"; lowercase via `label()`: "in production", "escalated", "damage"; "Not paid", "Check before release", "Open item", "Privacy request", "(held)", "Already invited", "manual", "system" | common.tsx:50-62; orders/[id]/page.tsx:106,149,265; transactions/page.tsx:69; payouts/page.tsx:65 |
| Primary action verbs | Approve, Reject, Take down, Verify, Start review, Reactivate, Suspend, Restrict, Send refund, Refund in full, Retry, Send again, Mark released, Mark handled, Mark Delivered, Record Courier Booking, Void Courier Booking, Release Booking Claim, Record Returned Parcel, Submit decision, Hide review, Unhide, Invite, Send RFQ invitations, Manual match, Grant, Remove, Save, Schedule step, Add synonym, Add banned item, Search, Filter, Clear, Try again, Log Out | per control tables |
| Peso format | `php()` → "₱1,250.00", "-₱5.00"; null → "Not provided"; inputs "Amount (pesos)", "Booked price (₱)", "Refund amount (pesos)", "Rate (%)"; hint "For example 1250.00" | lib/format.ts:5-13; refund-form.tsx:60; courier-support-forms.tsx:53; decide-claim.tsx:106 |
| Date format | `date()` "YYYY-MM-DD", `dateTime()` "YYYY-MM-DD HH:mm" (Asia/Manila); "Starts on (Philippine time, midnight)"; audit "date (Philippine time)" | lib/format.ts:45-50; settings-client.tsx:273; audit/page.tsx:146 |

## Reached-from index (grep of `/admin` hrefs in app, components, lib)

`/admin` nav.ts:37 · `/admin/account` nav.ts:53, workspace-shell.tsx:64 · `/admin/audit` nav.ts:52 · `/admin/claims` nav.ts:44, admin.ts:434 · `/admin/claims/[id]` claims/page.tsx:84, messages/page.tsx:73, orders/[id]/page.tsx:105, audit/page.tsx:15 · `/admin/ledger` nav.ts:49 · `/admin/messages` workspace-shell.tsx:94, admin.ts:437 · `/admin/notifications` workspace-shell.tsx:40,176 · `/admin/orders` nav.ts:43, orders/[id]/page.tsx:50 · `/admin/orders/[id]` orders, payments (×2), payouts, ledger, shipments, claims, claims/[id], reviews, transactions, audit · `/admin/payments` nav.ts:47, admin.ts:435 · `/admin/payouts` nav.ts:48, admin.ts:436 · `/admin/products` nav.ts:38, admin.ts:432 · `/admin/promotions` nav.ts:39 · `/admin/reviews` nav.ts:45 · `/admin/rfqs` nav.ts:40, dashboard-overview.tsx:15,31, messages/page.tsx:88, rfq-detail.tsx:38, admin.ts:433 · `/admin/rfqs/[id]` rfq-queue-actions.tsx:91 · `/admin/settings` nav.ts:51 only · `/admin/shipments` nav.ts:46 · `/admin/suppliers` nav.ts:41, dashboard-overview.tsx:30, admin.ts:431 · `/admin/transactions` nav.ts:42, dashboard-overview.tsx:32 · `/admin/users` nav.ts:50, audit/page.tsx:16, messages/page.tsx:53. Database notifications also link to `/admin/payments`, `/admin/payouts`, `/admin/shipments`, `/admin/messages`, `/admin/suppliers`, `/admin/products`, `/admin/claims/{id}`, `/admin/rfqs/{id}`, `/admin/orders/{id}` (supabase/migrations).
