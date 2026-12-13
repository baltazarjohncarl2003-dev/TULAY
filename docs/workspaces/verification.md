# BUYSON local workspace verification

13 December 2026 · started on `codex/buyson-new-pc`, integrated on `main` after `2ad71ef`

**Local verification with a seeded Supabase stack.** A normalized comparison of all `app/**/page.tsx` and `app/**/route.ts` paths against [the inventory](inventory.md) found 93 routes, 93 entries and no missing or extra paths. The inventory captures the initial 87 routes, 28 shared control groups, six state groups and the six route additions. It is a source map. Individual controls without a recorded browser or database check still need runtime verification.

[Navigation, design decisions and evidence sources](design.md) · [First-use study script](usability.md)

## Environment and ownership

The local checkout uses Next.js 16.4.5 App Router, React 19.3.0, TypeScript 5.9.3, Tailwind 4.3.5, Supabase JS 2.119.0, Vitest 5.1.0 and Playwright 1.65.1. The local runtime was Node 26.15 and installed Chrome on Windows. No project dependencies were added. The Supabase CLI was fetched as a temporary npm tool for migration creation and local checks. Release verification used CLI 2.113.0, matching CI.

The configured Astra lead (`gpt-6.3-astra`) handled architecture, integration, authorization, SQL and final checks. Actual Sol agents (`gpt-6.1-sol`) worked in waves of up to three. Inventory covered routes, controls and an independent UI pass. Evidence reviewed public sources. Scope reviewed authorization and messaging. Dashboards and Products implemented separate UI files. Journeys prepared seeded Playwright cases. DB Review independently compared the new migration and pgTAP tests against the existing schema. A separate release pass used three Sol agents for CI, browser test and permission reviews. These were engineering reviews. No human study or paid user panel took place.

The starting worktree contained existing changes to AGENTS.md, next.config.ts and package-lock.json, plus the orchestration directories and MULTI_AGENT_WORKFLOW.md. Those were retained. CLAUDE.md and AGENTS.md were byte-identical on intake and recheck. SHA-256 for each was `B19710749A3E4600D25A0F536ED64BFCEDF46F29F791CA799E184A09E73DB009`. Neither file needed a backup or replacement. The follow-up main push request covers the workspace change and the matching instruction mirror. The dependency lock and local agent setup remain separate. No remote database, real payment or shipping operations were used for verification.

## Changed files by purpose

[Full file list](changes.md)

| Area | Main files and changes |
| --- | --- |
| Navigation | `components/workspace-shell.tsx`, `market-nav.tsx`, `workspace-switch.tsx`, `discovery-shell.tsx`, `site-header.tsx`, `nav.ts`, `role-guard.tsx`, `lib/workspaces.ts`, route layouts and `app/globals.css`. Buyer navigation and seller rail, footer, switching and responsive tools. The existing CSS utility build regenerated `lib/cn-tables.ts`. |
| Identity | `lib/auth.ts`, `lib/next-path.ts`, `lib/seller-access.ts`, login pages and actions, `app/api/workspace-session/route.ts`, `components/session-boundary.tsx`, `lib/saved.ts`. Account, role, seller status, return URL and comparison scope checks. Legacy logo synchronization moved out of seller workspace entry. |
| Discovery and help | Public and AI route groups, `components/header-search.tsx`, `add-to-cart.tsx`, saved products and comparison controls, `app/(supplier)/supplier/help`, `search` and `app/(preview)`. Guest-only marketing entries, seller-scoped search, policy links and read-only previews. Some public catalog reads defer to request time when build configuration is absent. Runtime still requires Supabase. |
| Operations | Buyer and seller dashboards, quotes, invitations, orders, catalog editor, images, options, profile, cart, account and claims pages. `lib/order-display.ts`, `lib/data`, `lib/actions` and `lib/payments/index.ts` cover status presentation, query scope and action checks. Existing ledger and shipment processing remain authoritative. |
| Messaging | `components/chat-panel.tsx`, `workspace-messages.tsx`, `messages-menu.tsx`, `notifications-list.tsx`, request detail, chat and notification data and actions. Participant checks, links, retries, keyset reads and realtime teardown. |
| Tests | `lib/workspaces.test.ts`, `lib/seller-access.test.ts`, `lib/actions/workspace-chat.test.ts`, cart, mode, notifications and buyer stats tests. `e2e/workspace-journeys.spec.ts`, expanded `e2e/workspace-separation.spec.ts`, `scripts/workspace-fixtures.mjs`, pgTAP file and screenshots. |

## Database effect and operational limits

[Local SQL migration](../../supabase/migrations/20261213114557_workspace_message_scope.sql) replaces the existing direct conversation helper and RFQ message function, keeping signatures and grants. It checks the participating store's status for new seller replies, locks that store during the operation and gives newly generated RFQ notifications a thread link. The [transactional test](../../supabase/tests/database/workspace_message_scope.test.sql) has eight assertions for verified, suspended and rejected seller sends and message counts. The migration was applied to a newly created local Docker stack, then reapplied from scratch. All eight assertions passed. No remote database was touched. An installation without the migration still has the earlier direct-RPC behavior.

The original review had no database service. The release review found a new local Docker engine with no previous Supabase containers or volumes. It started a disposable TULAY project, initially confirmed 51 migrations and 13 fixture stores and verified the loopback API on 54421 and database on 54422. The initial reset reached the storage restart timeout. Storage recovered and the database checks passed. After stopping unused development services to reduce memory pressure, a second reset and all database tests passed. After upstream commit `2ad71ef` arrived, the workspace migration was given a later CLI timestamp. The two copies had matching SHA-256 hashes. The new filename keeps it after the live listing migration. The combined 52-migration reset completed and all 1,028 database tests passed, up from 1,020 on the previous revision. Only the local CLI's credentials and existing fake-adapter test fixtures were passed to child processes. No environment file was created.

## Checks

| Check | Result | Limits and recovery |
| --- | --- | --- |
| `npm run typecheck`, `npm run lint` | Passed | Next type generation, TypeScript and ESLint. |
| `npm test` | Passed, 375 tests in 45 files | Includes fake-provider signature checks, scoped message sends, seller ownership, notifications, split balances, return destinations and stock. Three original cart cases first failed because the test double lacked the new request identity. Their fixtures were extended and the original assertions retained. Vite warns about a future native config loader. |
| `npm run build` | Passed | The initial sandbox blocked the existing Google font. The permitted build retrieved Geist. Catalog calls that depended on absent runtime configuration were moved past request or access checks. The final build used the local Supabase endpoint and generated all 100 pages. |
| `node scripts/workspace-fixtures.mjs` | Passed at 320, 390, 768, 1024 and 1440 CSS px | Uses compiled CSS and Geist, real shell and dashboard components, order lists and details, product controls, cart and preview UI. Vite replaces Next navigation, server reads, session, provider and mutation boundaries in this script only. All browser requests are locally fulfilled or blocked. |
| `npm run test:e2e` in serial groups | 57 distinct cases passed out of 82 discovered across 12 files, including all 22 workspace journeys. 25 pre-existing phone duplicates skipped. | See the execution notes below. These results combine separate groups and focused reruns. |
| `npm run test:e2e:update -- changed screenshots.spec.ts workspace-journeys.spec.ts` | 32 passed in the update pass | The first run found nine changed screenshots and two failures when a user restored an account field before switching. The redesign replaces the old dashboard, mixed cart and advertising placeholders. Reviewed expected, actual and diff images, including the follow-up guest wording. Nine references changed. A separate run with `--update-snapshots=none` passed all ten comparisons. No thresholds were relaxed. |
| `supabase db reset --local` and `supabase test db --local` | Passed, 1,028 tests across 39 files on the combined revision | Includes 8 workspace message checks. Tests ran on freshly migrated local fixtures. No remote fallback. |
| `git diff --check`, route reconciliation, instruction comparison | Passed | Git reported Windows line-ending normalization notices. All UI and verification material is separate from the instruction files. |

## Seeded browser execution

The two workspace projects passed all 22 journeys. Chrome tested switching, browser history, two tabs, protected routes, previews, form restoration and navigation at five widths. The separate read-only baseline comparison passed all 10 cases. In the remaining 50 cases the first pass produced 22 passes, three failures and 25 pre-existing phone skips. No new skips were introduced. The existing desktop-only suites cover the remaining workflows.

- One product image confirmation timed out after Storage accepted the upload. Two requests for a private buyer attachment were still incomplete at the image check. After a fresh reset, the listing image and all five request attachment tests passed with unchanged timeouts, including signed image delivery, removal and EXIF stripping.
- A buyer message was stored but the original separation test navigated away without proving that it was displayed as sent. The stronger test waits for an empty composer and a matching entry in the message log, reopens the sent message from the buyer inbox and checks that no such thread appears on the seller side. The rerun passed, including the expanded route traversal. All seven tests in this rerun passed.
- Next.js development indicators intercepted mobile navigation. The floating badge is hidden, and workspace pages use segment loading boundaries under the shared shell. No forced clicks or relaxed comparison thresholds were used. The development server also logged aborted requests during rapid navigation and instant-navigation diagnostics on existing admin routes. After the final loading boundaries were added, the focused browser pass covered the route traversal, listing image and buyer attachment workflows. Other passing scenarios have evidence from the earlier groups. Those notices remain a development limitation. No production browser or remote CI run is represented here. Local tests used the installed dependencies and Node 26.15. CI uses Node 24 and a clean install. The local dependency lockfile changes were excluded.

### Integration with updated main

During release verification GitHub advanced from `12eea85` to `2ad71ef`. Four files overlapped. The integrated version retains live listing edits, photo controls, stock and option checks, cache invalidation, the upstream audit migration and its tests. The workspace adds verified-store guards, usable file controls and unsaved-change handling. The incoming migration and tests were preserved without editing.

A focused pass on the integrated version covered live image replacement, preview tabs, independent tabs, and 320 and 1440 px across both projects. Eight passed immediately. One mobile wait for the seller account URL failed with the request still pending, then passed twice at 320 px with no test changes. The upstream image test already excludes the duplicate phone run. The 57-case total counts each covered case once across the release passes. It does not represent a single uninterrupted run on the combined revision.

## Acceptance matrix

The isolated Chrome checks found zero wrong-workspace links or cart entries matching the tested selectors. The table distinguishes source inspection, isolated unit tests, isolated Chrome interactions and seeded local checks. No row implies that all routes, account states or operations were executed.

| # | Acceptance area | Evidence and open verification |
| --- | --- | --- |
| 1 | Buyer tools | Chrome checks the buyer routes it opens for seller links outside the designated switch. Search suggestions route to the supplier directory. Full public route walkthrough pending. |
| 2 | Seller tools | Chrome checks for buyer links, cart and checkout leakage in the tested seller surfaces. Verified-only operational guards inspected. |
| 3 | Identity | Chrome checks workspace text, visible store, switch bounds and horizontal overflow at 320, 390, 768, 1024 and 1440 CSS px, including a long business name. |
| 4 | Switching | Both directions, Stay and Discard, edit after an in-flight submission snapshot, cart quantity, product titles, variant changes and filter-only switches. The slow-save form is a synthetic input with the real snapshot helper. Real account inputs use their native defaults, including pre-hydration edits. Stay, Discard and restoring the original value pass in both projects. |
| 5 | Independent tabs | Two pages retain different route shells in both isolated Chrome and seeded Playwright. Cross-tab logout and account replacement require further coverage. |
| 6 | Direct routes and history | Seeded direct routes, reload and Back, fixture Forward and safe destination unit tests. Seeded login, safe return, password recovery, the admin authenticator and signed-out redirects passed. Timed expiry remains unexecuted. |
| 7 | Navigation | Clicks on both logos, scoped search, Purchases and Sales Orders, More by keyboard, Escape and account menu. Footer, policy, admin links and breadcrumbs inspected. No global command palette found. |
| 8 | Inbox and updates | Mock-backed action tests cover both parties, other stores, missing accounts, admin exclusion, nonverified states and displayed-only read IDs. Failed inbox and Retry checked in Chrome. A live private quotation and delivery to the other party's open chat passed locally. Exact persisted badge counts still need wider coverage. |
| 9 | Stale results | Search results tagged by current query, subscriptions scoped to open thread and cleaned up, comparison IDs keyed by account. Session key and prefetch units pass. A browser test exercised editing before hydration completed. Full realtime race coverage, cookie changes and timed expiry remain open. |
| 10 | Access | Seeded buyer-only onboarding and redirects from six protected destinations passed. Pending seller chrome used fixtures. Mock actions deny missing, unrelated, inactive and nonverified identities. No seller staff grants in this schema. Admin sub-roles remain separate. Real endpoint, attachment and export denial tests pending. |
| 11 | Listings | Unit tests check owner ID, listing ID, status and media prefix before archive. Chrome edits a product and cancels Delete listing. The initial seeded image test exercised the old approval rules. The incoming main commit replaced that workflow with audited, live edits. Its replacement browser test passed on the combined code, including the final Approved status after a photo upload and removal. The database suite covered the existing listing operations. |
| 12 | Previews | Chrome opens the saved product in a new tab, checks the read-only label, absence of commerce controls and survival of the editor draft. Seeded Chrome also opened both product and store previews from the real seller pages and checked for the absence of buying and editing controls. |
| 13 | Order lifecycle | Chrome follows View purchase and View order from the actual lists. In-production split payment shows ₱1,500.00 received and ₱3,500.01 remaining on ₱5,000.01. Unit tests cover pending, full, COD and cancelled states. The local fake provider confirmed a separate ₱6,500 split purchase in two ₱3,250 payments, plus delivery pricing, cancellation and a refund on a cart order. No real transactions or end-to-end production proof approval were attempted. |
| 14 | Empty and failure states | Genuine empty buyer, pending seller, no matching products or purchases, unavailable payment and failed inbox. Loading, error and not-found components inspected. Full slow network and expiry simulations pending. |
| 15 | Keyboard and reflow | Keyboard search choice, activation of More, Escape, focus restoration and 720 × 480 CSS px viewport equivalent to halving 1440 × 960. This does not establish actual browser zoom, assistive technology output, touch ergonomics or WCAG conformance. |
| 16 | Control completeness | Source inventory covers 93 patterns. Only the recorded controls were exercised. The inventory includes pages outside the tested paths. |

Identity coverage includes fixture buyer-only, dual-role, verified and pending cases. Unit doubles cover distinct stores, restricted, suspended, rejected, inactive and missing identities. Signed-out redirects, authenticated uploads, private attachment delivery and buyer conversation separation were exercised against local fixtures. Staff grants do not exist in the current schema. External deep links and exhaustive storage isolation still need separate evidence. No claim of zero findings across the complete acceptance matrix is made.

## Screenshots and reproduction

These are synthetic local examples. Amounts, account names, order references, payout figures and activity are fixture values. They are excluded from application code. These ten illustration files are separate from the Playwright references in `e2e/screenshots.spec.ts-snapshots`.

| State | Desktop | Mobile |
| --- | --- | --- |
| Buyer | [Attention queue](screenshots/buyer-1440.png) · [Empty account](screenshots/buyer-empty.png) | [390 px](screenshots/buyer-390.png) |
| Seller | [Operations](screenshots/seller-1440.png) · [Pending application](screenshots/seller-pending.png) · [Product and stock](screenshots/seller-products.png) | [320 px](screenshots/seller-320.png) · [390 px](screenshots/seller-390.png) |
| Split payment | [Buyer purchase](screenshots/purchase-balance.png) · [Seller order](screenshots/sale-balance.png) | Both detail layouts checked at all five widths |

Run the local build, then the fixture script using the repository's installed dependencies and Chrome. Use a verified disposable Supabase stack for the database and seeded checks. Reset it before starting the server. Run screenshots and workspace journeys before the suites that modify fixtures. Use only the local fake providers and inspect screenshot changes before any baseline update.

Human testing was **NOT CONDUCTED**. See [the script and blank score sheet](usability.md).
