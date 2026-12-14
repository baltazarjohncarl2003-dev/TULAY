# Feature decisions

Disposition for every questionable feature found in Stage A. **Decided** items are routine, reversible UI choices the brief authorizes the master to make; each lists its reason. **Owner** items change a business rule, legal text or money policy and wait for the owner; work on everything else continues.

## Decided by the master (Stage A, 2026-12-13)

| ID | Feature | Disposition | Reason | Stage |
| --- | --- | --- | --- | --- |
| D-01 (F-PUB-003) | "Your Ad Here" boxes on the homepage (4 signed out, 6 signed in) | **remove** | Dummy advertisement with no campaign system behind it (admin "Campaigns" is "Coming soon"). The brief names this case explicitly. | E |
| D-02 (F-PUB-004) | "Popular searches" (hardcoded), "Recommended for Your Business" (newest 60 for everyone), "Featured Suppliers" (a sort rule) | **clarify**: "Search Ideas", "New Listings", "Suppliers" | The current headings claim popularity, personalisation and curation that do not exist. | E |
| D-03 (F-ADM-021) | Admin "Campaigns" page that saves nothing | **gate**: remove from admin nav, keep the route | No working implementation; nothing links to it once D-01 lands. | E |
| D-04 (F-SEL-002) | Seller request areas: Auto Matching, RFQ Invitations, Buyer Requests, Quotations | **consolidate**: one **Quotes** group with *Invitations*, *Buyer Requests* and *Quotes Sent*; Auto Matching moves to **Business → Matching Preferences** | Distinct tasks, but they read as four overlapping places; Auto Matching is a setting, not a work queue. See nav-map.md. | D |
| D-05 (F-BUY-006) | Two quote flows under one name: a posted request to many suppliers vs "Request quote" in chat to one | **clarify**: "Request Quotations" (posted request, many suppliers) vs "Ask for a Quote" (chat, one supplier). Both stay. | Different tasks; the problem is the shared name. Whether chat quotes should also list under Quotes is owner question Q3. | C |
| D-06 (F-SHR-025) | Admin logo goes to the public home | **repair**: admin logo → `/admin` | Brief: each shell's logo returns to its own home. **Reversed by the owner 2026-12-14:** the admin logo goes to the store home `/` again; Overview stays in the sidebar. | B |
| D-07 (F-SEL-014) | Payouts page "What BUYSON owes your business" | **clarify**: "Payouts scheduled for your business" | The old line implies BUYSON holds the money; payouts are released by PayMongo Platforms. | D |
| D-08 (F-SEL-023) | Account picture silently replaces the public store logo | **clarify**: say so under the picture control on both sides | Owner's 2026-12 rule stays; the effect must be visible. | C/D |
| D-09 | "Hub", "Buying"/"Selling" as names for the two sides | **consolidate** to "Buyer workspace" / "Seller workspace" | Brief section 5; terminology.md. | B |
| D-10 | Dates shown as `YYYY-MM-DD` | **retain** | House format, consistent, unambiguous, covered by tests. The off-format dates (cart "3:04 PM", fake pay page) move to `date()`/`dateTime()`. | E |

## Owner questions

| Q | Finding | Question | Master's recommendation |
| --- | --- | --- | --- |
| Q1 | F-ADM-001 | May finance release a payout before its 7-day hold ends? Today "Mark released" works on any scheduled payout and the database does not check the date. | No early release: hide the button before `scheduled_at` and add the date check in `admin_release_payout`. |
| Q2 | F-ADM-022, F-BUY-011 | Your decision of 2026-11-24 says buyer requests go live with no BUYSON approval and no manual matching, but structured requests still go to "Under review" and admin still has Approve / Reject / Manual match. Should review be removed now? | Yes: requests go live at once; admin keeps after-the-fact takedown only. This is a database change (save_rfq), so it would be its own task. |
| Q3 | F-BUY-006 | Should "Ask for a Quote" requests made in chat also appear in the buyer's Quotes list and the seller's Quotes Sent? | Yes, read-only rows linking to the chat. |
| Q4 | F-PUB-008, F-PUB-009, F-PUB-026, F-AUTH-009 | Legal and trust copy: the privacy policy omits Gemini and says "only essential cookies"; How We Verify says every listing is reviewed (live edits now skip review); landing pages present payments, Lalamove tracking and payouts as live while fake providers run; sign-up asks users to agree to terms marked "Draft". Who may change this text? | Master fixes the plain factual errors (cookie line, verify wording, Gemini listed as a processor) marked "pending legal review", and leaves the legal terms themselves to your lawyer. |
| Q5 | F-SEL-024 | Keep the seller's per-province shipping fees? They apply only when no live Lalamove quote exists. | Keep as the fallback, and label them "Fallback delivery fees (used only when a live courier price is unavailable)". |
| Q6 | F-SEL-025 | The quote form suggests "50% downpayment, balance before shipment", but on a posted request the buyer pays the full amount at selection. | Remove the placeholder suggestion; payment terms on a posted request are "Full payment at selection". |
| Q7 | F-SEL-029 | Should sellers see and restore archived ("deleted") listings? | Yes: an "Archived" filter with "Restore", order history unchanged. |
| Q8 | F-ADM-011 | Should every admin sub-role see product and supplier-application details (owner name, email), or only verifiers? | Only verifiers and super admins, matching the nav. |
| Q9 | F-PUB-006, F-SHR-038, F-ADM-046 | Support email (already an open item in CLAUDE.md). | Until you give one, hide empty contact boxes instead of showing placeholders. |

## Owner answers (2026-12-14) and what Stage G built

| Q | Owner's answer | Built (migration `20261214023140_stage_g_owner_answers.sql` unless noted) |
| --- | --- | --- |
| Q1 | Payouts follow the payment provider's release schedule. Until PayMongo is connected: keep the 7-day hold, allow an early release only with the provider's release reference or date. | `admin_release_payout` refuses a release before `scheduled_at` without a 5+ character note; the note is kept on the payout (`early_release_note`) and in the audit log. The admin dialog asks for it. **Not usable yet:** payouts are created only once the hold has passed (`private.schedule_payouts`), so no payout is ever early; creating them at delivery with a future date is the next step. |
| Q2 | No manual review. Automatic scan for banned products, words and ideas; flagged requests go back to the buyer with the reason. | Submit → banned-words trigger (unchanged) → BUYSON AI check (`lib/ai/moderate.ts`) → `system_review_rfq` (service role only) posts and auto-invites, or returns the request as "Needs changes" with the reason. If the AI is unavailable the words list alone decides. Admin Approve / Reject / Needs info / Match / Suggestions removed; support has **Take Down** with a reason (`admin_take_down_rfq`). Admin nav "Quote Requests". |
| Q3 | Yes. | "Quote Requests in Chat" (read-only, links to the chat) on the buyer's quote requests page and the seller's Quotes Sent. |
| Q4 | Fix, recommend the best, execute. | Privacy notice names Google (Gemini) as a processor and lists the cookies actually set; sign-up says the terms are being finalised; a pre-launch line (`SITE.prelaunch`) on Sell, For Buyers and How It Works says PayMongo, Lalamove booking and payouts are not live yet. Legal pages keep their "Draft for legal review" notice; the terms themselves wait for the lawyer. |
| Q5 | Use the recommendation. | Seller card renamed "Fallback Delivery Fees", "Used only when a live courier price is unavailable." |
| Q6 | Marketplace price is the total contract price; keep the hint; the downpayment is between supplier and buyer; terms must be easy to notice. | Quotes carry `downpayment_percent` (1–100, default 50 in the form, old quotes 100). Selection charges the downpayment now and creates a split order (balance before shipment), the same path as chat deals. Buyers see a highlighted Payment Terms box on every quote, the split in the select dialog and on the pay step. |
| Q7 | Yes; seller-only listing history (live, archived, rejected, deleted); buyer and seller features as each needs. | Listing History on Products (Live, In Review, Not Approved, Drafts, Archived) with each listing's status history and **Restore** (`restore_product`: back to the state before deletion). Buyers already had purchases including cancelled ones, quote requests including closed ones, and saved items. |
| Q8 | Admins see basic details; super admin sees everything. | Profiles (personal name, email, mobile) readable only by super admins and support (support's work is contacting users). Verifiers keep documents; finance and verifiers see business-level data. Applicant details on the supplier list show to super admins only. |
| Q9 | No email yet; keep as is. | Unchanged: empty contact boxes stay hidden. |
