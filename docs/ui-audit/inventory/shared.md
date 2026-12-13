# Inventory: SHR (shells, shared components, lib copy)

Baseline commit `2ad71ef`. Static review only (files read, no browser). Family `SHR`.
Skipped on purpose (other agents): `components/buyer-dashboard.tsx`, `components/supplier-dashboard.tsx`, `components/logo-sync.tsx`.

House style observed: `docs/style-guide.md` sets Title Case for navigation, page titles and primary buttons/CTAs, sentence case for body, form labels, toasts, status pills. `lib/format.ts` has `titleCase()` and `sentence()`; the guide forbids the CSS `capitalize` class (used at `components/workspace-shell.tsx:134`, `components/account-form.tsx:61`, `components/rfq-detail.tsx:443`). Shared components mostly use sentence case for buttons ("Send offer", "Message supplier", "Request quote"), which departs from the guide's Title Case for CTAs; the nav arrays follow Title Case (checked by `lib/casing.test.ts`).

Shared formatters (lib/format.ts): `php()` money (integer centavos, `null` -> "Not provided"), `toCentavos()`, `centavosToInput()`, `qty()`, `fileSize()`, `date()` (YYYY-MM-DD, Asia/Manila, null -> "—"), `dateTime()` (YYYY-MM-DD HH:mm 24 h), `label()` (snake_case -> lowercase words), `titleCase()`, `sentence()`; plus `percentLabel()` / `bpsToPercentInput()` in lib/offers.ts.

---

## 1. Shells

### S-SHR-01 Root layout (`app/layout.tsx`)
- **Source:** app/layout.tsx, components/flash-toast.tsx, lib/flash.ts, components/ui/sonner.tsx
- **Audience / shell:** every page
- **Purpose:** html/body, skip link, toast host, one-time flash toast after server redirects.
- **Reached from:** n/a (root)
- **Data / permission:** none; FlashToast reads the `tulay_flash` cookie (lib/flash.ts:2) and clears it.
- **States present:** n/a. Metadata: title template `"%s · BUYSON"`, default `"BUYSON"` (app/layout.tsx:18); `lang="en-PH"`.
- **Static review:** inspected

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-SHR-01-01 | Skip to content | — | link | `#main` | visible on focus only (app/layout.tsx:31-36) | every shell provides `id="main"` (public layout div, workspace `<main>`) |
| C-SHR-01-02 | (toast) "Email confirmed. Welcome to BUYSON!" / "Signed in. Welcome back!" / "Password updated. You're signed in." | — | toast | lib/flash.ts:5-7 | after a redirect that set the flash cookie | FLASH_ERRORS is empty (lib/flash.ts:10) |

### S-SHR-02 Public header, desktop (md and up) — `SiteHeader`
- **Source:** components/site-header.tsx:192-240, components/header-search.tsx, components/mega-menu.tsx, components/messages-menu.tsx, components/mobile-menu.tsx (MainNavLinks), components/nav.ts:378-402, lib/mode.ts
- **Audience / shell:** used by app/(public)/layout.tsx, app/(auth)/layout.tsx, app/(ai)/layout.tsx. Four variants: signed out, signed in buying mode, signed in selling mode, admin.
- **Purpose:** brand, product search, category mega menu, main ribbon, account icons.
- **Reached from:** every public, auth and AI page.
- **Data / permission:** getSessionUser, `tulay_mode` cookie via `sessionMode()` (site-header.tsx:23-27: cookie, else supplier role -> selling, else buying; admin -> null), getCart, getCatalogOverview (Services shown only if live; on read failure shown), countLiveByCategory.
- **States present:** static fallback renders the signed-out ribbon and Sign in/Create Account until the session streams in (site-header.tsx:206-216, 232). No loading text.
- **Static review:** inspected

Variant matrix (what differs):

| Element | Signed out | Buying mode | Selling mode | Admin |
| --- | --- | --- | --- | --- |
| Logo "BUYSON" | -> `/` | -> `/` | -> `/` | -> `/` |
| Search | yes | yes | yes | yes |
| Cart pill | no | yes (`/buyer/cart`) | **hidden** (site-header.tsx:170) | no |
| Messages | — (none on desktop) | dropdown, buyer side only (`side="buyer"`) | dropdown, **all chats** both sides (`side=null`, site-header.tsx:100) | plain link `/admin/messages` |
| Account icon | — | `/buyer` (overview, not the account page) | `/supplier` (overview) | `/admin` |
| Sign in / Create Account | yes | no | no | no |
| Ribbon request link | both "Post a Request" and "Buyer Requests" | "Post a Request" only | "Buyer Requests" only | both |
| Mode indicator / switch | — | **none** | **none** | — |

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-SHR-02-01 | BUYSON (with logo mark) | — | link | `/` | always (site-header.tsx:197-203) | mark is aria-hidden; text visible at all widths |
| C-SHR-02-02 | Search products (placeholder) | Search products | field (combobox) | suggestions; submit -> `/marketplace?q=` | md+ in row 1 (site-header.tsx:204) | header-search.tsx:439-460, maxLength 140 |
| C-SHR-02-03 | Search | — | submit | `/marketplace?q=<q>` or `/marketplace` | always | header-search.tsx:461-464 |
| C-SHR-02-04 | (suggestion option) e.g. "T-shirts · in Categories", "<title> · Products" | option text | option | `/marketplace?category=<slug>` or `/marketplace?q=<title>` | ≥2 chars typed, max 6 (header-search.tsx:394-402) | listbox "Suggestions" |
| C-SHR-02-05 | Cart (badge = line count) | "Cart" / "Cart, N line(s)" | link | `/buyer/cart` | signed in, non-admin, mode ≠ selling (site-header.tsx:170) | label text hidden below md; count uncapped here (workspace caps at 99+) |
| C-SHR-02-06 | Messages (badge) | "Messages" / "Messages, N unread" | dialog-trigger | opens chat dropdown (S-SHR-08) | signed in non-admin, md+ (ICON_ITEM `hidden md:flex`, site-header.tsx:83) | |
| C-SHR-02-07 | Messages | — | link | `/admin/messages` | admin, md+ (site-header.tsx:89-93) | |
| C-SHR-02-08 | Account | — | link | `/buyer`, `/supplier` or `/admin` (site-header.tsx:69,103-106) | signed in, md+ | goes to the hub **overview**, not `/…/account` |
| C-SHR-02-09 | Sign in | — | link | `/login` | signed out, md+ (site-header.tsx:129-131) | |
| C-SHR-02-10 | Create Account | — | link | `/register` | signed out, md+ (site-header.tsx:132-134) | |
| C-SHR-02-11 | All Categories | — | button (disclosure) | toggles mega menu (S-SHR-06) | md+ row 2 | aria-expanded/controls (mega-menu.tsx:254-264) |
| C-SHR-02-12 | Home | — | link | `/` | always (nav.ts:384) | ribbon `nav aria-label="Main"` |
| C-SHR-02-13 | ✨ AI Mode | AI Mode (sparkle aria-hidden) | link | `/search` | always (nav.ts:385) | |
| C-SHR-02-14 | Products | — | link | `/marketplace` | always | |
| C-SHR-02-15 | Services | — | link | `/marketplace?type=service` | only when a service listing is live (nav.ts:398) | |
| C-SHR-02-16 | Suppliers | — | link | `/suppliers` | always | |
| C-SHR-02-17 | Post a Request | — | link | `/buyer/rfqs/new` | not in selling mode (nav.ts:400) | |
| C-SHR-02-18 | Buyer Requests | — | link | `/requests` | not in buying mode (nav.ts:399) | |
| C-SHR-02-19 | How It Works | — | link | `/how-it-works` | always | |

### S-SHR-03 Public header, phone (below md) + `MobileMenu` drawer
- **Source:** components/site-header.tsx:205-221, components/mobile-menu.tsx:394-436, components/ui/dialog.tsx
- **Audience / shell:** same layouts as S-SHR-02, below 768 px.
- **Purpose:** compact header: logo, hamburger, (cart for buyers), full-width search in a second row; drawer with every ribbon link plus utility links.
- **Reached from:** every public/auth/AI page on phones.
- **Data / permission:** as S-SHR-02.
- **States present:** static fallback = signed-out drawer (site-header.tsx:207).
- **Static review:** inspected

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-SHR-03-01 | BUYSON | — | link | `/` | always | text visible |
| C-SHR-03-02 | (menu icon) | Open menu | dialog-trigger | opens drawer titled "Menu" | below md (mobile-menu.tsx:399-404) | |
| C-SHR-03-03 | (cart icon, badge) | Cart / Cart, N line(s) | link | `/buyer/cart` | signed in, non-admin, not selling | "Cart" text hidden below md |
| C-SHR-03-04 | Search products / Search | — | field + submit | as C-SHR-02-02/03 | row 2 (site-header.tsx:219-221) | |
| C-SHR-03-05 | (drawer) Home, ✨ AI Mode, Products, [Services], Suppliers, Post a Request and/or Buyer Requests, How It Works | — | link | as ribbon | `nav aria-label="Site menu"` | closes on click |
| C-SHR-03-06 | (drawer) For Buyers | — | link | `/buyers` | always (site-header.tsx:49) | |
| C-SHR-03-07 | (drawer) Sell on BUYSON | — | link | `/sell` | always | shown to selling-mode users too |
| C-SHR-03-08 | (drawer) Contact Us | — | link | `/contact` | always | |
| C-SHR-03-09 | (drawer) Sign in / Create Account | — | link | `/login`, `/register` | signed out (site-header.tsx:62-66) | |
| C-SHR-03-10 | (drawer) Messages / Account | — | link | `/<hub>/messages`, `/<hub>` | signed in (site-header.tsx:74-77) | "Account" again goes to the hub overview |
| C-SHR-03-11 | (dialog close X) | Close | button | closes drawer | always | components/ui/dialog.tsx:62-76 |

Messages/Account icons are not in the phone header (ICON_ITEM is `hidden md:flex`); the bottom bar (S-SHR-04) covers them. The MessagesMenu button is still mounted (hidden) so the bottom tab can open its panel.

### S-SHR-04 `MobileBottomNav` (phone tab bar)
- **Source:** components/site-header.tsx:112-122, 242-250; components/mobile-menu.tsx:475-513
- **Audience / shell:** app/(public)/layout.tsx only. Not on auth pages, not on /search (app/(ai)/layout.tsx:3), not in workspaces.
- **Purpose:** five fixed tabs below md.
- **Reached from:** every public page on phones.
- **Data / permission:** session + mode.
- **States present:** fallback = signed-out tabs.
- **Static review:** inspected

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-SHR-04-01 | Home | — | link | `/` | always | `nav aria-label="Mobile"` |
| C-SHR-04-02 | Categories | — | link | `/categories` | always | |
| C-SHR-04-03 | Post Request | — | link | `/buyer/rfqs/new` | mode ≠ selling (site-header.tsx:118) | ribbon calls it "Post a Request" |
| C-SHR-04-04 | Buyer Requests | — | link | `/requests` | selling mode (site-header.tsx:117) | |
| C-SHR-04-05 | Messages | — | link / event | signed in non-admin: cancels navigation and opens the chat panel full-screen (mobile-menu.tsx:497-502); signed out: `/login`; admin: `/admin/messages` | always | |
| C-SHR-04-06 | Account | — | link | `/login`, `/buyer`, `/supplier` or `/admin` | always | hub overview, not account page |

### S-SHR-05 `SiteFooter`
- **Source:** components/site-header.tsx:252-324, lib/site.ts
- **Audience / shell:** public, auth layouts (not AI, not workspaces). Same for every audience.
- **Purpose:** link columns and legal line.
- **Reached from:** bottom of public/auth pages.
- **Data / permission:** none; SITE placeholders hidden via `setOr`/`isSet`.
- **States present:** n/a. `pb-16` reserves room for the bottom bar on phones (site-header.tsx:294) — also applied on auth pages, which have no bottom bar.
- **Static review:** inspected

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-SHR-05-01 | BUYSON | — | link | `/` | always | |
| C-SHR-05-02 | Help Centre | — | link | `/help` | col "Customer Service" | |
| C-SHR-05-03 | How It Works | — | link | `/how-it-works` | | |
| C-SHR-05-04 | Returns and Refunds | — | link | `/returns` | | |
| C-SHR-05-05 | How We Verify Suppliers | — | link | `/how-we-verify` | | |
| C-SHR-05-06 | Order Tracking | — | link | `/buyer/orders` | | signed out -> login; selling-mode user is moved into the buying hub (proxy.ts:43-45 flips `tulay_mode`) |
| C-SHR-05-07 | Contact Us | — | link | `/contact` | | |
| C-SHR-05-08 | About Us | — | link | `/about` | col "About BUYSON" | |
| C-SHR-05-09 | Why Buy on BUYSON | — | link | `/buyers` | | header drawer calls the same page "For Buyers" |
| C-SHR-05-10 | Explore Products | — | link | `/marketplace` | | |
| C-SHR-05-11 | Find Suppliers | — | link | `/suppliers` | | |
| C-SHR-05-12 | Browse Categories | — | link | `/categories` | | |
| C-SHR-05-13 | Sell on BUYSON | — | link | `/sell` | col "For Suppliers" | |
| C-SHR-05-14 | Buyer Requests | — | link | `/requests` | | |
| C-SHR-05-15 | Supplier Hub | — | link | `/supplier` | | flips a buyer into selling mode |
| C-SHR-05-16 | Privacy Policy | — | link | `/privacy` | col "Legal" | |
| C-SHR-05-17 | Terms and Conditions | — | link | `/terms` | | |
| C-SHR-05-18 | Data Privacy Requests | — | link | `/contact?topic=privacy` | | |
| — | "© 2026 <legal name or BUYSON>. All rights reserved." / "We process personal data under the Data Privacy Act of 2012 (RA 10173)." [+ " DPO: …" when set] | — | text | site-header.tsx:315-319 | | |

### S-SHR-06 `MegaMenu` (All Categories panel)
- **Source:** components/mega-menu.tsx
- **Audience / shell:** public header md+ (site-header.tsx:224-226).
- **Purpose:** category browser; hover/focus a top category to see its children.
- **Reached from:** C-SHR-02-11.
- **Data / permission:** live categories, or every category on read failure.
- **States present:** empty: "Categories appear here as suppliers list products." (mega-menu.tsx:272). Closes on outside pointer and Escape (focus returns to trigger).
- **Static review:** inspected

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-SHR-06-01 | <top category name> | — | link | `/marketplace?category=<slug>` | panel open | hover/focus sets the right column |
| C-SHR-06-02 | <subcategory name> | — | link | `/marketplace?category=<slug>` | | |
| C-SHR-06-03 | View All in <category> | — | link | `/marketplace?category=<slug>` | | |
| C-SHR-06-04 | Browse All Categories | — | link | `/categories` | also in empty state | |

### S-SHR-07 `HeaderSearch`
Covered by C-SHR-02-02..04. Category suggestions use the full static list (header-search.tsx:364-373), not only live categories, so a suggestion can lead to an empty category; product titles come from `suggestListings` (debounced 250 ms). Static review: inspected.

### S-SHR-08 `MessagesMenu` (header chat dropdown)
- **Source:** components/messages-menu.tsx, components/chat-panel.tsx (`ChatPanel`), lib/actions/chats.ts, lib/chats.ts
- **Audience / shell:** public header (variant site), workspace header (variant workspace, `side` = buyer/supplier).
- **Purpose:** unread badge (polled every 30 s) and a dropdown chat panel; listens for `OPEN_CHAT_EVENT` (MessageSupplierButton, bottom tab).
- **Reached from:** C-SHR-02-06, C-SHR-04-05, C-SHR-12-07, C-SHR-13-06, MessageSupplierButton.
- **Data / permission:** fetchChatInbox / fetchUnreadChatCount server actions; side filter.
- **States present:** loading "Loading chats…" (messages-menu.tsx:22, 202); error "Could not load chats." (202); panel is full-screen below md, a 24 rem popover md+ (188). Escape and outside click close; focus returns to the trigger.
- **Static review:** inspected

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-SHR-08-01 | (icon) [+ "Messages" text in site variant] | "Messages" / "Messages, N unread" | dialog-trigger | toggles panel `role="dialog" aria-label="Messages"` | signed in | panel has no aria-modal and no focus trap even when full-screen on phones |

### S-SHR-09 Chat list pane (dropdown `ChatPanel` and full page `ChatPage`)
- **Source:** components/chat-panel.tsx:410-552 (list), 981-1017 (ChatPanel), 1024-1137 (ChatPage)
- **Audience / shell:** buyer and seller (workspace pages `/buyer/messages`, `/supplier/messages` via components/workspace-messages.tsx), public dropdown.
- **Purpose:** searchable, filterable chat list.
- **Reached from:** S-SHR-08, S-SHR-17.
- **Data / permission:** RLS + Realtime on direct_messages, rfq_messages, deal_agreements, deal_agreement_confirmations (chat-panel.tsx:1080-1086); 30 s poll.
- **States present:** empty: "No chats yet. Use Message supplier or Request a Quote on any supplier to start one." (chat-panel.tsx:518) — **same text on the seller side**; filtered-empty: "No chats match." (517); no-selection (full page): "Pick a chat to read it." (1126); load-more "Loading…".
- **Static review:** inspected

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-SHR-09-01 | (heading "Chats") X | Close messages | button | closes dropdown | dropdown only (chat-panel.tsx:445-449) | |
| C-SHR-09-02 | Search chats (placeholder) | Search chats | field | filters list | always | |
| C-SHR-09-03 | All / Unread / Negotiations [/ Buyers / Suppliers] | — | button (aria-pressed) | filter | Buyers/Suppliers only for selling accounts with no side filter (chat-panel.tsx:436-438) | |
| C-SHR-09-04 | <name> / <RFQ subtitle> / <last message or "No messages yet"> · <now/5m/3h/2d or date> [+ sr "Unread"] | — | button | opens thread | per chat | `aria-current` set to `true` (not "page") |
| C-SHR-09-05 | Show older chats / Loading… | — | button | loads next page | `hasMore` | |
| C-SHR-09-06 | See all in Messages | — | link | `/<side>/messages` (or mode hub) | dropdown only | |

### S-SHR-10 Chat thread pane
- **Source:** components/chat-panel.tsx:554-893; renders RfqCardView, OfferCardView, OfferAnswerView, AgreementCard, RfqMessageForm, OfferForm
- **Audience / shell:** buyer side and seller side of a chat.
- **Purpose:** messages, structured RFQ cards, offers, agreements, payment.
- **Reached from:** C-SHR-09-04; `?c=`, `?supplier=` (draft chat) targets.
- **Data / permission:** fetchChatThread; sends via sendDirectMessage / sendRfqMessage with idempotency keys; markChatRead.
- **States present:** loading "Loading messages…" (870); empty buyer direct: "No messages yet. Send a message, or use Request a quote to send the supplier your requirements." (874); empty other: "No messages in this conversation yet." (875); closed: "Messaging is closed for this request." (215); offer missing "Offer not available." (664); own business toast "This is your own business." (366); network toast "Could not reach the server. Check your connection and try again." (53).
- **Static review:** inspected

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-SHR-10-01 | (arrow) | Back to chats | button | back to list | dropdown always; full page below md | |
| C-SHR-10-02 | (file icon) | Request a quote | button | opens RfqMessageForm | buyer's own direct chat (chat-panel.tsx:741-752) | |
| C-SHR-10-03 | (handshake icon) | Set an offer | button | opens OfferForm ("Set an offer" / "Counter offer"), or toast "Your offer is still open. Withdraw it first to change it." | saved direct chat, both sides (753-764) | |
| C-SHR-10-04 | View request / View supplier | — | link | `/<side>/rfqs/<id>` or `/suppliers/<id>` | `chat.href` set; **hidden below sm** (769) and hidden on full page below xl where details show | no route to it on phones |
| C-SHR-10-05 | Show older messages / Loading… | — | button | loads older page | `hasOlder` | |
| C-SHR-10-06 | Write a message… / "Send a message to start this chat." | Message | field (textarea) | Enter sends, Shift+Enter newline | not closed | maxLength 2000 |
| C-SHR-10-07 | (send icon) | Send message | submit | deliver() | not closed | disabled while sending |
| — | day separator (YYYY-MM-DD), bubble time HH:mm + " · Sent" | — | text | chat-panel.tsx:829-865 | | |

### S-SHR-11 Chat details panel (`ChatDetails`)
- **Source:** components/chat-panel.tsx:896-963
- **Audience / shell:** full Messages page, xl+ only.
- **Purpose:** counterparty, latest RFQ, negotiation history.
- **States present:** "No request for quotation in this chat yet." (938).
- **Static review:** inspected

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-SHR-11-01 | View request / View supplier | — | link | as C-SHR-10-04 | `chat.href` | headings "Request", "Negotiation history"; history line "<You/Supplier/Buyer> offered/countered/accepted/rejected/withdrew · revision N" |

### S-SHR-12 `WorkspaceShell` — buyer (`/buyer/*`)
- **Source:** components/workspace-shell.tsx, components/role-guard.tsx, components/workspace-nav.tsx, components/nav.ts:330-342, app/(buyer)/buyer/layout.tsx
- **Audience / shell:** buyer (any non-admin account), WorkspaceShell(buyer). No footer, no bottom bar.
- **Purpose:** top bar + sidebar (lg+) / horizontal nav strip (below lg).
- **Reached from:** C-SHR-02-08 (Account), C-SHR-13-03 (Switch to Buying), many deep links.
- **Data / permission:** requireRole("buyer") in RoleGuard (role-guard.tsx:21-24); admin redirected to /admin.
- **States present:** loading WorkspaceFallback (sr "Loading your workspace…", role-guard.tsx:26-40).
- **Static review:** inspected

Responsive visibility of the top bar:

| Element | < 640 (phone) | 640–767 (sm) | 768–1023 (md) | ≥ 1024 (lg) |
| --- | --- | --- | --- | --- |
| Logo mark | icon only ("BUYSON" sr-only) | icon only | icon only | mark + "BUYSON" |
| Back to Marketplace | arrow icon only | arrow icon only | icon + text | icon + text |
| Hub chip "Buyer Hub" (`{role} hub` + CSS capitalize) | **hidden** | shown | shown | shown |
| Switch | ⇄ icon only, red outline | "Switch to Selling" | same | same |
| Cart / Messages / Bell | icons | icons | icons | icons |
| Account | avatar/initial only | avatar | avatar | avatar + name |
| Log Out | icon only | "Log Out" | same | same |
| Nav | strip under bar (scrolls sideways) | strip | strip | left sidebar |

At phone width the current workspace is **not named anywhere** without scrolling the strip; the only cue is the switch's colour (red) and the strip's item set.

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-SHR-12-01 | BUYSON (mark) | BUYSON | link | `/buyer` | always (workspace-shell.tsx:119-122) | name does not say it is the buying home |
| C-SHR-12-02 | Back to Marketplace | Back to Marketplace | link | `/marketplace` | always (129-132) | text from md; public ribbon calls this page "Products" |
| C-SHR-12-03 | Buyer Hub | — | text chip | — | sm+ (134-136) | |
| C-SHR-12-04 | Switch to Selling | Switch to Selling | link | `/supplier` | always (141-153) | icon-only below sm |
| C-SHR-12-05 | (cart, badge ≤99+) | "Cart" / "Cart, N line(s)" | link | `/buyer/cart` | always (156-166) | |
| C-SHR-12-06 | (bell, red dot) | "Notifications, N unread" (also "…, 0 unread") | link | `/buyer/notifications` | always (36-45) | fallback name "Notifications" |
| C-SHR-12-07 | (chat, badge) | "Messages" / "Messages, N unread" | dialog-trigger | MessagesMenu side=buyer, see-all `/buyer/messages` | always | |
| C-SHR-12-08 | <avatar> [name lg+] | "My account: <name>" | link | `/buyer/account` | always (62-82) | |
| C-SHR-12-09 | Log Out | — | submit | server action signOut | always (186-191) | public header says "Sign in" |
| C-SHR-12-10 | Overview | — | link | `/buyer` | nav (nav.ts:331) | sidebar `nav aria-label="Workspace"`, strip `aria-label="Workspace mobile"` |
| C-SHR-12-11 | Business Profile | — | link | `/buyer/profile` | nav | |
| C-SHR-12-12 | My RFQs | — | link | `/buyer/rfqs` | nav | |
| C-SHR-12-13 | Saved | — | link | `/buyer/saved` | nav | |
| C-SHR-12-14 | Cart | — | link | `/buyer/cart` | nav | duplicates C-SHR-12-05 |
| C-SHR-12-15 | Orders | — | link | `/buyer/orders` | nav | |
| C-SHR-12-16 | Claims | — | link | `/buyer/claims` | nav | |
| C-SHR-12-17 | Addresses | — | link | `/buyer/addresses` | nav | |
| C-SHR-12-18 | New Request | — | link | `/buyer/rfqs/new` | nav (nav.ts:339) | sits after Addresses, apart from "My RFQs" |
| C-SHR-12-19 | Suppliers | — | link | `/suppliers` | nav (nav.ts:340) | leaves the workspace shell for the public directory, not marked |
| C-SHR-12-20 | My Account | — | link | `/buyer/account` | nav | |

### S-SHR-13 `WorkspaceShell` — seller (`/supplier/*`)
- **Source:** as S-SHR-12; nav.ts:343-356; app/(supplier)/supplier/layout.tsx (adds LogoSync)
- **Audience / shell:** any non-admin account, WorkspaceShell(supplier).
- **Purpose / reached from:** C-SHR-12-04, footer "Supplier Hub", RespondButton, notifications.
- **States present:** as S-SHR-12. Account name shows the business name (workspace-shell.tsx:80).
- **Static review:** inspected

Responsive differences from buyer: no Back link; instead "View my storefront" (store icon; text md+) shown **only when the supplier status is `verified`** (workspace-shell.tsx:51-60); chip "Supplier Hub" (sm+); switch green "Switch to Buying" (icon-only below sm); no cart.

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-SHR-13-01 | BUYSON (mark) | BUYSON | link | `/supplier` | always | |
| C-SHR-13-02 | View my storefront | — | link | `/suppliers/<id>` (public page, public shell) | verified supplier | text md+ |
| C-SHR-13-03 | Switch to Buying | — | link | `/buyer` | always | icon-only below sm |
| C-SHR-13-04 | Supplier Hub | — | text chip | — | sm+ | |
| C-SHR-13-05 | (bell) | Notifications, N unread | link | `/supplier/notifications` | always | |
| C-SHR-13-06 | (chat) | Messages[, N unread] | dialog-trigger | side=supplier, see-all `/supplier/messages` | always | |
| C-SHR-13-07 | <avatar> [business name lg+] | My account: <business name> | link | `/supplier/account` | always | |
| C-SHR-13-08 | Log Out | — | submit | signOut | always | |
| C-SHR-13-09 | Overview | — | link | `/supplier` | nav | |
| C-SHR-13-10 | Products | — | link | `/supplier/products` | nav | |
| C-SHR-13-11 | Company Profile | — | link | `/supplier/profile` | nav | page eyebrow "Supplier storefront" |
| C-SHR-13-12 | Auto Matching | — | link | `/supplier/auto-matching` | nav | |
| C-SHR-13-13 | RFQ Invitations | — | link | `/supplier/invites` | nav | |
| C-SHR-13-14 | Buyer Requests | — | link | `/supplier/requests` | nav | same label as public `/requests` |
| C-SHR-13-15 | Quotations | — | link | `/supplier/quotes` | nav | |
| C-SHR-13-16 | Orders | — | link | `/supplier/orders` | nav | same label as buyer's purchases |
| C-SHR-13-17 | Claims | — | link | `/supplier/claims` | nav | |
| C-SHR-13-18 | Reviews | — | link | `/supplier/reviews` | nav | |
| C-SHR-13-19 | Payouts | — | link | `/supplier/payouts` | nav | |
| C-SHR-13-20 | My Account | — | link | `/supplier/account` | nav | |

Seller shell carries no cart, checkout or buy controls. Cross-side leaks found are inside shared content, not the shell (see F-SHR-009, F-SHR-010).

### S-SHR-14 `WorkspaceShell` — admin (`/admin/*`)
- **Source:** as S-SHR-12; nav.ts:357-375
- **Audience / shell:** admin (MFA aal2), WorkspaceShell(admin). Nav items filtered by sub-role (`AdminNav`, workspace-shell.tsx:85-88); fallback shows only items with no role requirement (103).
- **States present:** as S-SHR-12.
- **Static review:** inspected

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-SHR-14-01 | BUYSON (mark) | BUYSON | link | `/` (public home, not `/admin`) | always (workspace-shell.tsx:119) | unlike buyer/seller hubs |
| C-SHR-14-02 | Back to Marketplace | — | link | `/marketplace` | always | |
| C-SHR-14-03 | Admin Hub | — | text chip | — | sm+ | |
| C-SHR-14-04 | (chat) | Messages | link | `/admin/messages` | support sub-role (90-98) | |
| C-SHR-14-05 | (bell) | Notifications, N unread | link | `/admin/notifications` | always | counts all sides |
| C-SHR-14-06 | <avatar> | My account: <name> | link | `/admin/account` | always | |
| C-SHR-14-07 | Log Out | — | submit | signOut | always | |
| C-SHR-14-08 | Overview, Review Products, Campaigns, RFQ Queue, Supplier Reviews, Transactions, Orders, Claims, Reviews, Shipments, Payments, Payouts, Ledger, Users, Settings, Audit Log, My Account | — | link | `/admin`, `/admin/products`, `/admin/promotions`, `/admin/rfqs`, `/admin/suppliers`, `/admin/transactions`, `/admin/orders`, `/admin/claims`, `/admin/reviews`, `/admin/shipments`, `/admin/payments`, `/admin/payouts`, `/admin/ledger`, `/admin/users`, `/admin/settings`, `/admin/audit`, `/admin/account` | by sub-role (nav.ts:358-374) | "Campaigns" -> /promotions |

### S-SHR-15 `WorkspaceNav`
- **Source:** components/workspace-nav.tsx
- Highlight: longest matching prefix, `aria-current="page"` (workspace-nav.tsx:24-30); unhighlighted until it streams in.
- Mobile strip: `overflow-x-auto`, no scroll-into-view of the active item (contrast components/category-chips.tsx:42-46); with 11–12 items the current page (e.g. "My Account", "Payouts") is off-screen on a 375 px phone.
- Static review: inspected. Controls are listed under S-SHR-12/13/14.

### S-SHR-16 `RoleGuard` / `WorkspaceFallback`
- **Source:** components/role-guard.tsx. Paints the shell immediately, page after `requireRole`. Fallback: skeleton + sr "Loading your workspace…". No controls. Static review: inspected.

### S-SHR-17 `WorkspaceMessages`
- **Source:** components/workspace-messages.tsx; used by app/(buyer)/buyer/messages/page.tsx, app/(supplier)/supplier/messages/page.tsx.
- **Purpose:** one side's Messages page; a link to a chat on the other side redirects to the other workspace (`redirect('/<side>/messages?…')`, line 26-29) — this silently switches hubs (and mode cookie) without telling the user.
- **States present:** `notFound()` when the inbox cannot load (line 25). Static review: inspected. Controls: S-SHR-09/10/11.

### S-SHR-18 `Logo` (`LogoMark`)
- components/logo.tsx: decorative SVG (`aria-hidden`), always paired with "BUYSON" text (visible or sr-only). Static review: inspected, no issue.

---

## 2. Shared components

### S-SHR-19 `NotificationsList`
- **Source:** components/notifications-list.tsx; used by app/(buyer)/buyer/notifications/page.tsx, app/(supplier)/supplier/notifications/page.tsx, app/(admin)/admin/notifications/page.tsx
- **Purpose:** notifications with filter buttons; marks all read on view (`markNotificationsRead(side)`), "New" dot survives the refresh.
- **States present:** empty per tab: "No notifications yet" + "Updates on your orders, quotes and claims show up here.", "No order updates", "No quote or request updates", "No claim updates", "No system notices" (74-80); error toast on mark-read failure. No loading.
- **Role:** category from link path; `/payouts` counted as "Orders".
- **Static review:** inspected

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-SHR-19-01 | All (N) / Orders (N) / Quotes & Requests (N) / Claims (N) / System (N) | — | button (aria-pressed) | filter | always | group "Filter notifications" |
| C-SHR-19-02 | <title> [sr "Unread: "] <dateTime> <body> | — | link | `n.link` | site-relative links only (46, 156-162) | otherwise plain row |

### S-SHR-20 `ProductCard`
- **Source:** components/product-card.tsx; used by app/(public)/page.tsx, app/(public)/product-feed.tsx, app/(public)/products/[id]/page.tsx, app/(public)/suppliers/[id]/page.tsx, app/(buyer)/buyer/saved/saved-client.tsx
- **Purpose:** listing tile (grid/list). Price "₱x / unit" or "Ask for price"; "Min. order: N unit"; supplier name · province; ApprovedBadge when approved; "Service" tag.
- **Static review:** inspected

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-SHR-20-01 | (image) | hidden (aria-hidden, tabIndex -1) | link | `/products/<id>` | always | duplicate of title link, correctly hidden |
| C-SHR-20-02 | <title> | — | link | `/products/<id>` | always | full-card overlay |
| C-SHR-20-03 | (heart) | Save <title> | button (aria-pressed) | SaveButton toggle | always | |
| C-SHR-20-04 | Approved supplier | Approved supplier: how BUYSON verifies suppliers | link | `/how-we-verify` | supplier status approved | |
| C-SHR-20-05 | Quick view | Quick view: <title> | button | `onQuickView` | when passed | |
| C-SHR-20-06 | Compare / Added to compare | "Compare: <title>" / "Added to compare: <title>" | button (aria-pressed) | toggles compare list; toast "You can compare up to N products" | always | name changes with state |

### S-SHR-21 `SupplierCard`, `ApprovedBadge`, `SupplierLogo`, `BUSINESS_TYPE_LABEL`
- **Source:** components/supplier-card.tsx; SupplierCard used by app/(public)/page.tsx, app/(public)/buyers/page.tsx, app/(public)/marketplace/marketplace-client.tsx, app/(buyer)/buyer/saved/saved-client.tsx
- **Purpose:** supplier tile: logo, name, "<Business type> · <category>", badge, description, location, "N yrs in business (self-reported)", "Main: …".
- **Static review:** inspected

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-SHR-21-01 | <business name> | — | link | `/suppliers/<id>` | always | overlay |
| C-SHR-21-02 | Approved supplier | …: how BUYSON verifies suppliers | link | `/how-we-verify` | approved | |
| C-SHR-21-03 | (heart) | Save <business name> | button | toggle | always | |
| C-SHR-21-04 | Request quote | — | link | `/messages?supplier=<id>&rfq=1` -> buyer Messages | always | moves to buying hub; shown on own business too (toast "This is your own business.") |
| C-SHR-21-05 | Message supplier | Message <business name> | button | OPEN_CHAT_EVENT or `/login?next=` | always | |

### S-SHR-22 `SupplierRow`
- **Source:** components/supplier-row.tsx; used by app/(public)/suppliers/suppliers-client.tsx
- **Purpose:** wide directory row with up to 4 listing tiles; "Main category", "Typical lead time N days", "MOQ from N" (no unit), "No live listings yet.", price "Price on request" when null.
- **Static review:** inspected

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-SHR-22-01 | <business name> | — | link | `/suppliers/<id>` | always | |
| C-SHR-22-02 | Approved supplier | … | link | `/how-we-verify` | approved | |
| C-SHR-22-03 | (heart) | Save <name> | button | toggle | always | |
| C-SHR-22-04 | View profile | — | link | `/suppliers/<id>` | always | duplicates C-SHR-22-01 |
| C-SHR-22-05 | Request quote | — | link | `/messages?supplier=<id>&rfq=1` | always | |
| C-SHR-22-06 | Message supplier | Message <name> | button | as C-SHR-21-05 | always | |
| C-SHR-22-07 | <listing title> ₱x / Price on request · Min. order | — | link | `/products/<id>` | per listing | |

### S-SHR-23 `SaveButton` + `SavedItemsProvider`
- **Source:** components/save-button.tsx, components/saved-items-provider.tsx; provider in app/(public)/layout.tsx and app/(buyer)/buyer/saved/page.tsx
- Signed in: saves in DB (optimistic, reverts with toast on failure, fallback toast "Something went wrong. Please try again."); visitors: browser storage, merged after sign-in.
- Accessible name is always "Save <label>" and `title` "Save <label>" even when pressing it unsaves (save-button.tsx:61-67). Static review: inspected.

### S-SHR-24 `MessageSupplierButton`
- components/message-supplier-button.tsx. Visible "Message supplier", accessible name "Message <supplier name>". Opens chat dropdown; signed out -> `/login?next=<current>`. Static review: inspected.

### S-SHR-25 `AddToCart`
- **Source:** components/add-to-cart.tsx; used by app/(public)/products/[id]/page.tsx
- **Purpose:** option, quantity, live price preview, add.
- **States present:** hidden when not approved or no price (line 102); validation toasts "Choose an option.", "Minimum order is N unit."; "Enter at least N unit." / "Price on request for this quantity." / "₱x per unit · ₱y total"; "Only N left" (always when stock tracked, any size); success "Added to cart" / "Already in your cart. Cart quantity set to N."; unauthenticated -> `/login?next=`.
- **Role:** shown to selling-mode users too (public page).
- **Static review:** inspected

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-SHR-25-01 | Option ("Choose an option", "<name> (+₱x)") | Option | select | state | listing has options | |
| C-SHR-25-02 | Quantity (hint "Minimum order: N unit") | Quantity | field number, inputMode numeric | state | always | |
| C-SHR-25-03 | Add to Cart | — | submit | addToCart | always | disabled while pending |
| C-SHR-25-04 | View cart | — | link | `/buyer/cart` | always | flips selling mode to buying |

### S-SHR-26 `CompareTray`
- components/compare-tray.tsx; app/(public)/layout.tsx. Hidden on `/search` and when empty. Text "N of M selected". Controls: "Compare" link -> `/compare?ids=…`; "Clear" button (clears list, no undo). Region "Compare products". Static review: inspected.

### S-SHR-27 `BoardRequestCard`, `RespondButton`, `BoardPager`
- **Source:** components/board-request-card.tsx, components/respond-button.tsx; used by app/(public)/requests/page.tsx and app/(supplier)/supplier/requests/page.tsx
- **Purpose:** an open buyer request: category badge, product, "N unit", province, "Needed by <date>", description, attachments (compact), "Posted <date>", ref.
- **Static review:** inspected

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-SHR-27-01 | Sign in to quote | — | link | `/login?next=/requests` | signed out | from the seller hub copy too, but there `responded` is never null |
| C-SHR-27-02 | Sell on BUYSON to quote | — | link | `/sell` | signed in, no supplier record | |
| C-SHR-27-03 | Open in your invitations | — | link | `/supplier/rfqs/<id>` | already responded | from public page: moves to selling hub |
| C-SHR-27-04 | Send a quote | — | button | respondToBoardRequest -> toast "Added to your RFQ invitations" -> `/supplier/rfqs/<id>` | supplier, not responded | sends no quote |
| C-SHR-27-05 | Previous / Next | — | link | `<base>?page=n` | > page size | nav "Pages" |

### S-SHR-28 `RfqAttachments` / `AttachmentList`
- components/rfq-attachments.tsx; RfqAttachments used by board-request-card.tsx and rfq-detail.tsx; AttachmentList by app/(buyer)/buyer/rfqs/new/rfq-form.tsx.
- Photos alt = file name (full) or "Photo N" (compact); "+N more" badge; file cards "Open" (name "Open <file>", new tab, no "opens in a new tab" cue) and "Remove <file>" (form only). Compact: "N file(s)". Static review: inspected.

### S-SHR-29 `RfqCardView`
- components/rfq-card.tsx; chat-panel.tsx only. Article "Request for quotation"; "Sent by you"/"From buyer"; rows Product, Type, Quantity, Target price "₱x per unit", Target total, Specifications, Deliver to, Needed by, Notes. No controls. Static review: inspected.

### S-SHR-30 `RfqMessageForm` (buyer's in-chat RFQ)
- **Source:** components/rfq-message-form.tsx; chat-panel.tsx:778-789
- **States:** client Zod (`directRfqSchema`), toast first error; success toast "RFQ sent"; double-submit guarded; minimum hint "The supplier's minimum is N unit." (unformatted number).
- **Static review:** inspected

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-SHR-30-01 | Product | — | field | | no listing (else read-only text) | heading "Request a quote from <supplier>" |
| C-SHR-30-02 | Product type or variant | — | field (datalist) | | always | optional, not marked |
| C-SHR-30-03 | Quantity | — | field number | | | |
| C-SHR-30-04 | Unit | — | select | options `pcs`, `boxes`, `packs`, `sets`, `kg` (raw) | | |
| C-SHR-30-05 | Target price per unit (₱, optional) | — | field inputMode decimal | | | |
| C-SHR-30-06 | Specifications | — | textarea | | | optional, not marked |
| C-SHR-30-07 | Delivery city / Delivery province | — | field | | required | |
| C-SHR-30-08 | Needed by (optional) | — | field date | | | |
| C-SHR-30-09 | Additional requirements | — | textarea | | | optional, not marked |
| C-SHR-30-10 | Cancel | — | button | close form | | |
| C-SHR-30-11 | Send RFQ | — | submit | sendDirectRfq | | |

### S-SHR-31 `OfferCardView` / `OfferAnswerView`
- **Source:** components/offer-card.tsx; chat-panel.tsx
- Offer status pill labels (offer-card.tsx:16-23): open "Waiting for reply", countered "Replaced by a counteroffer", accepted "Accepted", rejected "Rejected", withdrawn "Withdrawn", expired "Expired". Rows: Product, Price per unit, Quantity, Subtotal, Shipping, Total, Downpayment "50% · ₱x", Balance, Lead time "N days", Specifications, Payment terms, Conditions, Valid until (dateTime, open only). Answer card: "<You/Supplier/Buyer> accepted/rejected/withdrew your/the offer (revision N)", "These terms are locked."
- **Static review:** inspected

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-SHR-31-01 | Accept offer | — | button | respondChatOffer accept -> toast "Offer accepted" | open, not mine | |
| C-SHR-31-02 | Counter offer | — | button | opens OfferForm "Counter offer" | open, not mine | |
| C-SHR-31-03 | Reject | — | button | reject -> "Offer rejected" | open, not mine | no confirmation |
| C-SHR-31-04 | Withdraw | — | button | withdraw -> "Offer withdrawn" | open, mine | no confirmation |

### S-SHR-32 `OfferForm`
- **Source:** components/offer-form.tsx; chat-panel.tsx:793-804 (both sides)
- Preview summary "Summary (the server confirms these amounts)": Subtotal, Shipping, Total, Downpayment (N%), Balance; warning "Orders of ₱x or more need a downpayment above 0%."; success "Offer sent".
- **Static review:** inspected

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-SHR-32-01 | Product | — | field | | required | |
| C-SHR-32-02 | Product type or variant | — | field | | optional | |
| C-SHR-32-03 | Price per unit (₱) | — | field decimal | | required | |
| C-SHR-32-04 | Quantity | — | field number | | | |
| C-SHR-32-05 | Unit | — | select | raw `pcs`…`kg` | | |
| C-SHR-32-06 | Shipping / delivery fee (₱) | — | field decimal, placeholder 0.00 | | optional | |
| C-SHR-32-07 | Lead time (days) | — | field number 1–365 | | | |
| C-SHR-32-08 | Downpayment (%) | — | field decimal, "e.g. 50" | | | |
| C-SHR-32-09 | Specifications / Payment terms / Other conditions | — | textarea/field | | optional | |
| C-SHR-32-10 | Cancel | — | button | close | | |
| C-SHR-32-11 | Send offer | — | submit | makeChatOffer | | |

### S-SHR-33 `AgreementCard` ("Order details" under an accepted offer)
- **Source:** components/agreement-card.tsx; chat-panel.tsx:679-697
- **Role-dependent:** buyer picks address and pays; seller picks return class and can remind about the balance.
- Texts: "Version N", "Quantity × price" ("40 pcs × ₱x", quantity unformatted, line 173), "Price and quantity are locked. To change them, send a new offer.", "Waiting for the buyer to add the delivery address.", "Waiting for the supplier to set the return class.", "You: Confirmed/Not yet", "<Supplier|Buyer>: Confirmed/Not yet", "Any change makes a new version that both of you confirm again.", "Both the delivery address and the return class are needed before confirming.", "Both confirmed. Waiting for the buyer to pay.", "Order <ref> · <sentence(status)>" (green box for any non-pending status), "Payment not finished yet. Finish or restart it from the order page.", "Balance due ₱x", "Fully paid".
- Toasts (chat-panel.tsx:687-696): "Address saved", "Return class saved", "Confirmed", "Reminder sent".
- **Static review:** inspected

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-SHR-33-01 | <label — line1, city> | Delivery address | select | state | buyer, no order, has addresses | |
| C-SHR-33-02 | Use this address | — | button | updateAgreement addressId | buyer, no order | |
| C-SHR-33-03 | Go to addresses | — | link | `/buyer/addresses` | buyer, no addresses | text "Add a delivery address first." |
| C-SHR-33-04 | Standard (stock item) / Custom-made / Final sale | Return class | select | state | seller, no order | default "custom" |
| C-SHR-33-05 | Save | — | button | updateAgreement returnClass | seller, no order | vague verb |
| C-SHR-33-06 | I agree to these terms and confirm | — | button | confirmAgreement | complete, not yet mine, no order | |
| C-SHR-33-07 | QR Ph (scan with any bank or e-wallet app) / Card / GCash / Maya (e-wallet) / Online banking | Payment method | select | state | buyer, both confirmed / balance due | |
| C-SHR-33-08 | Pay downpayment ₱x / Pay ₱x | — | button | startAgreementCheckout -> redirect | buyer, both confirmed, no order | |
| C-SHR-33-09 | View order | — | link | `/buyer/orders/<id>` or `/supplier/orders/<id>` | order exists | |
| C-SHR-33-10 | Pay balance | — | button | startBalanceCheckout | buyer, balance due | no amount in label (PayBalanceButton shows it) |
| C-SHR-33-11 | Remind buyer to pay the balance | — | button | requestBalance | seller, balance due | |

### S-SHR-34 `RfqDetail` (server) — RFQ detail page body
- **Source:** components/rfq-detail.tsx; used by app/(buyer)/buyer/rfqs/[id]/page.tsx, app/(supplier)/supplier/rfqs/[id]/page.tsx, app/(admin)/admin/rfqs/[id]/page.tsx
- **Role-dependent:** buyer: edit/cancel, comparison table, quote actions, deal checkout; supplier: "Revise quote", buyer contact after selection, order link; admin: read-only conversation, "Note from BUYSON" visible.
- Texts: eyebrow "Sourcing request · <ref>", StatusPill(rfq.status), steps "1 Submitted, 2 Matching, 3 Invited, 4 Quotations, 5 Selected"; notices "This request is a draft. Submit it to start matching with suppliers.", "This request was cancelled.", "Note from BUYSON: …", "Selected supplier: <name> · ₱x (estimate: some fees were not provided) · <ref>" / "The buyer selected your quotation · … Buyer contact: …"; "Order awaiting payment/placed: view order"; "Pay ₱x securely through BUYSON. The supplier is paid after delivery."; "The buyer has not paid for this deal yet." / "Order placed: view order"; panels "Product & specifications" (Required by, Target budget / "Not specified"), "Matched suppliers" (StatusPill invite; empty "No supplier invitations recorded yet."), "Compare with clarity / Latest quotations / N supplier offer(s)" (empty "No supplier quotations have been submitted for this request."), quote card ("Supplier quotation", "Revision N", "₱x / unit", "N units quoted · indicative offer · differs from the requested N", Known total, Setup, Shipping, Tax, Lead time, Valid through, "Partial estimate — some charges were not provided." / "Estimated total of all disclosed charges; subject to confirmation.", "This quotation has expired. Request an updated offer."), "Negotiation history" ("<who>: Counter · ₱x/unit", "N units · N days · terms", empty "No counteroffers yet."), "Conversation" ("Only you and this supplier can see this conversation." for every role; empty "Messages become available after an eligible supplier is invited to this RFQ.").
- **Static review:** inspected

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-SHR-34-01 | ← All requests / ← RFQ invitations / ← RFQ queue | — | link | `/buyer/rfqs`, `/supplier/invites`, `/admin/rfqs` | by role (35-39) | seller arriving from "Buyer Requests" is sent back to invitations |
| C-SHR-34-02 | Edit draft / Edit and resubmit | — | link | `/buyer/rfqs/new?draft=<id>` | buyer, draft or needs_information | |
| C-SHR-34-03 | Cancel request | — | dialog-trigger | S-SHR-36 | buyer, not closed | |
| C-SHR-34-04 | view order | — | link | `/buyer/orders/<id>` / `/supplier/orders/<id>` | order exists | lower-case link text |
| C-SHR-34-05 | Revise quote | — | link | `/supplier/rfqs/<id>/quote` | supplier, not terminal | |
| C-SHR-34-06 | Counteroffer / Select supplier | — | dialog-trigger | S-SHR-35 | buyer, quoting, not expired | "Waiting for <supplier> to answer your counteroffer." when blocked |
| C-SHR-34-07 | Accept / Decline | — | button | answerCounter -> "Counteroffer accepted/declined" | other side's open counter | no confirmation |

### S-SHR-35 `QuoteActions` dialogs
- components/rfq-detail-client.tsx:39-171.

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-SHR-35-01 | (dialog "Propose a counteroffer") Proposed quantity | — | field number | | | description "To <supplier> on <ref>. Prices are indicative until the supplier confirms." |
| C-SHR-35-02 | Unit price (PHP) | — | field decimal | | | |
| C-SHR-35-03 | Lead time (days) / Payment terms / Negotiation note | — | field/textarea | | | |
| C-SHR-35-04 | Send counteroffer | — | submit | sendCounter -> "Counteroffer sent" | | idempotency key per open |
| C-SHR-35-05 | (dialog "Confirm supplier selection") Commercial terms to accept: "Original latest quotation" / "Accepted negotiation: ₱x/unit · N units" | — | select | | | "Amount to pay: ₱x for N units." (N unformatted) |
| C-SHR-35-06 | I understand final fees, delivery and purchase terms must be separately confirmed. | — | checkbox | | required by schema | |
| C-SHR-35-07 | Select supplier and continue to payment | — | submit | selectSupplier -> "Supplier selection recorded" | | does not continue to payment itself; DealCheckout appears after refresh |

### S-SHR-36 `CancelRfqButton` dialog / `OfferResponse`
- Dialog "Cancel this request?" / "Suppliers can no longer quote, and the request cannot be reopened."; textarea (aria-label "Reason (optional)", no visible label); "Keep it open"; "Cancel request" -> toast "Request cancelled". Static review: inspected.

### S-SHR-37 `MessageThread` (RFQ page conversation)
- components/rfq-detail-client.tsx:228-307. Select "Supplier conversation" (>1 thread); log shows "<sender> · <date>" (date only); empty "No messages in this conversation yet."; field "Message" (placeholder "Ask about specifications, turnaround, or quotation details…"); "Send message" -> "Message sent"; closed notice. Static review: inspected.

### S-SHR-38 `DealCheckout`
- components/rfq-detail-client.tsx:310-372 (buyer). "You collect this order from the supplier." / select "Deliver to" / "Add a delivery address first: manage addresses" (plain `<a>`); select "Pay with" (order: QR Ph, GCash / Maya, Card, Online banking); "Proceed to payment" (disabled without address). No try/catch: a network failure in `startDealCheckout` gives no message (lines 327-334). Static review: inspected.

### S-SHR-39 `PayBalanceButton` / `RequestBalanceButton`
- components/balance-actions.tsx; buyer order detail / seller order detail. Select "Payment method" (own copy of the 4 labels); "Pay balance ₱x" or "Pay delivery difference ₱x"; seller "Remind buyer to pay the balance" -> "Reminder sent". Static review: inspected.

### S-SHR-40 `ClaimThread`
- components/claim-thread.tsx; buyer, supplier, admin claim detail pages. Sender label "<name> · <date>" (unknown sender = "BUYSON support"); empty "No messages yet."; field "Message" placeholders "Write to the supplier or BUYSON support" / "Write to the buyer or BUYSON support" / "Write to the buyer and the supplier"; "Send message" -> "Message sent". Hidden when closed. Static review: inspected.

### S-SHR-41 `AvatarUpload`
- components/avatar-upload.tsx; account-form.tsx, app/(supplier)/supplier/profile/page.tsx. Camera label: sr "Change profile picture"/"Change company logo" ("Uploading …" while pending); file input sr-only inside the label; no focus style on the label. Errors "Pictures must be JPG, PNG or WebP, 2 MB or smaller", "Upload failed. Try again."; success "Profile picture updated"/"Company logo updated". Static review: inspected.

### S-SHR-42 `AccountForm`
- **Source:** components/account-form.tsx; app/(buyer)/buyer/account/page.tsx (personal), app/(buyer)/buyer/profile/page.tsx (business), app/(supplier)/supplier/account/page.tsx, app/(admin)/admin/account/page.tsx
- Card: avatar, heading (business name for seller/business), email, role chip `{role}` via CSS capitalize ("Buyer"/"Supplier"/"Admin"), StatusPill(profile.status) "Active"/"Suspended", "Last updated: <date>" or "Verified email sign-in enabled", "Your account type and sign-in email cannot be changed here.", "Profile N% complete" + progress, "Add: contact mobile, business name, …".
- **Static review:** inspected

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-SHR-42-01 | (camera) | Change profile picture | upload | AvatarUpload | always | |
| C-SHR-42-02 | Edit storefront profile | — | link | `/supplier/profile` | role supplier | nav calls it "Company Profile" |
| C-SHR-42-03 | Edit business profile | — | link | `/buyer/profile` | buyer, personal | |
| C-SHR-42-04 | Edit personal details | — | link | `/buyer/account` | buyer, business | |
| C-SHR-42-05 | Full name | — | field | | personal | required |
| C-SHR-42-06 | Verified email (read-only) | — | field email readOnly | | personal | |
| C-SHR-42-07 | Contact mobile | — | field tel, "09XXXXXXXXX" | | personal | |
| C-SHR-42-08 | Business / store name | — | field | "Optional for individual buyers" | business | |
| C-SHR-42-09 | Industry / City / municipality / Province / region / Business website (HTTPS) / About your business (optional) | — | field/url/textarea | | business | |
| C-SHR-42-10 | Save profile / Save details / Save business profile | — | submit | saveProfile -> "Profile saved" | | |

### S-SHR-43 `DashboardOverview` (admin home only)
- components/dashboard-overview.tsx; only app/(admin)/admin/page.tsx. Buyer/supplier branches (CTA, ACTIONS, metrics, "not verified" notice) are dead code.
- Admin copy: "Your BUYSON admin space", "Good to see you, <first name>.", "Make your next business move, all from one place.", "Your business at a glance / Workspace overview", work-queue cards or "Nothing is waiting for you.", "Keep moving / Quick actions" (links with "↗"), "Stay in the loop / Recent updates", empty "All caught up." / "Notifications about your sourcing activity will appear here."
- Controls: C-SHR-43-01 "View review queue" -> `/admin/rfqs`; C-SHR-43-02 "Review supplier accounts" -> `/admin/suppliers`; C-SHR-43-03 "Review sourcing requests" -> `/admin/rfqs`; C-SHR-43-04 "Track transactions" -> `/admin/transactions`; C-SHR-43-05 work-queue cards -> item href; C-SHR-43-06 notification titles -> `n.link` (not filtered to site paths, unlike NotificationsList). Static review: inspected.

### S-SHR-44 `LocationPicker`
- components/location-picker.tsx; app/(buyer)/buyer/addresses/address-book.tsx, app/(supplier)/supplier/profile/ninjavan-card.tsx. "Exact location"; "Use my location"; "Clear pin" (disabled when empty); map `role="application"` with instructions; fields "Latitude", "Longitude" (number, decimal); status messages (geolocation unsupported/denied/timeout/unavailable, "Pin set to your location. Drag it to fine-tune.", "Pin cleared."), "This pin looks to be outside the Philippines. Check the coordinates." Static review: inspected, no issue.

### S-SHR-45 `AiBasket`
- **Source:** components/ai-basket.tsx; app/(ai)/search/search-client.tsx
- Per need: heading, "Qty N", "Fastest"; no match "No priced listing matches this yet." with "Request Quotes" -> `/buyer/rfqs/new?need=…` and "See All Results" -> `/marketplace?q=…`; option cards (title link, "<supplier>, <city>", "[from ]₱x × N = ₱y" or "Price on request", reasons, blockers, button "Choose"/"Chosen ✓"/"Unavailable" with sr ": <title>", aria-pressed); variant select (sr label "Choose an option for <title>"); sticky "Total for N item(s): ₱x [of your ₱y budget]", "Choose an option for every included item.", "Add N item(s) to cart" -> toast "Added N items to your cart" with "View cart" action, per-line error "<title>: <error>", unauthenticated -> login.
- Total before a variant is picked uses the "from" price without saying so; a line whose variant price is unknown counts as ₱0 (ai-basket.tsx:29, 65). Static review: inspected.

### S-SHR-46 `AiChatSidebar`
- components/ai-chat-sidebar.tsx; search-client.tsx. Desktop aside "Chat history"; phone opener "Open chat history" -> drawer (`role="dialog" aria-modal="true"`, no focus trap), "Close chat history". "New chat"; "Search chats"; groups Today/Yesterday/Previous 7 days/Previous 30 days/Older; row button (title), "Delete chat: <title>" -> inline "Delete this chat? Delete / Cancel", error "Could not delete this chat. Try again."; states "Loading chats…", signed out "Sign in to save your chats and find them here." + "Sign in" -> `/login?next=%2Fsearch`, "No chats yet. Your conversations will appear here.", "No chats match." Static review: inspected.

### S-SHR-47 `CategoryChips`, `CategoryIcon`
- category-chips.tsx: marketplace-client.tsx; chips "All", <top>, "All in <top>", <sub> (aria-pressed buttons inside `nav aria-label="Categories"`). category-icon.tsx decorative. Static review: inspected.

### S-SHR-48 `LegalPage`
- components/legal-page.tsx; privacy, terms, returns, how-we-verify. Eyebrow "BUYSON policies" (also on how-we-verify, which is not a policy), "Last updated: <text>", warn notice "Draft for legal review. Not yet in effect." (lib/site.ts:13). Renders its own `<main>` inside the public layout's `div#main` (one main landmark). Static review: inspected.

### S-SHR-49 `GridSkeleton` / `DetailSkeleton`
- components/page-skeleton.tsx; loading for compare, marketplace, requests, suppliers, suppliers/[id], products/[id]. `role="status"` "Loading" + sr "Loading…". Static review: inspected, no issue.

### S-SHR-50 `common.tsx`: PageHeader, StatusPill, EmptyState, Notice, Row
- StatusPill renders `sentence(status)` for any enum (common.tsx:59) with a tone map (34-47). Row shows "—" for null. Used by ~40 pages (see grep list in Terminology). Static review: inspected.

### S-SHR-51 `form.tsx`: useServerForm, useServerAction, Field, NativeSelect
- Generic toasts: "Please fix the highlighted fields.", "Could not reach the server. Check your connection and try again."; Field links label via `htmlFor={name}` (ids must equal names), error `role="alert"`, hint; no required marker. Static review: inspected.

### S-SHR-52 UI primitives (`components/ui/*`)
- badge, button, card, dialog (close button sr "Close"; footer variant "Close"), input, label, sonner (top-center, rich colours), table, textarea. No product copy. Static review: inspected.

### S-SHR-53 Auth email templates (not in lib/; `supabase/templates/`)
- confirm-email.html (subject "Confirm your BUYSON account"; "Click the button below to confirm your email and finish creating your account."; button "Confirm my email"), reset-password.html ("Reset your BUYSON password"; "Set a new password"), password-changed.html ("Your BUYSON password was changed"; "…reset your password now and contact BUYSON support."; "Go to BUYSON"). Subjects in supabase/config.toml:252-270. No transactional (order/claim) emails exist in lib/ (no Resend adapter found). Static review: inspected.

---

## 3. Copy in lib/

### Status values and where they become text

| Enum (DB: lib/supabase/database.types.ts) | Values | Display path(s) |
| --- | --- | --- |
| order_status | pending_payment, paid, confirmed, in_production, shipped, delivered, completed, cancelled | StatusPill -> "Pending payment", "Paid", "Confirmed", "In production", "Shipped", "Delivered", "Completed", "Cancelled"; buyer order detail special-cases confirmed -> "Confirmed (cash on delivery)" (app/(buyer)/buyer/orders/[id]/page.tsx:37-44); agreement-card `sentence()` (367); rfq-detail "awaiting payment"/"placed" (157); admin `label()` lowercase |
| payment_status | pending, paid, failed, expired, needs_review | StatusPill "Pending", "Paid", "Failed", "Expired" (neutral tone, not in map), "Needs review" |
| checkout_status | pending, paid, expired, cancelled, needs_review | StatusPill (pay/fake page) |
| shipment_status | booked, picked_up, in_transit, out_for_delivery, delivered, failed_attempt, returned | StatusPill sentence case; TrackingTimeline Title Case "Booked, Picked Up, In Transit, Out For Delivery, Delivered" (app/(buyer)/buyer/orders/[id]/tracking-timeline.tsx:8-14) |
| claim_status | open, awaiting_return, refund_pending, replacement_pending, rejected (by supplier), escalated, declined (final, by BUYSON), resolved, cancelled | StatusPill only: "Open", "Awaiting return", "Refund pending", "Replacement pending", "Rejected", "Escalated", "Declined", "Resolved", "Cancelled"; admin `label()` |
| refund_status | pending, succeeded, failed | StatusPill "Pending", "Succeeded", "Failed"; admin "(succeeded)" via label |
| payout_status | scheduled, released, cancelled | StatusPill; seller order detail `label()` lowercase (app/(supplier)/supplier/orders/[id]/page.tsx:109) |
| proof_status | sent, approved, changes_requested | StatusPill "Sent", "Approved", "Changes requested" |
| rfq_status | draft, under_review, needs_information, matching, invited, quoting, supplier_selected, cancelled | StatusPill "Draft", "Under review", "Needs information", "Matching", "Invited", "Quoting", "Supplier selected", "Cancelled"; RfqDetail steps "Submitted, Matching, Invited, Quotations, Selected" (rfq-detail.tsx:24-30) |
| invite_status | invited, accepted, declined | StatusPill |
| supplier_status | pending, under_review, verified, rejected, suspended, restricted | StatusPill raw ("Verified", "Restricted", "Under review") on seller profile/dashboard/invites/admin; public catalog maps verified -> "approved", suspended/restricted -> "suspended", others -> "pending" (lib/data/catalog.ts:66-71) and shows "Approved supplier" badge; lib/types.ts:7 `SupplierStatus` has a different value set ("approved") from the DB enum |
| product_status | draft, pending, approved, rejected, archived | StatusPill |
| account_status | active, suspended | StatusPill (account form, admin users) |
| chat offer (derived, lib/offers.ts:33) | open, countered, accepted, rejected, withdrawn, expired | offer-card.tsx:16-23 STATUS_LABEL (see S-SHR-31) |
| offer_action (RFQ counteroffers) | counter, accept, decline | rfq-detail `label(o.action)` + CSS capitalize -> "Counter", "Accept", "Decline" |
| return_class | standard, custom, final_sale | lib/agreements.ts:46-50 "Standard (stock item)", "Custom-made", "Final sale"; `sentence()` "Standard/Custom/Final sale" (compare-client.tsx:80, marketplace-client.tsx:650); admin `label()` "final sale" |
| claim_type | damage, return, defect | buyer list "Change-of-mind return" (app/(buyer)/buyer/claims/page.tsx:10-14); buyer order detail "Change of mind return" (app/(buyer)/buyer/orders/[id]/page.tsx:24-28); seller `sentence()` "Damage/Return/Defect"; admin `label()` |
| payment_method | qrph, card, ewallet, online_banking | four hand copies: agreement-card.tsx:23-28, balance-actions.tsx:13-18, rfq-detail-client.tsx:361-364 (different order), app/(buyer)/buyer/cart/cart-client.tsx:17-21; admin/pay-fake `label()` -> "qrph", "ewallet", "online banking" |
| delivery_terms / preference | supplier_delivery, buyer_pickup, third_party_freight, any | quote-comparison.tsx:10-14 and quote-form.tsx:21-25 "Supplier delivers / Buyer pickup / Third-party freight"; rfq-form.tsx:75-80 "The supplier delivers to me / I will pick it up / A freight or cargo company / No preference" |
| fulfilment_mode | courier, supplier_delivery, buyer_pickup, freight | buyer `sentence()` "Supplier delivery"; seller/admin `label()` "supplier delivery" |
| business_type | manufacturer, supplier, wholesaler, distributor, service_provider | supplier-card.tsx:12-18 |
| unit | pcs, boxes, packs, sets, kg | raw in most places ("40 pcs"); rfq-form.tsx:67-73 "pieces … kilograms"; offer-form/rfq-message-form selects raw |

### Money, quantity, date formatting outside the shared formatters
- Quantity via `toLocaleString("en-PH")` instead of `qty()`: chat-panel.tsx:920, 951; rfq-card.tsx:28; offer-card.tsx:71, 121; lib/matching/basket.ts:47-74; admin list-controls.tsx:72, audit/page.tsx:110. Same output, duplicated.
- Quantity with no grouping: agreement-card.tsx:173 (`${accept.quantity}`), rfq-detail-client.tsx:124 (`{chosen.quantity}`), rfq-message-form.tsx:189 (`${product.moq}`).
- Time: chat-panel.tsx:56-57 `clock()` 24 h (duplicates `dateTime`'s time); chat-panel.tsx:60-68 relative "now/5m/3h/2d"; cart-client.tsx:311, 371 `timeStyle:"short"` en-PH (12 h, e.g. "3:04 PM"); app/pay/fake/[ref]/page.tsx:47 `dateStyle:"medium"` ("Dec 13, 2026, 3:04 PM"). Shared `date()` is ISO "2026-12-13".
- Dates computed by hand (same format as `date()`): buyer-dashboard.tsx:43, supplier-dashboard.tsx:32, rfq-detail.tsx:300, rfq-form.tsx:240, ai-chat-sidebar.tsx:21, admin settings-client.tsx:72.
- Percent from basis points: shared `percentLabel` (lib/offers.ts:58) "2.5%"; hand-rolled: cart-client.tsx:40, products/[id]/page.tsx:36, sell/page.tsx:81, settings-client.tsx:74 and 159 ("2.50%"), restocking-fee.tsx:13, supplier/claims/page.tsx:16, lib/actions/claims.ts:178 (`${cap / 100}%`).
- Centavos to input text: shared `centavosToInput`; hand copies rfq-form.tsx:151, shipping-rates-form.tsx:12, product-options.tsx:34, product-form.tsx:28, quote-form.tsx:16, refund-form.tsx:22.
- Currency in field labels: "(₱)" offer-form.tsx:151, 185, rfq-message-form.tsx:129, courier-support-forms.tsx:53; "(PHP)" rfq-detail-client.tsx:88, quote-form.tsx:68-98, product-form.tsx:266, product-options.tsx:107, rfq-form.tsx:655, supplier-claim-actions.tsx:130; "Price range, PHP" marketplace-client.tsx:431.
- Ratings `toFixed(1)`: suppliers/[id]/page.tsx:16, products/[id]/page.tsx:27, supplier/reviews/page.tsx:18.
- No float money found in shared components; all money passes through `php()`.

### User-facing error strings in lib/actions and app actions (sample of the full scan; 126 returns)
- Generic: "Please fix the highlighted fields." (lib/action-result.ts:15), "You don't have permission to do that." (30), "Something went wrong. Please try again." (31). Postgres messages for codes 42501, 22023, P0002, 23514 pass through verbatim (action-result.ts:21-29) — their wording lives in SQL migrations (not reviewed here).
- Bare/vague: "Not found" (≈20 sites, e.g. lib/actions/orders.ts:72, 97, 107, 241…; board.ts:13; claims.ts:18; contact.ts:34; deals.ts:26; delivery.ts:22), "Not available" (orders.ts:356, delivery.ts:258), "Unknown status" (delivery.ts:260, 305), "Unknown action" (chats.ts:157), "Unknown supplier" (deals.ts:126), "Unknown counteroffer" (deals.ts:227), "Invalid file path" (account.ts:53, catalog.ts:95, 106, supplier.ts:44), "Invalid profile section." (account.ts:15).
- Reload variants: "Please reload and try again." (admin.ts:78, chats.ts:62, 84, 123, 158, claims.ts:193, contact.ts:12, deals.ts:240, delivery.ts:37), "Please reload the form and try again." (catalog.ts:37, deals.ts:44, 146, 174), "Reload the page and try again" (orders.ts:492, no period).
- Sign-in variants: "Sign in first." (account.ts:19, 51; board.ts:15; mfa/actions.ts:20, 37), "Sign in to continue." (orders.ts:100, 203), "Sign in to add items to your cart." (orders.ts:42).
- Selling gate: "Apply as a supplier first." (claims.ts:181, 184; deals.ts:269, 276; supplier.ts:42).
- Delivery: "Set your pickup pin first (Company Profile, Courier pickup).", "Pin this address on the map (Addresses) to get a live delivery price. The standard fee applies.", "Live delivery price unavailable right now. The standard fee applies.", "This supplier has not set a pickup pin yet. The standard delivery fee applies.", "The delivery now costs ₱x. We asked the buyer to pay ₱y more; you can book once they pay.", "We could not confirm the Lalamove booking. BUYSON support will check it. Do not book again.", "The Lalamove pickup is booked, but we could not save it. BUYSON support will link it. Do not book again."
- Payment: "This checkout is closed. Please start again.", "This payment is already closed.", "We could not close the payment page. Finish paying there, or try again in a few minutes.", "The payment could not be recorded. Try again.", "Claim accepted. The refund could not be sent yet; BUYSON finance will retry it." (returned as an *error* though the claim was accepted, claims.ts:139).
- Punctuation mixes full stops and none in the same file (e.g. orders.ts:65 "Enter a whole quantity", 476 "Option names must be different", 491 "Stock is a whole number of 0 or more" vs 42, 100, 200 with periods).

---

## 4. Findings

| ID | Where (surface / control, file:line) | Role / state / viewport | Expected | Actual | Impact | P | Disposition (proposed) | Status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| F-SHR-001 | Order status label for `confirmed`, app/(buyer)/buyer/orders/[id]/page.tsx:37-44 (OrderStatusPill, also history list line 428); lib/types.ts:201 comment | buyer, RFQ/chat deal order after downpayment | `confirmed` is set for split (downpayment) orders as well as COD (supabase/migrations/20261127124305_lalamove.sql:684-685 "Downpayment paid"); COD is off, so the pill should say e.g. "Downpayment paid, balance due" | Pill says "Confirmed (cash on delivery)" while the same page shows "Balance due" and a "Pay balance ₱x" button (page.tsx:365-374) | Buyer is told they pay cash on delivery; the order will not ship until the balance is paid online | P0 | repair (one shared order-status label map that knows payment option) | confirmed issue |
| F-SHR-002 | WorkspaceShell top bar, workspace-shell.tsx:134-136 (chip `hidden … sm:inline`), 151-152 (switch text `sr-only sm:not-sr-only`) | buyer and seller, < 640 px | Current workspace named on screen at every width; switch says where it goes | Below 640 px the hub chip is hidden and the switch is the same ⇄ icon on both sides (only colour differs); logo text is sr-only below lg | On phones users cannot tell whether they are buying or selling; colour-only cue | P1 | repair (Stage B: visible workspace label + labelled switch on phones) | confirmed issue |
| F-SHR-003 | Workspace naming: chip `{role} hub` + CSS capitalize (workspace-shell.tsx:134-136), switch "Switch to Selling/Buying" (152), footer "Supplier Hub" (site-header.tsx:279), "Seller workspace" (supplier-dashboard.tsx:86), "Your BUYSON {role} space" (dashboard-overview.tsx:244), register "switch any time from your hub" (app/(auth)/register/page.tsx:78), nav aria "Workspace"/"Workspace mobile" (workspace-nav.tsx:38, 56) | all | One name per workspace and one verb pair | "Buyer Hub"/"Supplier Hub"/"Selling"/"Buying"/"Seller workspace"/"space"; chip uses the `capitalize` class the style guide forbids | Users see four names for the same place | P2 | consolidate (terminology register) | confirmed issue |
| F-SHR-004 | Public header "Account" (site-header.tsx:69, 103-106), drawer "Account" (76), bottom tab "Account" (120) | signed in, all modes | "Account" opens the account page, or the link names the workspace it opens | Goes to `/buyer`, `/supplier` or `/admin` overview chosen by the hidden mode cookie; no mode shown on public pages | Unclear destination; seller lands in seller hub from a link that says "Account" | P2 | clarify (e.g. "Buying Hub"/"Selling Hub" or "My BUYSON") | confirmed issue |
| F-SHR-005 | Cross-side links in shared parts: footer "Order Tracking" -> `/buyer/orders` (site-header.tsx:260); footer "Supplier Hub" (279); AddToCart "View cart" (add-to-cart.tsx:181); RespondButton "Open in your invitations"/"Send a quote" -> `/supplier/rfqs/…` (respond-button.tsx:39, 56); WorkspaceMessages redirect to the other side (workspace-messages.tsx:26-29) | selling-mode user on public pages; user opening a chat link of the other side | Crossing sides only via the labelled switch, or links that name the side | These links move the user into the other hub and flip `tulay_mode` (proxy.ts:43-45) without saying so | Users land in the other workspace unexpectedly; public header then changes | P2 | clarify / gate (name the side or keep in current side) | confirmed issue |
| F-SHR-006 | Buyer nav "Suppliers" -> `/suppliers` (nav.ts:340) | buyer workspace, all widths | Workspace nav stays inside the workspace, or marks an exit | Opens the public directory in the public shell (different header, no sidebar) from inside the sidebar | Disorientation; the only other exit is labelled "Back to Marketplace" | P2 | move (to header exit) or clarify | confirmed issue |
| F-SHR-007 | Seller nav labels (nav.ts:344-356): "Auto Matching", "RFQ Invitations", "Buyer Requests", "Quotations", "Orders" | seller workspace | Distinct, plain names; seller orders distinguishable from purchases | Three request-related entries plus unexplained "RFQ"; "Orders" is the same label as the buyer's purchases | Comprehension; buyer vs seller orders confusion | P2 | clarify (e.g. "Sales Orders") | confirmed issue |
| F-SHR-008 | Request terminology across shared parts: nav "My RFQs", "New Request" (nav.ts:333, 339), ribbon "Post a Request" (389), tab "Post Request" (site-header.tsx:118), "+ New sourcing request"/"Create sourcing request"/"Review my RFQs" (dashboard-overview.tsx:13-21), rfq-detail eyebrow "Sourcing request" (rfq-detail.tsx:105), "← All requests" (36), card "Request quote" (supplier-card.tsx:239, supplier-row.tsx:299), chat "Request a quote" (chat-panel.tsx:746), form "Send RFQ"/"RFQ sent" (rfq-message-form.tsx:308, 220), heading "Request for quotation" (rfq-card.tsx:271), ai-basket "Request Quotes" (ai-basket.tsx:123) | buyer | One term for the buyer's request, RFQ explained once | Six names and three verb forms for the same object; "RFQ" never expanded in nav | Comprehension | P2 | consolidate | confirmed issue |
| F-SHR-009 | Chat list empty state, chat-panel.tsx:518 | seller workspace Messages (side=supplier) | Seller-appropriate empty text | "No chats yet. Use Message supplier or Request a Quote on any supplier to start one." | Tells a seller to start a buying action inside the seller hub | P2 | repair (side-specific copy) | confirmed issue |
| F-SHR-010 | RfqDetail conversation note, rfq-detail.tsx:254-256 | supplier and admin viewing an RFQ | Note matches the viewer | "Only you and this supplier can see this conversation." shown to suppliers (who are the supplier) and admins (who can see it) | Wrong statement about who can read messages | P2 | repair (role-specific text) | confirmed issue |
| F-SHR-011 | StatusPill raw enums, common.tsx:59 (≈40 consumers, e.g. app/(supplier)/supplier/profile/page.tsx:35, app/(buyer)/buyer/claims/page.tsx:56, rfq-detail.tsx:109) | all | Status words that match the user's mental model and stay consistent | Supplier "Verified" in seller/admin views but "Approved supplier" publicly (supplier-card.tsx:152, lib/data/catalog.ts:66 says UI never says verified); claim "Rejected" (supplier, escalatable) vs "Declined" (final) look identical; RFQ "Quoting" vs step "Quotations"; "Pending" means different things (product review, payout, refund, supplier) | Payment/claim/supplier state misread | P2 | repair (per-domain label maps in lib) | confirmed issue |
| F-SHR-012 | Shipment labels: TrackingTimeline Title Case (tracking-timeline.tsx:8-14) vs StatusPill sentence case on the same page (app/(buyer)/buyer/orders/[id]/page.tsx:211) | buyer order detail | One casing (style guide: sentence case for status) | "Picked Up", "In Transit", "Out For Delivery" next to "Picked up", "In transit" | Visual inconsistency | P3 | consolidate | confirmed issue |
| F-SHR-013 | Label maps duplicated and divergent: payment method ×4 (agreement-card.tsx:23-28, balance-actions.tsx:13-18, rfq-detail-client.tsx:361-364, cart-client.tsx:17-21) + raw `label()` "qrph" in admin/pay pages; return class ×3 (lib/agreements.ts:46-50 vs `sentence()` compare-client.tsx:80, marketplace-client.tsx:650 vs admin `label()`); claim type ("Change-of-mind return" claims/page.tsx:12 vs "Change of mind return" orders/[id]/page.tsx:26 vs "Return"); fulfilment mode `sentence` vs `label`; units raw "pcs"/"kg" (offer-form.tsx:176-180, rfq-message-form.tsx:270-274) vs "pieces"/"kilograms" (rfq-form.tsx:67-73) | all | One label map per enum in lib/ | Same value shown 2–4 different ways; DealCheckout lists methods in a different order | Inconsistency; admin sees raw codes | P3 | consolidate | confirmed issue |
| F-SHR-014 | Number formatting outside `qty()`: agreement-card.tsx:173, rfq-detail-client.tsx:124, rfq-message-form.tsx:189 (no grouping); duplicates at chat-panel.tsx:920, 951, rfq-card.tsx:28, offer-card.tsx:71, 121 | all | `qty()` everywhere | "1000 pcs" in some places, "1,000 pcs" in others | Minor inconsistency | P3 | repair | confirmed issue |
| F-SHR-015 | Time/date formats: `date()` ISO, `dateTime()` 24 h, cart-client.tsx:311, 371 12 h "3:04 PM", pay/fake/[ref]/page.tsx:47 "Dec 13, 2026, 3:04 PM", chat-panel.tsx:56-68 own clock + relative; ClaimThread and RFQ MessageThread show date only (claim-thread.tsx:62, rfq-detail-client.tsx:277) while chats show time | all | One date and one time style, PH time | Three time styles; message threads without times | Consistency | P3 | consolidate | confirmed issue |
| F-SHR-016 | Percent and centavo-input helpers re-implemented (percent: 8 sites incl. settings-client.tsx:74 "2.50%" vs percentLabel "2.5%"; centavos input: 6 sites listed in §3) | all | Use `percentLabel` / `centavosToInput` | Hand-rolled copies with different outputs | Consistency, risk of divergence in money input | P3 | consolidate | confirmed issue |
| F-SHR-017 | Currency in field labels: "(₱)" (offer-form.tsx:151, 185; rfq-message-form.tsx:129) vs "(PHP)" (rfq-detail-client.tsx:88 and 9 other sites) | all forms | One convention | Mixed ₱ and PHP | Minor | P3 | consolidate | confirmed issue |
| F-SHR-018 | Null price wording: "Ask for price" (product-card.tsx:72) vs "Price on request" (supplier-row.tsx:350, ai-basket.tsx:240, add-to-cart.tsx:171) | public | One phrase | Two phrases | Minor | P3 | consolidate | confirmed issue |
| F-SHR-019 | Offer/negotiation words: "Counter offer" (offer-card.tsx:259, chat-panel.tsx:612, 713) vs "counteroffer"/"Counteroffer" (offer-card.tsx:178, rfq-detail-client.tsx:64, 78); chat "Reject" (offer-card.tsx:264) vs RFQ "Decline" (rfq-detail-client.tsx:187); "Set an offer" (chat-panel.tsx:614, 758); quotations called "supplier offers" (rfq-detail.tsx:307) and "indicative offer" (391) | buyer, seller | One spelling; one verb per action; quotation ≠ offer | Mixed | Comprehension | P3 | consolidate | confirmed issue |
| F-SHR-020 | Units shown as "units" instead of the RFQ unit: rfq-detail.tsx:349, 391, 448; rfq-detail-client.tsx:124-125 | buyer, seller | "40 boxes" | "40 units quoted" next to "₱x / boxes" | Minor confusion | P3 | repair | confirmed issue |
| F-SHR-021 | RespondButton "Send a quote", respond-button.tsx:56 | seller on board | Verb matches result | Button only adds the request to invitations and opens it; no quote is sent | Misleading action label | P2 | clarify (e.g. "Respond" / "Start a Quote") | confirmed issue |
| F-SHR-022 | Select-supplier dialog submit "Select supplier and continue to payment", rfq-detail-client.tsx:163 | buyer | Continues to payment | Records the selection and refreshes; payment is a second step (DealCheckout) | Expectation mismatch | P3 | clarify | confirmed issue |
| F-SHR-023 | Chat header link "View request"/"View supplier" `hidden sm:inline` (chat-panel.tsx:769); details panel xl only (1131) | buyer/seller, < 640 px | Route from a thread to its request or supplier on phones | No link on phones in the dropdown or the full page | Lost navigation | P3 | repair | confirmed issue |
| F-SHR-024 | WorkspaceNav mobile strip, workspace-nav.tsx:20-35 | phones/tablets < lg | Active item scrolled into view (as category-chips.tsx:42-46 does) | Current page can be off-screen; strip aria-label "Workspace mobile" | Orientation | P3 | repair | confirmed issue |
| F-SHR-025 | Admin shell logo -> `/` (workspace-shell.tsx:119) | admin | Logo stays in the hub like buyer/seller (comment at 118) | Goes to public home | Inconsistent logo destination | P3 | clarify / retain (needs owner decision) | confirmed issue |
| F-SHR-026 | Auth word pairs: public "Sign in" (site-header.tsx:64, 130) vs workspace "Log Out" (workspace-shell.tsx:189); "Create Account" (site-header.tsx:65, 133) vs "Create account" (app/(auth)/login/login-client.tsx:182) | all | Matching pair (Sign in/Sign out) and one casing | Mixed | Minor | P3 | consolidate | confirmed issue |
| F-SHR-027 | Button casing vs style guide (Title Case for primary buttons/CTAs): sentence case in shared components — "Send offer", "Send RFQ", "Accept offer", "Message supplier", "Request quote", "View cart", "Pay balance", "Proceed to payment", "Select supplier", "Send message", "Save profile"; Title Case in others — "Add to Cart", "Request Quotes", "See All Results", "Create Account" | all | Follow docs/style-guide.md consistently | Mixed within the same screen (AddToCart "Add to Cart" + "View cart") | Inconsistency | P3 | consolidate (decide rule for secondary buttons) | confirmed issue |
| F-SHR-028 | Toggle buttons whose names do not track state: SaveButton aria-label and title "Save <x>" when already saved (save-button.tsx:61-67); Compare changes its name to "Added to compare" while also using aria-pressed (product-card.tsx:104-112) | all | Stable name + aria-pressed, or a name that says the next action | Tooltip says "Save" on an unsave; compare announces "Added to compare, pressed" | Minor a11y | P3 | repair | confirmed issue |
| F-SHR-029 | Full-screen panels without modal semantics: MessagesMenu panel below md (messages-menu.tsx:183-189, no aria-modal, no focus trap); AiChatSidebar drawer `aria-modal="true"` without a focus trap (ai-chat-sidebar.tsx:283-287) | phones | Modal semantics and focus containment | Tab moves into the hidden page behind | A11y | P3 | repair | confirmed issue |
| F-SHR-030 | AvatarUpload camera label has no focus indicator (avatar-upload.tsx:183-190; input is sr-only) | keyboard users | Visible focus on the upload control | Focus lands on an invisible input | A11y | P3 | repair | confirmed issue |
| F-SHR-031 | `Field` has no required marker; optional marking inconsistent ("Needed by (optional)", "Target price … optional" vs unmarked optional "Product type or variant", "Specifications", "Additional requirements", "Shipping / delivery fee (₱)") — form.tsx:94-136, rfq-message-form.tsx, offer-form.tsx | forms | Mark required or optional consistently | Mixed | Form comprehension | P3 | repair | confirmed issue |
| F-SHR-032 | DealCheckout `pay()` has no try/catch (rfq-detail-client.tsx:326-335) | buyer paying an RFQ deal | Network failure shows the standard "Could not reach the server…" toast like every other action | Silent failure; button re-enables | Missing feedback on a payment start | P3 | repair | confirmed issue |
| F-SHR-033 | AiBasket total, ai-basket.tsx:24-30, 65, 180-182 | AI Mode | Total says "from" while options are unpicked; unknown prices are not counted as ₱0 | Sticky total uses minimum option prices without "from"; a line whose variant price is unknown adds ₱0 | Understated total vs budget | P3 | repair | confirmed issue |
| F-SHR-034 | DashboardOverview, dashboard-overview.tsx (admin only) | admin | Admin copy; no dead branches | "Make your next business move…", "Your business at a glance", "Notifications about your sourcing activity will appear here.", "↗" (external-link glyph) on internal links; buyer/supplier branches unused | Wording; dead code | P3 | clarify / remove dead branches | confirmed issue |
| F-SHR-035 | RfqDetail marketing eyebrow "Compare with clarity" (rfq-detail.tsx:305) | buyer/seller/admin RFQ page | Plain section label | Slogan inside a workspace page | Minor | P3 | remove | confirmed issue |
| F-SHR-036 | AddToCart "Only N left" (add-to-cart.tsx:174-176) | product page | Scarcity wording only when stock is low | "Only 5,000 left" for any tracked stock | Misleading urgency | P3 | clarify | confirmed issue |
| F-SHR-037 | Error strings (§3): bare "Not found", "Not available", "Unknown status/action/supplier/counteroffer", "Invalid file path"; three reload phrasings; three sign-in phrasings; mixed final periods; "Apply as a supplier first." while the UI says "Switch to Selling"/"Sell on BUYSON"; "Claim accepted. The refund could not be sent yet…" returned as an error (claims.ts:139) | all | Specific, consistent sentences in the house style; success-with-warning not shown as an error toast | As listed | Recovery and comprehension | P3 | consolidate | confirmed issue |
| F-SHR-038 | Auth emails say "contact BUYSON support" with no address or link (supabase/templates/password-changed.html); SITE.supportEmail is still a placeholder (lib/site.ts:8) | account owner after a password change | A way to reach support | No contact given | Security-sensitive email with no recovery path | P3 | needs owner decision (support email is an open item) | confirmed issue |
| F-SHR-039 | SiteFooter `pb-16` (site-header.tsx:294) also on app/(auth)/layout.tsx, which has no bottom bar | auth pages, phones | No reserved gap | 64 px empty band under the footer | Visual | P3 | repair | confirmed issue |
| F-SHR-040 | lib/types.ts:7 `SupplierStatus` ("approved"…) differs from DB `supplier_status` ("verified", "under_review", "restricted"); lib/types.ts:201 comment says `confirmed` = COD only | developers (drives F-SHR-001, F-SHR-011) | Types and comments match the DB | Two status vocabularies for suppliers; stale order comment | Source of label bugs | P3 | repair | confirmed issue |
| F-SHR-041 | HeaderSearch category suggestions use the full static CATEGORIES list (header-search.tsx:364-373) while the mega menu uses live categories | public | Suggest only categories with live listings (or say none) | Can suggest an empty category | Dead end | P3 | repair | confirmed issue |
| F-SHR-042 | NotificationsLink accessible name "Notifications, 0 unread" (workspace-shell.tsx:40) vs Cart/Messages omitting the zero | workspace | Same pattern | Inconsistent | Minor | P3 | consolidate | confirmed issue |

Counts: P0 1, P1 1, P2 10, P3 30 (42 total).

---

## Terminology seen

| Concept | Exact words used | Where (file:line) |
| --- | --- | --- |
| Buying workspace | "Buyer Hub" (chip, CSS capitalize of "buyer hub"); "Switch to Buying"; "Account" (public link to it); "Your BUYSON buyer space" (dead branch) | workspace-shell.tsx:134-136, 152; site-header.tsx:69, 105; dashboard-overview.tsx:244 |
| Selling workspace | "Supplier Hub"; "Switch to Selling"; "Seller workspace"; "Supplier Hub" (footer); "your hub" | workspace-shell.tsx:134-136, 152; supplier-dashboard.tsx:86; site-header.tsx:279; app/(auth)/register/page.tsx:78 |
| Admin workspace | "Admin Hub"; "Your BUYSON admin space"; "Workspace overview" | workspace-shell.tsx:134; dashboard-overview.tsx:244, 263 |
| Mode (internal) | buying / selling; hub | lib/mode.ts:7, 12 |
| Workspace nav landmark | "Workspace", "Workspace mobile" | workspace-nav.tsx:56, 38 |
| Seller | "supplier" (nav, chat "Supplier", "Message supplier", "Approved supplier", "Apply as a supplier first."), "seller" ("Seller workspace"), "Sell on BUYSON", "Selling"; "vendor" not used | chat-panel.tsx:738, 903; supplier-card.tsx:152; lib/actions/supplier.ts:42; supplier-dashboard.tsx:86; site-header.tsx:50 |
| Buyer | "Buyer", "From buyer", "Buyer contact", "For Buyers", "Why Buy on BUYSON" | chat-panel.tsx:738; rfq-card.tsx:272; rfq-detail.tsx:141; site-header.tsx:49, 268 |
| Business profile | "Business Profile" (buyer nav), "Company Profile" (seller nav), "Edit storefront profile", "Edit business profile", "Business profile" (form title), "Supplier storefront" (page eyebrow), "Manage company profile" | nav.ts:332, 346; account-form.tsx:48, 86, 91; app/(supplier)/supplier/profile/page.tsx:32; dashboard-overview.tsx:25 |
| Account | "My Account" (nav), "My account: <name>" (avatar), "Account" (public icon/tab -> hub overview), "Personal details", "Edit personal details" | nav.ts:341, 355, 374; workspace-shell.tsx:64; site-header.tsx:76, 105, 120; account-form.tsx:47, 97 |
| Storefront / store | "View my storefront", "Edit storefront profile", "Business / store name", "View storefront" | workspace-shell.tsx:57; account-form.tsx:86, 138; app/(supplier)/supplier/profile/page.tsx:83 |
| Buyer's request | "My RFQs", "New Request", "Post a Request", "Post Request", "+ New sourcing request", "Create sourcing request", "Review my RFQs", "Sourcing request · <ref>", "← All requests", "Request for quotation", "Request a quote", "Request quote", "Request Quotes", "Send RFQ", "RFQ sent", "Cancel request" | nav.ts:333, 339, 389; site-header.tsx:118; dashboard-overview.tsx:13, 20, 21; rfq-detail.tsx:36, 105; rfq-card.tsx:271; chat-panel.tsx:746; supplier-card.tsx:239; ai-basket.tsx:123; rfq-message-form.tsx:220, 308; rfq-detail-client.tsx:201 |
| Request board (seller view) | "Buyer Requests", "RFQ Invitations", "Open in your invitations", "Added to your RFQ invitations", "View opportunities", "View invitations", "← RFQ invitations", "Auto Matching" | nav.ts:348-349, 390; respond-button.tsx:39, 54; dashboard-overview.tsx:14, 26; rfq-detail.tsx:37 |
| Quote | "Quotations" (nav, metric), "Latest quotations", "Supplier quotation", "Quote <ref> rev N", "Revise quote", "supplier offer(s)", "indicative offer", "Send a quote", "Sign in to quote", "Quotation history", "Quotes & Requests" (notification tab) | nav.ts:350; rfq-detail.tsx:306-307, 381, 391, 430; quote-comparison.tsx:147; respond-button.tsx:46, 56; dashboard-overview.tsx:27; notifications-list.tsx:62 |
| Offer (chat negotiation) | "Set an offer", "Counter offer", "Your offer", "Supplier's counteroffer", "Buyer's offer", "Accept offer", "Reject", "Withdraw", "Send offer", "Offer sent/accepted/rejected/withdrawn", "Negotiation history", "Negotiations" (filter), "These terms are locked." | chat-panel.tsx:105, 136-139, 612-628, 943; offer-card.tsx:253-268, 300; offer-form.tsx:129, 257 |
| Counteroffer (RFQ page) | "Counteroffer", "Propose a counteroffer", "Send counteroffer", "Counteroffer sent/accepted/declined", "Accept"/"Decline", "No counteroffers yet." | rfq-detail-client.tsx:44, 64, 78, 107, 179, 184-187; rfq-detail.tsx:249 |
| Agreement | "Order details", "Version N", "I agree to these terms and confirm", "Confirmed"/"Not yet" | agreement-card.tsx:159, 162, 299, 320 |
| Order / purchase / sale | "Orders" (both navs), "Order Tracking", "View order", "view order", "Order <ref> · <status>", "Order awaiting payment/placed", "Order placed" | nav.ts:336, 351; site-header.tsx:260; agreement-card.tsx:367, 376; rfq-detail.tsx:157-159, 275 |
| Claim / return / refund / dispute | "Claims" (navs, notification tab), "Returns and Refunds", "Return class", "Standard (stock item)/Custom-made/Final sale", "Change-of-mind return"/"Change of mind return", "open a dispute" (returns page), "Refund pending", "Escalated", "Rejected", "Declined" | nav.ts:337, 352; site-header.tsx:258; lib/agreements.ts:46-50; app/(buyer)/buyer/claims/page.tsx:12; app/(buyer)/buyer/orders/[id]/page.tsx:26; app/(public)/returns/page.tsx:59; common.tsx:44 |
| Payout | "Payouts" (seller and admin nav); payout statuses "Scheduled", "Released", "Cancelled" | nav.ts:354, 369; common.tsx:46 |
| Payment | "Pay ₱x", "Pay downpayment ₱x", "Pay balance [₱x]", "Pay delivery difference ₱x", "Proceed to payment", "Payment method", "Pay with", "Balance due ₱x", "Fully paid", "Downpayment", "Balance", "Remind buyer to pay the balance", "Reminder sent" | agreement-card.tsx:128-129, 388, 397, 407, 413; balance-actions.tsx:245, 274; rfq-detail-client.tsx:359, 368 |
| Payment methods | "QR Ph (scan with any bank or e-wallet app)", "Card", "GCash / Maya (e-wallet)", "Online banking"; raw "qrph", "ewallet", "online banking" | agreement-card.tsx:23-28; balance-actions.tsx:13-18; rfq-detail-client.tsx:361-364; app/(admin)/admin/payments/page.tsx:154 |
| Cart | "Cart" (icon, nav), "Cart, N line(s)", "Add to Cart", "View cart", "Added to cart", "Already in your cart. Cart quantity set to N.", "Add N item(s) to cart" | workspace-shell.tsx:25; site-header.tsx:149, 153; add-to-cart.tsx:130, 179, 182; ai-basket.tsx:94, 186 |
| Saved | "Saved" (buyer nav), "Save <name>" | nav.ts:334; save-button.tsx:61 |
| Compare | "Compare", "Added to compare", "N of M selected", "Clear", "You can compare up to N products" | product-card.tsx:106, 111; compare-tray.tsx:205-211 |
| Messages / chat | "Messages" (icon, tab, dialog name, link "See all in Messages"), "Chats" (panel heading), "Search chats", "Pick a chat to read it.", "Conversation" (RFQ panel), "Supplier conversation", "Message supplier", "Send message", "Messaging is closed for this request."; AI Mode also uses "chats"/"New chat"/"Chat history"; "inbox" only in an auth message | messages-menu.tsx:167, 186; chat-panel.tsx:444, 453, 546, 1126, 215; rfq-detail.tsx:253; rfq-detail-client.tsx:255; message-supplier-button.tsx:38; ai-chat-sidebar.tsx:197, 253 |
| Notifications | "Notifications, N unread", tabs "All/Orders/Quotes & Requests/Claims/System", "No notifications yet", "Recent updates", "All caught up." | workspace-shell.tsx:40; notifications-list.tsx:59-80; dashboard-overview.tsx:303, 323 |
| Verification | "Approved supplier", "How We Verify Suppliers", "Verified" (status pill), "Your company is not verified yet." | supplier-card.tsx:152; site-header.tsx:259; common.tsx:35; dashboard-overview.tsx:257 |
| Marketplace / catalogue | "Products" (ribbon), "Back to Marketplace", "Explore Products", "Browse marketplace", "All Categories", "Browse All Categories", "View All in <category>" | nav.ts:386; workspace-shell.tsx:131; site-header.tsx:269; dashboard-overview.tsx:22; mega-menu.tsx:263, 274, 320 |
| Sign in / out | "Sign in", "Create Account", "Create account", "Log Out", "Sign in to quote", "Sign in first.", "Sign in to continue." | site-header.tsx:64-65, 130-133; login-client.tsx:182; workspace-shell.tsx:189; respond-button.tsx:46; lib/actions/account.ts:19; orders.ts:100 |
| Order status words | Pending payment, Paid, Confirmed, Confirmed (cash on delivery), In production, Shipped, Delivered, Completed, Cancelled; "awaiting payment", "placed" | common.tsx:40 via sentence(); app/(buyer)/buyer/orders/[id]/page.tsx:42; rfq-detail.tsx:157 |
| Payment / refund / checkout status words | Pending, Paid, Failed, Expired, Needs review, Succeeded | common.tsx:46 via sentence() |
| Shipment status words | Booked, Picked up/Picked Up, In transit/In Transit, Out for delivery/Out For Delivery, Delivered, Failed attempt, Returned | common.tsx:42; tracking-timeline.tsx:8-14 |
| Claim status words | Open, Awaiting return, Refund pending, Replacement pending, Rejected, Escalated, Declined, Resolved, Cancelled | common.tsx:37, 44 |
| RFQ status words | Draft, Under review, Needs information, Matching, Invited, Quoting, Supplier selected, Cancelled; steps Submitted, Matching, Invited, Quotations, Selected | common.tsx:35-36; rfq-detail.tsx:24-30 |
| Offer status words | Waiting for reply, Replaced by a counteroffer, Accepted, Rejected, Withdrawn, Expired | offer-card.tsx:16-23 |
| Invite status words | Invited, Accepted, Declined | common.tsx via sentence() |
| Supplier / product / account status words | Pending, Under review, Verified, Rejected, Suspended, Restricted / Draft, Pending, Approved, Rejected, Archived / Active, Suspended | common.tsx:35-37 |
| Proof / payout status words | Sent, Approved, Changes requested / Scheduled, Released, Cancelled | common.tsx:45-46 |
| Primary action verbs (shared) | Search, Add to Cart, Request quote, Message supplier, Send RFQ, Send offer, Accept offer, Counter offer, Send counteroffer, Select supplier, Select supplier and continue to payment, Proceed to payment, Pay ₱x, Pay balance, I agree to these terms and confirm, Use this address, Save, Send message, Send a quote, Cancel request, Keep it open, Revise quote, Edit draft, Edit and resubmit, Save profile, Use my location, Clear pin, New chat, Choose, Log Out | see S-SHR sections |
| Peso format | `php()` -> "₱1,250.00", "-₱…", null -> "Not provided"; "₱x / unit", "₱x per unit", "₱x/unit"; field labels "(₱)" and "(PHP)" | lib/format.ts:5-13; product-card.tsx:75-76; offer-card.tsx:230; rfq-detail.tsx:443 |
| Quantity format | `qty()` en-PH grouping "1,000"; "Min. order: N unit", "Minimum order: N unit", "MOQ from N", "Qty N", "N units quoted" | lib/format.ts:31; product-card.tsx:81; add-to-cart.tsx:156; supplier-row.tsx:317-318; ai-basket.tsx:111; rfq-detail.tsx:391 |
| Percent format | "50%", "2.5%" (percentLabel); "2.50%" (admin settings) | lib/offers.ts:58; settings-client.tsx:74 |
| Date format | `date()` "2026-12-13" (Asia/Manila), missing "—"; `dateTime()` "2026-12-13 15:04"; chat "now/5m/3h/2d"; cart "3:04 PM"; pay page "Dec 13, 2026, 3:04 PM"; AI history "Today/Yesterday/Previous 7 days/Previous 30 days/Older" | lib/format.ts:47-50; chat-panel.tsx:60-68; cart-client.tsx:311; app/pay/fake/[ref]/page.tsx:47; ai-chat-sidebar.tsx:14 |
| Empty / missing value | "—" (Row, date), "Not provided", "Not specified", "None", "Not decided", "Not paid" | common.tsx:99; lib/format.ts:6; rfq-detail.tsx:213; quote-comparison.tsx:68 |
