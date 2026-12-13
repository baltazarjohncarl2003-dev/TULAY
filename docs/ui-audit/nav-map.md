# Navigation maps

Target navigation for Stage B onward. Existing URLs stay (`/supplier/*` keeps its name; only display text says "Seller"). Owner decision 2026-12-13: catalog pages (`/marketplace`, `/products/*`, `/suppliers/*`, `/categories`, `/compare`, `/search`, `/requests`) use the public shell for guests and the **buyer shell** for signed-in users.

## Shared shell rules

- **Workspace label**, always visible at every width, next to the logo: "Buyer workspace" or "Seller workspace · {store name}" (truncates the store name, never the words). Text plus icon; colour only reinforces.
- **Switch control** in the account menu and, from 640 px up, in the header: "Switch to Seller Workspace" / "Switch to Buyer Workspace". At most two interactions on phones (open the account menu, then tap Switch). A user with no seller record sees **Start Selling** → seller onboarding at `/supplier`. A dirty form asks: **Stay** or **Discard Changes and Switch**.
- **Logo**: buyer → `/buyer`; seller → `/supplier`; admin → `/admin`; guest → `/`.
- A link that crosses to the other workspace names the destination ("Open in Buyer Workspace"). No other link crosses.
- Each workspace has its own `not-found` and `error` pages that keep its shell.
- Tabs are independent: the URL decides the shell. The `tulay_mode` cookie only picks the landing page at neutral entry points (`/login` with no `next`, the public header's Account link).

## Buyer workspace

Header (desktop): logo · **Buyer workspace** · product/supplier search · Browse · Quotes · Purchases · Messages · Cart · Notifications · Account menu.
Mobile: header logo · label · Cart · Notifications · Account; bottom bar **Browse · Quotes · Purchases · Messages · Account**.

| Destination | Pages (existing route → display name) |
| --- | --- |
| **Browse** | `/buyer` Home (search, Needs Your Attention, recent quotes); `/marketplace` Products; `/suppliers` Suppliers; `/categories` Categories; `/search` AI Mode; `/compare` Compare; `/products/[id]`; `/suppliers/[id]`; `/requests` Buyer Requests (read-only view of the public board) |
| **Quotes** | `/buyer/rfqs` My Quote Requests (tabs: Active, Drafts, Closed); `/buyer/rfqs/new` Request Quotations; `/buyer/rfqs/[id]` Quote Request {ref} with Quotes Received |
| **Purchases** | `/buyer/orders` My Purchases; `/buyer/orders/[id]` Purchase {ref}; `/buyer/claims` Problems & Returns; `/buyer/claims/[id]`; `/buyer/cart` Cart (header icon) |
| **Messages** | `/buyer/messages` Messages (conversations as the buyer) |
| **Account** | `/buyer/account` Account (personal details, picture, password, sign out); `/buyer/profile` Business Details; `/buyer/addresses` Delivery Addresses; `/buyer/saved` Saved; `/buyer/notifications` Notifications (header bell) |

Account menu: Account · Business Details · Delivery Addresses · Saved · Switch to Seller Workspace (or Start Selling) · Help · Log Out.

## Seller workspace

Header (desktop): logo · **Seller workspace · {store}** · seller search (products, sales orders, quotes) · Preview Store (new tab) · Messages · Notifications · Account menu.
Desktop sidebar, grouped. Mobile: bottom bar **Overview · Products · Orders · Quotes · More**; Messages icon stays in the header; More opens the remaining groups.

| Group | Pages (existing route → display name) |
| --- | --- |
| **Overview** | `/supplier` Overview (tasks first: orders to act on, unanswered invitations, quotes expiring, listing problems; then figures with their period); `/supplier/search` Search (this store only; also in the header from 1024 px) |
| **Products** | `/supplier/products` Products (add, edit, stock, archive) |
| **Sales Orders** | `/supplier/orders` Sales Orders; `/supplier/orders/[id]` Sales Order {ref}; `/supplier/claims` Problems & Returns; `/supplier/claims/[id]`; `/ship/waybills` Waybills (print, from an order) |
| **Quotes** | `/supplier/invites` Invitations; `/supplier/requests` Buyer Requests; `/supplier/quotes` Quotes Sent; `/supplier/rfqs/[id]` Quote Request {ref}; `/supplier/rfqs/[id]/quote` New Quote / Revise Quote |
| **Messages** | `/supplier/messages` Messages (conversations as the store) |
| **Finance** | `/supplier/payouts` Payouts |
| **Business** | `/supplier/profile` Store Profile (incl. pickup address, vehicle, fallback delivery fees); `/supplier/reviews` Reviews; `/supplier/auto-matching` Matching Preferences; `/supplier/account` Account; `/supplier/notifications` Notifications (header bell) |

Account menu: Account · Store Profile · Preview Store · Switch to Buyer Workspace · Help · Log Out.

Seller state (`supplier.status`): no record or `pending` → Overview shows the application steps; Products, Quotes and Finance show what applying unlocks with one working action ("Continue Application"); `verified` → everything; `restricted`/`suspended` → read-only lists with the reason and "Contact Support"; `rejected` → reason and "Edit and Resubmit". The database already enforces each state; the shell only stops offering what would fail.

## Admin

Unchanged structure (separately authorized). Fixes in Stage E: logo → `/admin`; nav roles match page checks (F-ADM-003, -004, -006); "needs role" message instead of empty lists.

## Public (guests)

Header: logo · search · Products · Suppliers · Buyer Requests · How It Works · Sign In · Create Account. Footer: For Buyers · Sell on BUYSON · Help · Contact · legal. Request Quotations and Sell entries go through sign-in with a validated `next`.
