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
| Independent review | read-only reviewer agent (Fable) on the diff | no blocking bug; fixes applied: guest ribbon flash, add-to-cart and select false positives in the dirty check, modifier-click on the switch, focus return after Stay, sr-only store separator, 44 px phone targets, admin nav name, catch-all not-found routes, dead code |

Not verified in a browser: buyer/seller `error.tsx` (needs a failing page), admin not-found and admin logo, keyboard-only and screen-reader passes (Stage F).

Incident: while trying to prove F-SHR-043 against a baseline checkout, removing a temporary git worktree deleted the main `node_modules` through a directory junction. Restored with `npm ci` from the unchanged `package-lock.json` (Next 16.4.5 confirmed); all checks above were re-run afterwards. `npm audit` reports two advisories already in the lockfile (cross-spawn, critical; minimatch, low); no dependency was changed.
