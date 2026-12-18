# Feature audit, 2026-12-18

A read of the code against the owner's "nice to have" list (159 items). HAVE 62, PARTIAL 50, MISSING 47. Code read only; the app was not run. The last section is the recommendation: what to build, in what order, and what to skip and why.

Two limits change many rows: **PayMongo is not implemented** (only the fake gateway works until business registration), and **there is no email, SMS or push sender** (no Resend package), so every order notification is in-app only.

## Global & Layout
| Item | Status | Evidence |
|---|---|---|
| Announcement / Promo Bar | PARTIAL | `components/prelaunch-notice.tsx`: pre-launch strip on /buyers and /how-it-works only |
| Header / Navigation Bar | HAVE | `components/site-header.tsx` |
| Mega Menu / Category Drawer | HAVE | `components/mega-menu.tsx` |
| Search Bar (Autocomplete & Recent) | PARTIAL | `components/header-search.tsx`: autocomplete, no recent searches |
| Location / Delivery Area Selector | PARTIAL | Region filter on the product list only |
| Language & Currency Switcher | MISSING | |
| Mini-Cart / Slide-Out Drawer | PARTIAL | Cart icon with line count, no drawer |
| Notification Bell / Dropdown | PARTIAL | Bell links to a page, no dropdown |
| Breadcrumbs | HAVE | Product page, marketplace |
| Footer (Sitemap, Socials, Badges, Newsletter) | PARTIAL | Link columns only |
| Live Chat / Support Widget | MISSING | |
| Toast Notifications & Alerts | HAVE | `components/ui/sonner.tsx`, `components/flash-toast.tsx` |
| Cookie Consent Banner | MISSING | |
| Back-to-Top Button | MISSING | |

## Storefront & Discovery
| Item | Status | Evidence |
|---|---|---|
| Homepage | HAVE | `app/(public)/page.tsx` |
| Hero Banner / Carousel | PARTIAL | Swipe row of search ideas, no hero banner |
| Flash Sales / Deals / Clearance | MISSING | |
| New Arrivals & Best Sellers | PARTIAL | "New Listings" and newest sort, no best sellers |
| Category & Sub-Category Pages | HAVE | `/categories`, `/marketplace?category=` |
| Collection / Campaign Landing | MISSING | `/admin/promotions` is a placeholder |
| Product Listing Page | HAVE | `app/(public)/marketplace/page.tsx` |
| Search Results Page | HAVE | `/marketplace?q=`, AI Mode `/search` |
| Filter & Sort Controls | PARTIAL | Price, category, type, region, MOQ; no rating or attributes |
| Quick View Modal | HAVE | `marketplace-client.tsx` |
| Product Comparison Page | HAVE | `app/(public)/compare/page.tsx` |
| Product Detail Page | HAVE | `app/(public)/products/[id]/page.tsx` |
| Image Gallery / Zoom / Video / 360 | PARTIAL | Main image plus fixed thumbnails, no zoom |
| Variant Selector | PARTIAL | One option dropdown, no SKU or multi-axis |
| Size Guide / Spec Sheet Modal | PARTIAL | Specs table on the page |
| Stock & Availability Indicator | HAVE | `components/add-to-cart.tsx` |
| Shipping Fee & ETA Calculator | PARTIAL | Cart only, per order not by quantity, no ETA |
| Reviews, Ratings & Photo Gallery | PARTIAL | Store-level reviews only |
| Product Q&A Section | MISSING | |
| Related / Cross-Sell / Up-Sell | HAVE | "More From" and "Similar Listings" |
| Recently Viewed Bar | MISSING | |
| Brand Directory | PARTIAL | Supplier directory only |
| Brand / Seller Storefront Page | HAVE | `app/(public)/suppliers/[id]/page.tsx` |

## Cart & Checkout
| Item | Status | Evidence |
|---|---|---|
| Shopping Cart Page | HAVE | `app/(buyer)/buyer/cart/page.tsx` |
| Save for Later List | MISSING | |
| Voucher / Promo Code Input | MISSING | |
| Gift Wrap / Gift Message | MISSING | |
| Checkout Page | HAVE | Single page inside `cart-client.tsx` |
| Guest Checkout Option | MISSING | Add to cart sends guests to /login |
| Shipping Address Form / Selector | HAVE | Cart address radios, address book |
| Billing Address Form / Selector | MISSING | |
| Delivery Method / Courier Selector | PARTIAL | Set in quotes; no choice in the cart |
| Store Pickup / Drop-off Locator | MISSING | `buyer_pickup` mode only |
| Payment Method Selector | HAVE | QR Ph, card, e-wallet, banking; `lib/payment-display.ts` |
| Order Summary Breakdown | PARTIAL | Subtotal, delivery, total; no discount lines |
| 3DS / OTP Payment Verification | MISSING | PayMongo not implemented (PayMongo hosts this) |
| Order Confirmation Page | PARTIAL | Toast, then /buyer/orders |
| Payment Failed / Retry Page | PARTIAL | "Continue Payment" in cart and order page |

## Buyer Account & Post-Purchase
| Item | Status | Evidence |
|---|---|---|
| Login Page | HAVE | `app/(auth)/login/page.tsx` |
| Sign Up / Registration | HAVE | `app/(auth)/register/page.tsx` |
| Social Login / OAuth | MISSING | No provider enabled |
| Forgot & Reset Password | HAVE | Login forgot mode, `/reset-password` |
| Email / Phone OTP Verification | PARTIAL | Email confirm link only |
| Account Dashboard | HAVE | `components/buyer-dashboard.tsx` |
| Profile & Personal Info | HAVE | `/buyer/account`, `/buyer/profile` |
| Security & 2FA Settings | PARTIAL | `/mfa` exists, not linked from account settings |
| Notification Preferences | MISSING | |
| Order History | HAVE | `/buyer/orders` |
| Order Detail Page | HAVE | `/buyer/orders/[id]` |
| Printable Invoice / Receipt | MISSING | |
| Live Order Tracking | HAVE | `tracking-timeline.tsx` |
| Address Book | HAVE | `/buyer/addresses` |
| Saved Payment Methods | MISSING | |
| Digital Wallet / Store Credit | MISSING | |
| Loyalty Points / Rewards | MISSING | |
| Referral Program | MISSING | |
| Wishlist / Saved Items | HAVE | `/buyer/saved` |
| Followed Stores / Sellers | PARTIAL | Saved suppliers, no follow updates |
| My Reviews & Ratings | PARTIAL | On order detail only |
| Returns, Refunds & Exchanges | HAVE | `/buyer/claims` |
| Dispute Resolution Center | HAVE | `escalate_claim`, admin claims |
| Buyer-Seller Messaging | HAVE | `/buyer/messages` |
| Customer Support Tickets | PARTIAL | Contact form to admin inbox; buyer cannot see tickets |

## B2B / Wholesale
| Item | Status | Evidence |
|---|---|---|
| Business Account & Sub-Accounts | PARTIAL | Business details, no sub-accounts |
| Quick Order / Bulk SKU Entry | PARTIAL | AI Mode turns a list into cart lines |
| CSV Bulk Order Upload | MISSING | |
| RFQ Form | HAVE | `/buyer/rfqs/new` |
| Quote Comparison & Negotiation | HAVE | `components/quote-comparison.tsx`, chat offers |
| Tiered / Volume Pricing Tables | HAVE | `price_tiers`, `lib/pricing.ts` |
| MOQ Controls | HAVE | Product form, cart, `start_checkout` |
| Credit Terms / Net-30 | PARTIAL | Downpayment and balance only |
| PO Upload & Approval | MISSING | |

## Seller / Vendor Portal
| Item | Status | Evidence |
|---|---|---|
| Registration & Onboarding | HAVE | `/sell`, supplier profile checklist |
| KYC / Document Verification | HAVE | `supplier_documents`, 4 required documents |
| Dashboard & Sales Analytics | PARTIAL | Counts and tasks, no sales charts |
| Catalog Manager (Add/Edit/Archive) | HAVE | Product form, listing history |
| Bulk Product Upload | MISSING | |
| Variant & SKU Manager | PARTIAL | Options with price and stock, no SKU codes |
| Inventory & Low-Stock Alerts | PARTIAL | Out-of-stock task, no threshold |
| Pricing, Discounts & Bundles | PARTIAL | Tiers and option deltas only |
| Store Vouchers & Campaign Opt-In | MISSING | |
| Order Management Queue | HAVE | `/supplier/orders` tabs |
| Packing Slip & Waybill | HAVE | `/ship/waybills` |
| Return/Refund/Cancel Approvals | HAVE | Supplier claim actions |
| Seller Inbox / Buyer Chat | HAVE | `/supplier/messages` |
| Storefront Decorator | PARTIAL | Logo and description only |
| Review & Rating Management | HAVE | `/supplier/reviews`, replies |
| Finance & Transaction Ledger | PARTIAL | Balance and payouts, no line-by-line ledger |
| Payouts, Withdrawals & Bank | PARTIAL | Payout list, no bank settings |
| Tax & Commission Statements | MISSING | |
| Staff / Sub-Account Permissions | MISSING | |

## Admin / Operations
| Item | Status | Evidence |
|---|---|---|
| Super Admin Dashboard | PARTIAL | Work queue, no GMV or user metrics |
| Analytics & Custom Reporting | MISSING | |
| User Management | HAVE | `/admin/users` |
| Seller Application & KYC Moderation | HAVE | Supplier review buttons |
| Product & Catalog Moderation | HAVE | Product review buttons |
| Category, Tag & Attribute Manager | MISSING | Categories change only by migration |
| Brand Registry Manager | MISSING | |
| Order Management & Overrides | HAVE | Mark delivered, void, refund, record return |
| Dispute, Refund & Chargeback | HAVE | Admin claims, refunds; no chargeback flow |
| Payout & Commission Reconciliation | HAVE | `/admin/payouts`, `/admin/ledger` |
| CMS / Landing Page Builder | MISSING | |
| Homepage Banner & Featured Slots | MISSING | Placeholder page |
| Promo, Voucher & Flash Sale Engine | MISSING | |
| Email/SMS/Push Templates | PARTIAL | Three auth emails, no editor |
| Tax Rules & Regions Config | MISSING | Tax entered per quote |
| Shipping Zones, Rates & Courier API | PARTIAL | Flat fee, 4 fixed zones, keys in environment |
| Payment Gateway Config | PARTIAL | Fee rates in settings |
| RBAC | HAVE | `admin_roles` sub-roles |
| Activity & Audit Logs | HAVE | `/admin/audit` |
| API Keys & Webhooks Manager | MISSING | |

## Trust, Content & Legal
| Item | Status | Evidence |
|---|---|---|
| About Us | HAVE | `/about` |
| Contact Us | HAVE | `/contact` |
| Help Center / Knowledge Base | PARTIAL | Topic tiles, no articles |
| FAQ Page | PARTIAL | Seller FAQ on `/sell` only |
| Blog / Editorial / Guides | MISSING | |
| Store / Branch Locator | MISSING | |
| Affiliate / Partner Program | MISSING | |
| Careers & Press | MISSING | |
| Terms of Service | HAVE | `/terms` |
| Privacy Policy | HAVE | `/privacy` |
| Cookie Policy | PARTIAL | Section inside the privacy page |
| Return & Refund Policy | HAVE | `/returns` |
| Shipping & Delivery Policy | PARTIAL | Terms section 5 only |
| Seller / Merchant Agreement | PARTIAL | Clauses inside `/terms` |
| Accessibility Statement | MISSING | |

## Transactional Notifications
| Item | Status | Evidence |
|---|---|---|
| Welcome Message | MISSING | |
| Account & OTP Verification | HAVE | `supabase/templates/confirm-email.html` |
| Password Reset | HAVE | Reset and password-changed templates |
| Order Confirmation & Receipt | PARTIAL | In-app only |
| Shipping Confirmation & Tracking | PARTIAL | In-app only |
| Out for Delivery & Delivered | PARTIAL | In-app "Delivered" only |
| Review Request | MISSING | |
| Abandoned Cart Reminder | MISSING | |
| Back-in-Stock & Price Drop | MISSING | |
| Return / Refund Status Updates | PARTIAL | In-app only |
| Seller New Order & Payout Alerts | PARTIAL | In-app only |

## System & Utility
| Item | Status | Evidence |
|---|---|---|
| Empty States | HAVE | `EmptyState` in `components/common.tsx` |
| Loading Skeletons & Spinners | HAVE | `loading.tsx` on every route |
| 404 Not Found | HAVE | `app/not-found.tsx` and area versions |
| 403 Forbidden | MISSING | Wrong role redirects home |
| 500 Server Error | HAVE | `app/error.tsx`, `app/global-error.tsx` |
| Maintenance Mode | MISSING | |
| CAPTCHA / Rate Limit Screen | PARTIAL | Inline messages; Turnstile deferred |
| Sitemap (HTML & XML) & robots | PARTIAL | `app/sitemap.ts`, `app/robots.ts`, no HTML sitemap |

## Recommendation

### Batch 1: checkout and delivery (the core of the request)
1. Delivery estimate system (`docs/delivery/estimates.md`), after the owner's five decisions.
2. Product page buy box and order drawer (Alibaba review, 2026-12-18): tier ladder, trust block, Start order, drawer with sticky subtotal.
3. Delivery area selector in the header (feeds the estimate).
4. Mini-cart slide-out drawer.
5. Order confirmation ("Thank you") page and payment failed / retry page.

### Batch 2: small, cheap, useful (UI only, no money or data model changes)
Recently viewed bar and recent searches (browser storage, `tulay.*` keys); back-to-top button; notification bell dropdown; footer payment badges; save for later (moves a cart line to saved items); clickable image gallery with zoom; Security settings link to the existing MFA page; a real 403 page; buyer FAQ page; standalone Shipping & Delivery Policy page (from terms section 5, legal review); accessibility statement; "My reviews" list; printable order summary (labelled "not an official receipt": BIR invoices come from suppliers); supplier low-stock threshold; maintenance mode switch (admin setting).

### Batch 3: worth it, needs a decision or a data model change
Vouchers, promo codes and flash sales (who pays the discount is a money rule); guest checkout; product reviews and product Q&A; CSV bulk order upload and CSV product upload; seller sales charts and admin GMV dashboard; category manager (categories are migration-only today); business sub-accounts and staff permissions; purchase order upload and approval; homepage banner manager; email notifications (needs Resend and a sending domain); Google sign-in (waits for the business permit); CAPTCHA (Turnstile, deferred to before public sign-ups).

### Skip, and why
| Item | Why not |
|---|---|
| Digital wallet / store credit, Net-30 credit checkout, BNPL | BUYSON would hold buyer money or lend it; breaks "BUYSON never holds buyer money" |
| COD | Off by owner decision (COD cash would reach BUYSON's courier account) |
| Saved payment methods, 3DS/OTP screen | PayMongo handles cards on its own pages; revisit after PayMongo is live |
| Loyalty points, referral, affiliate programs | Business programs; need an owner decision on cost first |
| Gift wrap and gift messages | Consumer feature; not a business-order need |
| Language and currency switcher | PHP only; English with Taglish support already |
| Store / branch locator, pickup point locator | BUYSON has no stores or pickup points |
| Brand registry and brand directory | Suppliers are the brands; the supplier directory covers it |
| CMS / page builder, blog, careers and press | Content work, not product; add when there is content |
| Live chat widget | Buyer-supplier messaging exists; support chat needs staff hours |
| Tax rules config, billing address | Suppliers issue their own BIR invoices from business details |
| API keys and webhooks manager | Keys stay in environment variables (safer); webhooks are fixed routes |
| Cookie consent banner | Only needed once non-essential cookies (analytics, ads) are added |
