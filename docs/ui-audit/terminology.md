# Terminology and formatting register

One name per concept, different names for different concepts. Case follows `docs/style-guide.md`: Title Case for page titles, section headings, nav items and buttons; sentence case for messages, notices, empty states and help text. Words found today are in `inventory/*.md` ("Terminology seen"). Internal identifiers (`/supplier` routes, `supplier_id`, enum values, `tulay_*` cookies) do not change; only display text does.

## Workspaces and roles

| Concept | Use | Retire from the UI |
| --- | --- | --- |
| Buying side | **Buyer workspace** | buyer hub, Buyer Hub, buying, your buyer space |
| Selling side | **Seller workspace · {store name}** | supplier hub, Supplier Hub, selling hub, selling, Seller Center |
| Admin side | **Admin** (header label "BUYSON Admin") | Admin Hub, admin space |
| Switch | **Switch to Seller Workspace** / **Switch to Buyer Workspace** | Switch to Selling / Switch to Buying, bare ⇄ icon |
| Not yet a seller | **Start Selling** | Become a supplier, Create a Supplier Account, Sell on BUYSON to quote (as button labels; "Sell on BUYSON" stays as the marketing page name) |
| The user's own selling business, in the seller workspace | **your store**; edit page **Store Profile**; public page **Storefront** | Company Profile, supplier business profile, storefront profile |
| The business a buyer sources from | **supplier** | seller (on buyer pages), vendor |
| The other party, seen by a seller | **buyer** | customer (except "Customer support") |
| Admin's word for a selling account | **supplier** (admin pages keep it) | — |

## Requests, quotes and offers

| Concept | Use | Retire |
| --- | --- | --- |
| A buyer's posted request to many suppliers | **quote request**. Create button **Request Quotations** (phone tab short form: **Get Quotes**). First mention on a page may add "(RFQ)". | RFQ alone, My RFQs, New RFQ, + New RFQ, New Request, Post a Request, Post Request, sourcing request, requirement |
| Asking one supplier in chat | **Ask for a Quote** | Request quote, Request a Quote, send an RFQ, Send RFQ |
| A supplier's price answer | **quote** (noun). Buyer list **Quotes Received**; seller list **Quotes Sent**. | quotation, supplier offer, indicative offer, commercial proposal |
| Seller's version of a quote | **Revision {n}** | rev N, quotation version |
| Chat negotiation step | **offer**, **counteroffer** (one word) | Counter offer, Set an offer |
| Public board of open requests | **Buyer Requests** (seller workspace) | What buyers need, Open requests |
| A request a seller was invited to | **invitation**; list **Invitations** | RFQ Invitations, Assigned RFQs |
| Seller matching settings | **Matching Preferences** | Auto Matching, Automatic Matching |

## Orders, money and after-sales

| Concept | Use | Retire |
| --- | --- | --- |
| An order, buyer view | **purchase**; list **My Purchases**; detail **Purchase {ref}** | Orders (buyer nav), My Orders, Order Tracking (footer → "Track a Purchase") |
| An order, seller view | **sales order**; list **Sales Orders**; detail **Sales Order {ref}** | Orders (seller nav) |
| A buyer's problem with an order | **problem report**; action **Report a Problem**; list **Problems & Returns** | Claims (buyer and seller UI; admin keeps "Claims") , dispute |
| Return of goods | **return** | — |
| Money back | **refund** | — |
| Seller money from sales | **payout**; area **Finance** | earnings, What BUYSON owes |
| Buyer basket | **Cart** | — |
| Conversations | nav **Messages**; one thread **conversation** | Chats (heading), inbox |
| Alerts | **Notifications** | updates (as a noun for notifications) |
| Personal settings | **Account** (Personal Details, Security) | My Account |
| Buyer company info | **Business Details** | Business Profile |
| Addresses | buyer **Delivery Addresses**; seller **Pickup Address** | Addresses |
| Session | **Sign In** / **Sign Out** (controls); **Create Account**; messages say "Sign in to …" | Log In, Log Out, Login (as a button), Create account (lower-case button) |

## Status display (one shared map, never raw enum text)

Status pills are sentence case (style guide). Order and payment labels live in `lib/order-display.ts` (`ORDER_STATUS_LABEL`, `paymentSummary`); use them, never a local copy.

**Order (fulfilment):** pending_payment **Awaiting payment** · paid / confirmed **Confirmed** · in_production **In production** · shipped **Shipped** · delivered **Delivered** · completed **Completed** · cancelled **Cancelled**.
**Payment (a second pill beside the order status):** **Unpaid · {due now}** · **Balance due · {₱}** · **Delivery difference due · {₱}** · **Fully paid** · **Paid, partly refunded** · cancelled: **Refunded** / **Not charged**. Never "cash on delivery" while COD is off.
**Supplier:** verified **Verified** everywhere (public badge "Verified supplier"; retire "Approved supplier").
**Claim:** rejected **Rejected by supplier** (buyer can ask BUYSON to review) · declined **Declined by BUYSON** (final) · others as sentence words.
**Shipment:** Booked · Picked up · In transit · Out for delivery · Delivered · Failed attempt · Returned to supplier (one spelling in pills and timeline).
**Quote request:** draft **Draft** · under_review **In review** · needs_information **Needs information** · matching/invited **Finding suppliers** · quoting **Quotes coming in** · supplier_selected **Supplier selected** · cancelled **Cancelled**.

## Formatting

| Item | Rule | Helper |
| --- | --- | --- |
| Money | "₱1,250.00"; negative "−₱5.00"; missing "Not provided" | `php()` only (lib/format.ts) |
| Unit price | "₱12.50 / pc" (spaced slash, singular unit) | `php()` + `unitWord(1, unit)` |
| Quantity with the request's unit | "40 boxes", "1 box"; never "units" when the unit is known | `qty()` + `unitWord(n, unit)` |
| Money input label | "(₱)" not "(PHP)"; placeholder "0.00"; `inputMode="decimal"` | `centavosToInput()` |
| Quantity | "1,000 pcs"; minimum order **MOQ: 1,000 pcs** | `qty()` |
| Date | "2026-12-13" (Asia/Manila); missing "—" | `date()` |
| Date and time | "2026-12-13 15:04" | `dateTime()` |
| Relative time | chat list only: "now", "5m", "3h", "2d" | `ago()` in chat-panel |
| Percent | "2.5%" | `percentLabel()` |
| Unknown vs zero | Unknown fee **Not yet known**, never ₱0.00 | — |
