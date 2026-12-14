# First-use usability script (buyer and seller workspaces)

**Status: not conducted.** No participants were available during the audit. Automated tests and agent walkthroughs (verification.md) are separate evidence and do not replace this study.

## Participants

At least five people for a first formative round, none of whom have seen the redesign:

- 2–3 buyers who order business supplies (any category; custom print is a plus).
- 2–3 sellers who run a small business that sells to other businesses.
- At least one person who will do both (BUYSON allows one account to buy and sell).
- Mix of phone and laptop users. Run phone sessions on a real phone at 360–390 px wide.

Use the local seed accounts (`buyer@tulay.test`, `supplier1@tulay.test`, `supplier@tulay.test` for a not-yet-seller) on a freshly reset local database. Never use production data.

## Setup

1. `supabase db reset`, start the dev server, sign the participant in with the account for their part.
2. Start each task from the page named in the task, with the browser window already at that page.
3. Record screen and voice with consent. Note time to first click and whether the first click was correct.
4. Do not coach. If the participant is stuck for 60 seconds, note "assisted" and help.

## Five-second test (do first)

Show the page for five seconds, hide it, then ask the question.

| # | Account | Page | Question | Pass |
| --- | --- | --- | --- | --- |
| 5S-1 | buyer | `/buyer` | "Which part of BUYSON were you in: buying or selling?" | says buying / Buyer workspace |
| 5S-2 | seller | `/supplier` | "Were you buying or selling? Which store?" | says selling and names "PrintHaus Manila" |
| 5S-3 | seller, phone | `/supplier/orders` | Same as 5S-2 | same |

**Target:** every participant answers correctly.

## Tasks

For each task record: first click (correct / wrong, where), time to first click, success (unassisted / assisted / failed), total time, comments.

| # | Account | Start | Task as read to the participant | Correct first destination | Success means |
| --- | --- | --- | --- | --- | --- |
| B-1 | buyer | `/buyer` | "You need 500 printed paper bags. Ask several suppliers for prices." | Request Quotations (or Get Quotes tab on phones) | reaches the quote request form |
| B-2 | buyer | `/buyer` | "Check whether your last purchase still has money to pay." | Purchases | opens a purchase and reads Balance due / Fully paid correctly |
| B-3 | buyer | `/marketplace` | "Ask PrintHaus Manila for a quote on a shirt." | a product → Ask for a Quote | the chat opens with the request card |
| B-4 | buyer | `/buyer` | "A delivered order arrived damaged. Report it." | Purchases → the order → Report a Problem | reaches the report form |
| S-1 | seller | `/supplier` | "A buyer invited you to quote. Send them a price." | Quotes → Invitations | opens the quote form for that request |
| S-2 | seller | `/supplier` | "Find out when you will next be paid." | Finance → Payouts | reads the scheduled date |
| S-3 | seller | `/supplier` | "Change the price of your cotton shirt." | Products | opens the product's edit form |
| S-4 | seller | `/supplier` | "See how your store looks to buyers." | Account menu → Preview Store | the preview opens and the participant notices the preview label |
| X-1 | both | `/supplier/products` (start typing in a product form) | "Now go and check your cart as a buyer." | Account menu → Switch to Buyer Workspace | the "Leave without saving?" prompt is understood; Stay keeps the text; the participant returns and finds the text kept |
| X-2 | not-yet-seller | `/buyer` | "Start selling on BUYSON." | Account menu → Start Selling | reaches seller onboarding |

**Targets** (measure, do not assume):

- At least 80% of first attempts reach the right first destination within 10 seconds without help.
- At least 80% choose the correct first navigation item.
- In X-1, every participant switches on purpose, understands the prompt and loses no work.
- No participant meets a buyer control while selling or a seller control while buying.

## After the tasks

1. "What does 'Buyer workspace' mean to you? And 'Seller workspace'?"
2. "Was anything where you did not expect it?"
3. "Was any word confusing?" (Probe: quote request, quotation, offer, payout, problem report.)

## Reporting

Report: participant count and profile, raw successes per task, first-click accuracy, times (median and range), observations with quotes, and limits (small sample, local seed data, moderated setting). A round of five is formative: it finds problems, it does not prove the design works for everyone.
