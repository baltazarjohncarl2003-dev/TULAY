# Verification

Each entry: revision or working state, environment, what was run, and the actual result.

## Stage B — workspace frames (2026-12-13, uncommitted work on top of 97f28ac)

Environment: Windows 11, local Supabase (fresh `supabase db reset`), Next 16.4.5 dev server, Playwright with installed Chrome, phone project 360×800 (touch) and desktop 1280×800.

| Check | Command | Result |
| --- | --- | --- |
| Types | `npm run typecheck` | pass |
| Lint | `npm run lint` | pass (after replacing a raw `<a>` with `Link` in components/rfq-detail-client.tsx, flagged once the catch-all routes made `/buyer/addresses` a known page) |
| Unit tests | `npm test` | 42 files, 403 tests pass (includes new `activeNav`, `publicNav` and Title Case label tests) |
| Workspace frames | `npx playwright test e2e/workspace-shells.spec.ts` | 17 pass (phone + desktop): label on every page; Start Selling for a non-seller; seller label names the store; More tab; switch through the account menu; catalog in buyer frame when signed in and public frame for guests; dirty-form prompt (Stay keeps the edit, Discard switches); untouched forms switch at once; two tabs independent; `/login?next=` honoured and external `next` refused; `/register?role=supplier` → `/supplier`; missing record and mistyped address keep the frame; 320 px header has no overlap, no label overflow, no sideways scroll (home page excluded, see F-PUB-042) |
| Separation | `npx playwright test e2e/workspace-separation.spec.ts` | pass (after making the test wait for a sent message to finish saving before leaving the page; the message itself was saved correctly) |
| Screenshots | `npx playwright test e2e/screenshots.spec.ts --update-snapshots` | 7 baselines replaced after reviewing each diff: cart (phone, desktop), home, marketplace and product (phone), supplier dashboard (phone, desktop). Changes are the new frame, labels, menus and footer wording only |
| Full suite | `npx playwright test` | **incomplete**: stopped by Claude Code at test 52 of 78 because the machine ran low on memory. Up to that point the only failures were the 5 phone screenshot baselines above. Tests 53–78 did not run in this stage. |
| Full suite (re-run, at 3b23154) | `supabase db reset`, then `npx playwright test` | **52 passed, 0 failed, 26 skipped**. All skips are deliberate: 10 specs run once on desktop only (`test.skip(isMobile)`), and the 320 px check runs on phone only. |
| Independent review | read-only reviewer agent (Fable) on the diff | no blocking bug; fixes applied: guest ribbon flash, add-to-cart and select false positives in the dirty check, modifier-click on the switch, focus return after Stay, sr-only store separator, 44 px phone targets, admin nav name, catch-all not-found routes, dead code |

Not verified in a browser: buyer/seller `error.tsx` (needs a failing page), admin not-found and admin logo, keyboard-only and screen-reader passes (Stage F).

Incident: while trying to prove F-SHR-043 against a baseline checkout, removing a temporary git worktree deleted the main `node_modules` through a directory junction. Restored with `npm ci` from the unchanged `package-lock.json` (Next 16.4.5 confirmed); all checks above were re-run afterwards. `npm audit` reports two advisories already in the lockfile (cross-spawn, critical; minimatch, low); no dependency was changed.

## Stage C — buyer workspace (2026-12-13, uncommitted work on top of 3b23154)

Same environment as Stage B.

| Check | Command | Result |
| --- | --- | --- |
| Types / lint | `npm run typecheck`, `npm run lint` | pass |
| Unit tests | `npm test` | 420 pass. New: lib/order-display.test.ts (status + payment summary for split, COD, refunds pending/settled/failed, cancelled-but-charged), lib/actions/cancel-order.test.ts (unsettled refund → ok + notice, no staff wording), lib/buyer-stats.test.ts (balances, delivery differences, rejected claims), lib/claim-display.test.ts |
| Browser suite | `supabase db reset`, `npx playwright test` (final run on the committed state) | **52 passed, 0 failed, 26 skipped** (the same deliberate desktop-only and phone-only skips as Stage B). Updated assertions for the new wording: deal-checkout (now also asserts "Balance due · ₱3,250.00" and no "cash on delivery"), direct-rfq, rfq-attachments |
| Screenshots | reviewed diff, `--update-snapshots` | cart (phone) replaced: title "Cart" with eyebrow "Purchases", Title Case button. The seller-dashboard phone image changed only because an extra run left extra notifications in its "Recent updates" list; restored to the committed image |
| Independent review | read-only reviewer agent (Fable) on the money display changes | no money-path defect; fixed: pending refunds no longer read "Refunded", a cancelled order that was charged and not refunded reads "Paid, not refunded", the Pay link and the unpaid pill show no per-order amount (one checkout can pay several suppliers' orders), the cart's over-stock check warns instead of blocking (the shown stock counts the buyer's own held checkout), COD wording, net refund floored at zero as in `settle_claim` |

Not verified in a browser: the confirm-delivery dialog, the claim page notices, the Home layout at 320 px, and keyboard/screen-reader passes (Stage F).

## Stage D — seller workspace (2026-12-13, uncommitted work on top of c85b7e0)

| Check | Command | Result |
| --- | --- | --- |
| Types / lint | `npm run typecheck`, `npm run lint` | pass |
| Unit tests | `npm test` | 425 pass. New: lib/seller-status.test.ts (one status-aware "can't sell yet" wording), lib/data/seller-search.test.ts (`%`/`_` are literal) |
| Full browser suite, first run | `supabase db reset`, `npx playwright test` | 51 passed, 3 failed, 28 skipped: the two seller dashboard screenshots (the Overview was redesigned) and the new seller search test, whose "mailer" query correctly found PrintHaus's own "Printed coffee mailer boxes" request; the test now searches "magnetic" (another store's product only) |
| Full browser suite, second run (after review fixes) | same | **stopped by Claude Code at test 82 of 82 because the machine ran low on memory**. Up to then the only failures were the two seller dashboard screenshots. Their new images (from this fresh-database run) were reviewed and kept as the references. The full suite has not yet completed on the committed state. |
| Targeted re-run | `npx playwright test e2e/seller-workspace.spec.ts e2e/workspace-shells.spec.ts` | 19 passed, 3 deliberate skips |
| Independent review | read-only reviewer agent (Fable) | no blocker (no double booking, no cross-store search leak, no "ok" for an uncommitted claim step). Fixed: "Check Delivery Price Again" can book, so it now confirms; "Mark Delivered" text says the buyer confirms and the payout countdown starts then; the accept dialog mentions the restocking fee on change-of-mind returns; `sellerGate("pending")` no longer tells a seller who submitted everything to upload; bulk booking leaves out orders already being booked or waiting for a top-up; booking dialogs say a small rise comes out of the payout; restricted wording; no "Start Selling to Quote" inside the seller workspace; messages notice for a not-yet-started chat; Store Profile "Preview Store" link |

Not verified in a browser: booking and claim confirmation dialogs (the seed has no order ready to book or open claim), keyboard/screen-reader passes (Stage F).
| Full browser suite, final (on 0ea57a7 + chat retry fix) | `supabase db reset`, `npx playwright test` in the foreground | **54 passed, 0 failed, 28 deliberate skips**. Two earlier full runs failed only in direct-rfq (the chat thread stayed on "Loading messages…" in a fresh full run, passed alone); the chat panel now retries an unloaded thread quickly (F-SHR-045). Running the suite in the foreground avoids the low-memory stop that hit background runs. |

## Stage E — public, auth, admin, shared (2026-12-13, uncommitted work on top of 3d5b9b3)

| Check | Command | Result |
| --- | --- | --- |
| Types / lint | `npm run typecheck`, `npm run lint` | pass |
| Unit tests | `npm test` | 49 files, 428+ pass (new: lib/payment-display.test.ts, components/sign-in-links.test.ts) |
| Full browser suite, run 1 | `supabase db reset`, `npx playwright test` (foreground) | 49 passed, 5 failed, 28 skipped: 4 expected screenshot changes (home, product) and rfq-attachments "design.pdf" not visible in time (passed 5/5 alone and in run 2) |
| Full browser suite, run 2 (after review fixes) | same | 50 passed, 4 failed (the same 4 expected screenshots), 28 skipped |
| Full browser suite, final (with `--update-snapshots`) | same, fresh database | **54 passed, 0 failed, 28 deliberate skips**. Updated references reviewed: home (desktop, phone) and product (desktop, phone) — ads removed, Search Ideas / Suppliers / New Listings, Ask for a Quote, Verified supplier, MOQ wording, singular units after prices |
| Independent review | read-only reviewer agent (Fable) on sign-in/MFA return paths, admin money/courier dialogs, admin sub-role gating, settings save, public factual copy | no security hole; every redirect passes `safeNextPath`; sign-up role cannot become admin. Fixed: unmatched-refund dialog no longer names the expected amount (the gateway-received amount is refunded); `/login?forgot=1&new=1` no longer shows sign-up to a signed-in user; record-booking dialog states supplier absorbs a higher price; settings data loads per sub-role; typo |

Owner questions still open and left unchanged: Q1 (early payout release, now warned), Q2, Q4 (legal text: privacy policy content, terms draft, marketing claims), Q5–Q9. Not verified in a browser: admin dialogs and sub-role views (seed has one super admin), MFA deep-link flow, guest header next links.
