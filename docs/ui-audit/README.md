# BUYSON UI audit

The buyer/seller workspace redesign and whole-product consistency audit (owner brief of 2026-12-12, approved plan of 2026-12-13). Audit baseline: commit `2ad71ef`.

## Stages

| Stage | Contents | Status |
| --- | --- | --- |
| A | Inventory of every surface and control, findings log, terminology register, navigation maps | done (static review) |
| B | Workspace shells: label, switch, mobile bars, logo/footer continuity, isolation tests | done (full e2e suite incomplete, see verification.md) |
| C | Buyer workspace: browse, quotes, purchases, messages, account | done |
| D | Seller workspace: overview, products, sales orders, quotes, finance, business, seller search, previews | done |
| E | Atomic audit of every remaining surface (public, auth, admin, shared) | done (47 findings open or partly fixed, listed in findings.md) |
| F | Verification and final report | done (see verification.md and final-report.md; 11 findings wait for owner answers) |
| G | Owner answers Q1–Q9 (2026-12-14): payouts, automatic request check, chat quotes in lists, legal copy, fallback fees, quote downpayments, Listing History, admin access tiers | done (see feature-decisions.md and verification.md) |

## Files

- `inventory/*.md`: one file per route family; every surface and control.
- `coverage.md`: counts, scope and exclusions.
- `findings.md`: the fix ledger (merged from the inventory files).
- `terminology.md`: one name per concept, with the words found today.
- `nav-map.md`: buyer and seller navigation maps.
- `feature-decisions.md`: retain / clarify / repair / move / consolidate / gate / remove, with reasons.
- `verification.md`: what was checked, how, and the result.
- `usability-script.md`: first-use test script (not conducted).
- `final-report.md`: what was done, what was tested, what is left.

## Conventions

**IDs.** Surfaces `S-<FAM>-NN`, controls `C-<FAM>-NN-MM` (MM within the surface), findings `F-<FAM>-NNN`. Families: `PUB` (public, AI search, error pages), `AUTH`, `BUY`, `SEL` (the `/supplier` routes), `ADM`, `SHR` (shared components and lib copy), `DEV` (local fake provider pages).

**Coverage status** (separate fields for static review, browser exercise, automated test): `not reviewed`, `inspected, no issue`, `confirmed issue`, `fixed, awaiting verification`, `verified fixed`, `retained (reason)`, `blocked (evidence)`, `n/a (reason)`.

**Priority.** P0 access, transaction or data correctness (wrong party's data, wrong amounts, misleading payment/order outcome). P1 blocked essential task or workspace confusion (role mixing, broken navigation, lost work, inaccessible essential control). P2 comprehension, consistency, recovery (ambiguous label, contradictory state, missing feedback). P3 minor wording or visual mismatch with a real consistency or usability effect.

**Disposition.** retain, clarify, repair, move, consolidate, gate, remove.

### Surface entry format

```markdown
### S-BUY-03 `/buyer/orders` — Orders list
- **Source:** app/(buyer)/buyer/orders/page.tsx, components/…
- **Audience / shell:** buyer, WorkspaceShell(buyer)
- **Purpose:** …
- **Reached from:** nav item "Orders" (components/nav.ts:14), dashboard card …, or "unlinked"
- **Data / permission:** which lib/data or action, server-checked by …
- **States present:** loading (file) / empty (text) / filtered-empty / error / not-found / expired-session — mark each present or missing
- **Static review:** inspected

| Control | Visible label | Accessible name (if different) | Kind | Destination or handler | Eligibility / condition | Note |
| --- | --- | --- | --- | --- | --- | --- |
| C-BUY-03-01 | View order | — | link | /buyer/orders/[id] | always | |
```

Kinds: link, button, submit, field, select, checkbox, menu, tab, dialog-trigger, upload, external-link.

### Finding entry format

```markdown
| ID | Where (surface / control, file:line) | Role / state / viewport | Expected | Actual | Impact | P | Disposition (proposed) | Status |
```

Write exact current copy in quotes for wording findings. Group one shared-component defect under one finding and list the affected consumers.
