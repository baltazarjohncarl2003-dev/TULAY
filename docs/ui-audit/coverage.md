# Coverage

Baseline commit `2ad71ef`, clean working tree except untracked `.claude/agents/general-purpose.md` and `.claude/skills/` (agent tooling, not app code). Stage A is a **static** review: no browser exercise and no automated tests yet. Those fields stay `not reviewed` until Stages B–F.

## Stage A counts

| Family | Inventory file | Surfaces | Control rows | Findings (P0/P1/P2/P3) |
| --- | --- | --- | --- | --- |
| BUY: `/buyer/*` | inventory/buyer.md | 27 | 226 | 43 (2/2/17/22) |
| SEL: `/supplier/*` | inventory/seller.md | 22 | 210 | 50 (0/2/24/24) |
| PUB, AUTH, DEV | inventory/public-auth.md | 39 | 226 | 41 (0/2/20/19) |
| ADM: `/admin/*` | inventory/admin.md | 36 | 234 | 43 (0/4/19/20) |
| SHR: shells, shared components, lib copy | inventory/shared.md | 53 | 219 | 42 (1/1/10/30) |
| **Total** | | **177** | **1,115** | **219 (3/11/90/115)** |

After the master's check, F-BUY-001 and F-SHR-001 are one defect (see findings.md), so there are 2 distinct P0 defects.

Some control rows stand for a repeated control, for example 39 settings fields or a set of tabs. The rule: a repeated identical control shares component-level evidence, but its context-specific wiring is checked once per context.

## Scope

- **Reviewed (static):** every `page.tsx`, `layout.tsx`, `loading.tsx`, `error.tsx` and `not-found.tsx` under `app/` (88 pages), their colocated components and actions, every file in `components/` and `components/ui/`, and the label, format and action-message code in `lib/`. That is 222 `.tsx` and 95 non-test `.ts` files under `app/`, `components/` and `lib/`. Auth email templates: `supabase/templates/` (3 files).
- **Partly reviewed:** user-facing text produced inside SQL migrations (error messages passed through `dbError()`, notification titles). The only finding so far is F-SEL-047 (old brand "TULAY" in a request-board error). A full pass is scheduled for Stage E.
- **Excluded:** `node_modules/`, `.next/`, generated `lib/supabase/database.types.ts` (read only for enum values), `playwright-report/`, `test-results/`, binaries, and historical migration logic that shows no user-facing text.
- **Not applicable:** staff accounts with limited permissions inside one store (the app has one owner account per supplier, so there are no store staff roles), and multiple stores per account (one supplier record per account).

## Coverage fields per surface

| Field | Stage A |
| --- | --- |
| Static review | 177 of 177 inspected |
| Browser exercise | 0 of 177 (Stages B–F) |
| Automated test | Existing suites only; new isolation tests come in Stage B |

## Stage F counts (2026-12-14)

| Field | Result |
| --- | --- |
| Static review | 177 of 177 surfaces; 1,115 control rows |
| Browser exercise, automated | 31 routes loaded at five widths by `e2e/a11y-widths.spec.ts` (guest 8, buyer 8, seller 8, admin 7), plus the journeys in the other 13 specs (cart to payment, cancel and refund, deal checkout, chat offers, quote requests with files, product images, logos, sessions, workspace switching and isolation, seller search and preview) |
| Browser exercise, scripted walkthrough | 13 admin pages × 3 sub-roles (finance, support, verifier) |
| Automated test | 60 Playwright tests pass (34 deliberate skips), 428 unit tests pass |
| Findings | 227 rows; statuses and evidence per row in `findings.md`; summary in `final-report.md` |

Per-surface browser fields in `inventory/*.md` were not rewritten one by one; the evidence for each fix is recorded on its finding instead.
