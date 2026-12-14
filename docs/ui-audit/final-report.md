# BUYSON buyer/seller workspace redesign and UI audit: final report

Owner brief of 2026-12-12; plan approved 2026-12-13; stages A–F done 2026-12-13 to 2026-12-14. Audit baseline `2ad71ef`. Everything is committed locally on `main` and **not pushed**.

## What was asked

Separate **Buyer workspace** and **Seller workspace** frames (switching changes the whole workspace), a whole-product consistency audit with every defect fixed or explained, documentation in `docs/ui-audit/`, and proof by tests.

## What exists now

- **Two workspace frames and an admin frame.** Each shows its name at every width ("Buyer workspace", "Seller workspace · {store}", "BUYSON Admin") with its own navigation, phone tab bar, account menu, not-found and error pages. Switching goes through the account menu and asks before discarding unsaved form input. Public catalog pages use the buyer frame for signed-in non-admins and the public frame for guests. See `nav-map.md`.
- **Buyer workspace:** Browse, Quotes, Purchases, Messages, Account. Order and payment status are two separate pills from one shared map; split payments, balances, delivery differences and refunds read the same everywhere. "Needs Your Attention" lists every payment owed.
- **Seller workspace:** Overview and store search, Products, Sales Orders and Problems & Returns, Quotes (Invitations, Buyer Requests, Quotes Sent), Messages, Finance, Business. Store preview opens a labelled preview. Every booking and claim step that moves money or stock confirms first.
- **Public, sign-in and admin:** honest home page (no fake ads), one wording for quotes and prices, sign-in links that bring you back, admin confirmations that name the amount, admin menus that match each sub-role.
- **Shared:** one terminology register (`terminology.md`), shared label maps for statuses, payment methods, units, claim types and return classes, and full-sentence error messages.

## Numbers (denominators included)

| Item | Count |
| --- | --- |
| Surfaces inventoried (static review) | 177 of 177 |
| Control rows inventoried | 1,115 |
| First-party UI files reviewed | 222 `.tsx` + 95 `.ts` under app/, components/, lib/ + 3 email templates |
| Findings logged | 227 (219 in Stage A, 8 found later); P0 3 · P1 11 · P2 95 · P3 118 |
| Verified fixed (asserting test, browser walkthrough or dev-log evidence) | 35 |
| Fixed, confirmed by type check, lint, unit tests and code review | 43 |
| Fixed, awaiting verification (page loads in tests but the change is not asserted, or the seed lacks the state) | 125 |
| Retained with a reason / not reproducible / clarified / inspected | 3 / 1 / 1 / 1 |
| Partly fixed (rest waits for the owner) | 4 |
| Open, waiting for owner answers | 11 |
| Changed (code and tests, since `2ad71ef`) | 305 files, +6,395 / −2,716 lines; docs 13 files |

Feature dispositions (retain, repair, consolidate, gate, remove) and their reasons are in `feature-decisions.md`.

## How it was tested (final state)

- `npm run typecheck`, `npm run lint`: pass.
- `npm test`: 49 files, 428 tests pass.
- `npx playwright test` on a freshly reset local database: **60 passed, 0 failed, 34 deliberate skips**. That includes the workspace isolation tests (`workspace-shells`, `workspace-separation`, `seller-workspace`), the money path, deal checkout, chat offers, quote requests, and the new five-width and keyboard checks (`a11y-widths`).
- Admin sub-roles (finance, support, verifier): browser walkthrough with the seed admin's role switched in the local database and restored.
- Screenshot references: every change was looked at before it was accepted.

Details per stage, including failed runs and what fixed them: `verification.md`.

## What was not done or not proven

- **Human usability testing: not conducted.** No participants were available. The script is ready in `usability-script.md`.
- **Screen readers: not tested** with NVDA, JAWS, VoiceOver or TalkBack. Automated checks cover names, labels, landmarks, focus order and dialogs only.
- **125 fixes are in the code but not proven in a browser**, mainly because the seed data has no open claim, no booked courier order, no invited seller on a request, no unverified seller and no sub-role admin with records. Each one's status says what is missing. Seeding those states is the next step for full proof.
- **Browser zoom** was not driven; the 320 px width stands in for 400% zoom.
- **Slow network and offline** states were not tested.
- **No competitor research was done in this work.** The brief's own research notes (its R-sources) were taken as given.
- This does not claim that every role-mixing bug is impossible. It shows zero failures in the defined checks, with the limits above.

## Waiting for the owner (`feature-decisions.md`)

Q1 early payout release (now warned, not blocked) · Q2 removing the quote-request review step · Q3 chat quotes in Quotes lists · Q4 privacy and terms text, marketing claims · Q5 delivery-fee fallback by zone · Q6 the "50% downpayment" hint · Q7 restoring archived listings · Q8 admin read access to applicant details · Q9 support email and reply-time promises.

## Agents and models

- Master (planning, critical code, every review and gate): Claude Opus 5.5.
- Implementation helpers: `tulay-coder` on Opus, high effort (owner's instruction of 2026-12-04), Stages B–E.
- Independent read-only reviews: Fable, at the end of Stages B, C, D, E and F.
- Stage F evidence audit: a read-only general-purpose agent mapping each awaiting finding to tests and code.
- No unsupported configuration was used. CLAUDE.md names Haiku for workers; the owner's later instruction (Opus) was followed.
