# Workspace redesign file list

[Summary, verification and limits](verification.md)

The redesign started on `codex/buyson-new-pc`. The release set includes the owner-required byte copy of CLAUDE.md and the matching Next.js configuration. It excludes pre-existing dependency lockfile changes and local orchestration files. The `lib/cn-tables.ts` update was generated during the build.

## Instruction mirror and Next.js configuration (2)

| Change | Path |
| --- | --- |
| Updated | `AGENTS.md` |
| Updated | `next.config.ts` |

## Routes and styles (107)

| Change | Path |
| --- | --- |
| Updated | `app/(admin)/admin/rfqs/[id]/page.tsx` |
| Updated | `app/(admin)/admin/rfqs/page.tsx` |
| Updated | `app/(ai)/layout.tsx` |
| Updated | `app/(ai)/search/search-client.tsx` |
| Updated | `app/(auth)/layout.tsx` |
| Updated | `app/(auth)/login/actions.ts` |
| Updated | `app/(auth)/login/login-client.tsx` |
| Updated | `app/(auth)/login/page.tsx` |
| Added | `app/(buyer)/buyer/account/loading.tsx` |
| Added | `app/(buyer)/buyer/addresses/loading.tsx` |
| Updated | `app/(buyer)/buyer/cart/cart-client.tsx` |
| Added | `app/(buyer)/buyer/cart/loading.tsx` |
| Updated | `app/(buyer)/buyer/cart/page.tsx` |
| Added | `app/(buyer)/buyer/claims/[id]/loading.tsx` |
| Added | `app/(buyer)/buyer/claims/loading.tsx` |
| Added | `app/(buyer)/buyer/error.tsx` |
| Added | `app/(buyer)/buyer/messages/loading.tsx` |
| Added | `app/(buyer)/buyer/not-found.tsx` |
| Added | `app/(buyer)/buyer/notifications/loading.tsx` |
| Added | `app/(buyer)/buyer/orders/[id]/loading.tsx` |
| Updated | `app/(buyer)/buyer/orders/[id]/page.tsx` |
| Added | `app/(buyer)/buyer/orders/loading.tsx` |
| Updated | `app/(buyer)/buyer/orders/page.tsx` |
| Updated | `app/(buyer)/buyer/page.tsx` |
| Added | `app/(buyer)/buyer/profile/loading.tsx` |
| Added | `app/(buyer)/buyer/rfqs/[id]/loading.tsx` |
| Added | `app/(buyer)/buyer/rfqs/loading.tsx` |
| Added | `app/(buyer)/buyer/rfqs/new/loading.tsx` |
| Updated | `app/(buyer)/buyer/rfqs/new/rfq-form.tsx` |
| Updated | `app/(buyer)/buyer/rfqs/page.tsx` |
| Added | `app/(buyer)/buyer/saved/loading.tsx` |
| Updated | `app/(buyer)/buyer/saved/page.tsx` |
| Added | `app/(preview)/supplier/preview/layout.tsx` |
| Added | `app/(preview)/supplier/preview/product/[id]/loading.tsx` |
| Added | `app/(preview)/supplier/preview/product/[id]/page.tsx` |
| Added | `app/(preview)/supplier/preview/store/loading.tsx` |
| Added | `app/(preview)/supplier/preview/store/page.tsx` |
| Updated | `app/(public)/about/page.tsx` |
| Updated | `app/(public)/buyers/page.tsx` |
| Updated | `app/(public)/categories/page.tsx` |
| Updated | `app/(public)/contact/contact-form.tsx` |
| Updated | `app/(public)/contact/page.tsx` |
| Updated | `app/(public)/help/page.tsx` |
| Updated | `app/(public)/how-it-works/page.tsx` |
| Updated | `app/(public)/layout.tsx` |
| Updated | `app/(public)/page.tsx` |
| Updated | `app/(public)/privacy/page.tsx` |
| Updated | `app/(public)/products/[id]/page.tsx` |
| Updated | `app/(public)/products/[id]/product-actions.tsx` |
| Updated | `app/(public)/requests/page.tsx` |
| Updated | `app/(public)/returns/page.tsx` |
| Updated | `app/(public)/sell/page.tsx` |
| Updated | `app/(public)/suppliers/page.tsx` |
| Updated | `app/(public)/suppliers/suppliers-client.tsx` |
| Updated | `app/(public)/terms/page.tsx` |
| Added | `app/(supplier)/supplier/account/loading.tsx` |
| Updated | `app/(supplier)/supplier/account/page.tsx` |
| Added | `app/(supplier)/supplier/auto-matching/loading.tsx` |
| Updated | `app/(supplier)/supplier/auto-matching/page.tsx` |
| Added | `app/(supplier)/supplier/claims/[id]/loading.tsx` |
| Updated | `app/(supplier)/supplier/claims/[id]/page.tsx` |
| Added | `app/(supplier)/supplier/claims/loading.tsx` |
| Updated | `app/(supplier)/supplier/claims/page.tsx` |
| Added | `app/(supplier)/supplier/error.tsx` |
| Added | `app/(supplier)/supplier/help/[topic]/loading.tsx` |
| Added | `app/(supplier)/supplier/help/[topic]/page.tsx` |
| Added | `app/(supplier)/supplier/help/loading.tsx` |
| Added | `app/(supplier)/supplier/help/page.tsx` |
| Added | `app/(supplier)/supplier/invites/loading.tsx` |
| Updated | `app/(supplier)/supplier/invites/page.tsx` |
| Updated | `app/(supplier)/supplier/layout.tsx` |
| Added | `app/(supplier)/supplier/messages/loading.tsx` |
| Added | `app/(supplier)/supplier/not-found.tsx` |
| Added | `app/(supplier)/supplier/notifications/loading.tsx` |
| Added | `app/(supplier)/supplier/orders/[id]/loading.tsx` |
| Updated | `app/(supplier)/supplier/orders/[id]/page.tsx` |
| Added | `app/(supplier)/supplier/orders/loading.tsx` |
| Updated | `app/(supplier)/supplier/orders/page.tsx` |
| Updated | `app/(supplier)/supplier/page.tsx` |
| Added | `app/(supplier)/supplier/payouts/loading.tsx` |
| Updated | `app/(supplier)/supplier/payouts/page.tsx` |
| Added | `app/(supplier)/supplier/products/loading.tsx` |
| Updated | `app/(supplier)/supplier/products/page.tsx` |
| Updated | `app/(supplier)/supplier/products/product-form.tsx` |
| Updated | `app/(supplier)/supplier/products/product-images.tsx` |
| Updated | `app/(supplier)/supplier/products/product-options.tsx` |
| Added | `app/(supplier)/supplier/profile/loading.tsx` |
| Updated | `app/(supplier)/supplier/profile/page.tsx` |
| Updated | `app/(supplier)/supplier/profile/profile-form.tsx` |
| Updated | `app/(supplier)/supplier/profile/shipping-rates-form.tsx` |
| Added | `app/(supplier)/supplier/quotes/loading.tsx` |
| Updated | `app/(supplier)/supplier/quotes/page.tsx` |
| Added | `app/(supplier)/supplier/requests/loading.tsx` |
| Updated | `app/(supplier)/supplier/requests/page.tsx` |
| Added | `app/(supplier)/supplier/reviews/loading.tsx` |
| Updated | `app/(supplier)/supplier/reviews/page.tsx` |
| Added | `app/(supplier)/supplier/rfqs/[id]/loading.tsx` |
| Updated | `app/(supplier)/supplier/rfqs/[id]/page.tsx` |
| Added | `app/(supplier)/supplier/rfqs/[id]/quote/loading.tsx` |
| Updated | `app/(supplier)/supplier/rfqs/[id]/quote/page.tsx` |
| Updated | `app/(supplier)/supplier/rfqs/[id]/quote/quote-form.tsx` |
| Added | `app/(supplier)/supplier/search/loading.tsx` |
| Added | `app/(supplier)/supplier/search/page.tsx` |
| Added | `app/api/workspace-session/route.ts` |
| Updated | `app/globals.css` |
| Updated | `app/not-found.tsx` |
| Updated | `app/sitemap.ts` |

## Components (27)

| Change | Path |
| --- | --- |
| Updated | `components/account-form.tsx` |
| Updated | `components/add-to-cart.tsx` |
| Updated | `components/buyer-dashboard.tsx` |
| Updated | `components/chat-panel.tsx` |
| Updated | `components/compare-tray.tsx` |
| Updated | `components/dashboard-overview.tsx` |
| Added | `components/discovery-shell.tsx` |
| Updated | `components/form.tsx` |
| Updated | `components/header-search.tsx` |
| Added | `components/help-link.tsx` |
| Updated | `components/legal-page.tsx` |
| Added | `components/market-nav.tsx` |
| Updated | `components/messages-menu.tsx` |
| Updated | `components/nav.ts` |
| Updated | `components/notifications-list.tsx` |
| Updated | `components/respond-button.tsx` |
| Updated | `components/rfq-detail-client.tsx` |
| Updated | `components/rfq-detail.tsx` |
| Updated | `components/role-guard.tsx` |
| Updated | `components/save-button.tsx` |
| Updated | `components/saved-items-provider.tsx` |
| Added | `components/session-boundary.tsx` |
| Updated | `components/site-header.tsx` |
| Updated | `components/supplier-dashboard.tsx` |
| Updated | `components/workspace-messages.tsx` |
| Updated | `components/workspace-shell.tsx` |
| Added | `components/workspace-switch.tsx` |

## Shared code, server operations and unit tests (30)

| Change | Path |
| --- | --- |
| Updated | `lib/actions/cart.test.ts` |
| Updated | `lib/actions/catalog.ts` |
| Updated | `lib/actions/chats.ts` |
| Updated | `lib/actions/deals.ts` |
| Updated | `lib/actions/delivery.ts` |
| Updated | `lib/actions/orders.ts` |
| Added | `lib/actions/workspace-chat.test.ts` |
| Updated | `lib/auth.ts` |
| Updated | `lib/buyer-stats.test.ts` |
| Updated | `lib/buyer-stats.ts` |
| Updated | `lib/cn-tables.ts` |
| Updated | `lib/data/catalog.ts` |
| Updated | `lib/data/chats.ts` |
| Updated | `lib/data/deals.ts` |
| Updated | `lib/data/notifications.ts` |
| Updated | `lib/data/orders.ts` |
| Updated | `lib/data/supplier.ts` |
| Added | `lib/form-snapshot.ts` |
| Updated | `lib/mode.test.ts` |
| Updated | `lib/next-path.ts` |
| Updated | `lib/notifications.test.ts` |
| Updated | `lib/notifications.ts` |
| Added | `lib/order-display.ts` |
| Updated | `lib/payments/index.ts` |
| Updated | `lib/saved.ts` |
| Added | `lib/seller-access.test.ts` |
| Added | `lib/seller-access.ts` |
| Updated | `lib/supplier-stats.ts` |
| Added | `lib/workspaces.test.ts` |
| Added | `lib/workspaces.ts` |

## Database files (2)

| Change | Path |
| --- | --- |
| Added | `supabase/migrations/20261213114557_workspace_message_scope.sql` |
| Added | `supabase/tests/database/workspace_message_scope.test.sql` |

## Browser checks and approved screenshots (13)

| Change | Path |
| --- | --- |
| Updated | `e2e/deal-checkout.spec.ts` |
| Updated | `e2e/screenshots.spec.ts-snapshots/cart-desktop-win32.png` |
| Updated | `e2e/screenshots.spec.ts-snapshots/cart-phone-win32.png` |
| Updated | `e2e/screenshots.spec.ts-snapshots/home-desktop-win32.png` |
| Updated | `e2e/screenshots.spec.ts-snapshots/home-phone-win32.png` |
| Updated | `e2e/screenshots.spec.ts-snapshots/marketplace-phone-win32.png` |
| Updated | `e2e/screenshots.spec.ts-snapshots/product-desktop-win32.png` |
| Updated | `e2e/screenshots.spec.ts-snapshots/product-phone-win32.png` |
| Updated | `e2e/screenshots.spec.ts-snapshots/supplier-dashboard-desktop-win32.png` |
| Updated | `e2e/screenshots.spec.ts-snapshots/supplier-dashboard-phone-win32.png` |
| Added | `e2e/workspace-journeys.spec.ts` |
| Updated | `e2e/workspace-separation.spec.ts` |
| Added | `scripts/workspace-fixtures.mjs` |

## Documentation and fixture screenshots (15)

| Change | Path |
| --- | --- |
| Added | `docs/workspaces/changes.md` |
| Added | `docs/workspaces/design.md` |
| Added | `docs/workspaces/inventory.md` |
| Added | `docs/workspaces/screenshots/buyer-1440.png` |
| Added | `docs/workspaces/screenshots/buyer-390.png` |
| Added | `docs/workspaces/screenshots/buyer-empty.png` |
| Added | `docs/workspaces/screenshots/purchase-balance.png` |
| Added | `docs/workspaces/screenshots/sale-balance.png` |
| Added | `docs/workspaces/screenshots/seller-1440.png` |
| Added | `docs/workspaces/screenshots/seller-320.png` |
| Added | `docs/workspaces/screenshots/seller-390.png` |
| Added | `docs/workspaces/screenshots/seller-pending.png` |
| Added | `docs/workspaces/screenshots/seller-products.png` |
| Added | `docs/workspaces/usability.md` |
| Added | `docs/workspaces/verification.md` |
