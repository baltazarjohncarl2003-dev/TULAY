import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { EmptyState, Notice, PageHeader, Row, StatusPill } from "@/components/common";
import { buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import type { DealBundle } from "@/lib/data/deals";
import { date, php, qty, quoteKnownTotal, sentence, unitWord } from "@/lib/format";
import { downpaymentSplit } from "@/lib/pricing";
import { orderForSelection } from "@/lib/data/orders";
import { latestQuotesOf } from "@/lib/quotes";
import { ORDER_STATUS_LABEL } from "@/lib/order-display";
import { RFQ_STATUS_LABEL } from "@/lib/rfq-display";
import type { InviteStatus, Offer, OrderStatus, Quote, Rfq, RfqInvite, RfqStatus, Role } from "@/lib/types";
import { cn } from "@/lib/utils";
import { QuoteComparison } from "@/components/quote-comparison";
import { RfqAttachments } from "@/components/rfq-attachments";
import {
  CancelRfqButton,
  DealCheckout,
  MessageThread,
  OfferResponse,
  QuoteActions,
  type MessageThreadData,
  RecheckRfqButton,
} from "@/components/rfq-detail-client";

const STEPS: { status: RfqStatus; label: string; buyerLabel?: string }[] = [
  { status: "under_review", label: "Submitted" },
  { status: "matching", label: "Matching" },
  { status: "invited", label: "Invited" },
  { status: "quoting", label: "Quotations", buyerLabel: "Quotes" },
  { status: "supplier_selected", label: "Selected" },
];

// Terminal: no more quotes, counteroffers or selection.
const TERMINAL: RfqStatus[] = ["cancelled", "supplier_selected", "draft"];

const BACK_LINK: Record<Role, { href: string; label: string }> = {
  buyer: { href: "/buyer/rfqs", label: "← My Quote Requests" },
  // Seller: arrow added at render, hidden from screen readers (F-SEL-039).
  supplier: { href: "/supplier/invites", label: "Invitations" },
  admin: { href: "/admin/rfqs", label: "← Quote requests" },
};

// Buyer view: "Accepted" alone reads like an accepted quote (F-BUY-039).
const BUYER_INVITE_LABEL: Record<InviteStatus, string> = {
  invited: "Invited",
  accepted: "Invitation accepted",
  declined: "Invitation declined",
};

/** Name of a supplier in the bundle (suppliers no longer public fall back to a generic label). */
function supplierName(deals: DealBundle, id: string) {
  return deals.suppliers.find((s) => s.id === id)?.businessName ?? "Supplier";
}

/**
 * The other side's counteroffer still waiting for an answer in one supplier thread: the newest offer
 * when it is a counter on that supplier's latest quote. Mirrors make_offer in the database.
 */
export function openCounter(offers: Offer[], latestQuoteId: string | undefined): Offer | null {
  const last = offers.at(-1);
  return last && last.action === "counter" && last.quoteId === latestQuoteId ? last : null;
}

/** RLS has already limited `deals` to what this viewer may see (suppliers: only their own rows). */
export function RfqDetail({
  rfq,
  role,
  deals,
  dealPayment,
  sellerActions,
  sellerNotice,
}: {
  rfq: Rfq;
  role: Role;
  deals: DealBundle;
  /** Seller only: Start a Quote / Decline, decided by the seller page from its invitation and store status. */
  sellerActions?: React.ReactNode;
  /** Seller only: why this seller cannot quote yet (sellerGate). */
  sellerNotice?: React.ReactNode;
  /** Buyer only: the order already started for the selected deal, or a key to start paying. */
  dealPayment?: { order: { id: string; status: OrderStatus } | null; idempotencyKey: string; addresses: { id: string; text: string }[] };
}) {
  const me = deals.viewer.userId;
  const back = BACK_LINK[role];
  const isBuyer = role === "buyer";
  const isSeller = role === "supplier";
  // Buyer and seller pages share the quote request wording; admin keeps its own.
  const plain = role !== "admin";

  // Loader order is creation order (offers by database sequence).
  const offers = deals.offers.filter((o) => o.rfqId === rfq.id);
  const invites = deals.invites.filter((i) => i.rfqId === rfq.id);
  const latest = latestQuotesOf(deals.quotes, rfq.id);
  const selection = deals.selections.find((s) => s.rfqId === rfq.id);
  const buyer = deals.buyers[rfq.buyerId];
  const closed = rfq.status === "cancelled" || rfq.status === "supplier_selected";

  const threads: MessageThreadData[] = invites
    .filter((i) => i.status !== "declined")
    .map((i) => {
      const name = supplierName(deals, i.supplierId);
      return {
        supplierId: i.supplierId,
        supplierName: name,
        messages: deals.messages
          .filter((m) => m.rfqId === rfq.id && m.supplierId === i.supplierId)
          .map((m) => ({
            id: m.id,
            body: m.body,
            createdAt: m.createdAt,
            mine: m.senderId === me,
            // Suppliers see "Buyer" until the buyer selects them.
            sender: m.senderId === me ? "You" : m.senderId === rfq.buyerId ? (buyer?.name || "Buyer") : name,
          })),
      };
    });
  const composer = role === "admin" ? "none" : closed && rfq.status === "cancelled" ? "closed" : "send";
  const editable = role === "buyer" && (rfq.status === "draft" || rfq.status === "needs_information");
  const cancellable = role === "buyer" && !closed;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow={plain ? "Quotes" : `Sourcing request · ${rfq.ref}`}
        title={plain ? `Quote Request ${rfq.ref}` : rfq.product}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <StatusPill status={rfq.status} label={plain ? RFQ_STATUS_LABEL[rfq.status] : undefined} />
            <span>
              {plain && `${rfq.product} · `}
              {qty(rfq.quantity)} {isSeller ? unitWord(rfq.quantity, rfq.unit) : rfq.unit} · {rfq.city}, {rfq.province}
            </span>
          </span>
        }
        actions={
          <>
            <Link href={back.href} className={buttonVariants({ variant: "outline", size: "sm" })}>
              {isSeller && <span aria-hidden="true">← </span>}
              {back.label}
            </Link>
            {isSeller && sellerActions}
            {editable && (
              <Link href={`/buyer/rfqs/new?draft=${rfq.id}`} className={buttonVariants({ size: "sm" })}>
                {rfq.status === "draft" ? "Edit Draft" : "Edit and Resubmit"}
              </Link>
            )}
            {cancellable && <CancelRfqButton rfqId={rfq.id} />}
          </>
        }
      />

      {isSeller && sellerNotice}
      {rfq.status === "under_review" && role === "buyer" && (
        <Notice>
          <div className="flex flex-col items-start gap-2">
            <p>BUYSON is checking this request automatically. If this message stays, run the check again.</p>
            <RecheckRfqButton rfqId={rfq.id} />
          </div>
        </Notice>
      )}
      {rfq.reviewNote && (rfq.status === "needs_information" || rfq.status === "cancelled") && role !== "supplier" && (
        <Notice tone="warn">
          {rfq.status === "needs_information" ? `Not posted: ${rfq.reviewNote} Edit your request and send it again.` : `Note from BUYSON: ${rfq.reviewNote}`}
        </Notice>
      )}
      {selection && (
        <Notice>
          {role === "supplier" ? "The buyer selected your quote" : `Selected supplier: ${supplierName(deals, selection.supplierId)}`}
          {" · "}
          {php(selection.amountCentavos)}
          {selection.amountIsEstimate ? " (estimate: some fees were not provided)" : ""} · {selection.ref}
          {role === "supplier" && buyer && (
            <>
              {" · "}Buyer contact: {buyer.name}
              {buyer.businessName && `, ${buyer.businessName}`} · {buyer.email}
              {buyer.phone && ` · ${buyer.phone}`}
            </>
          )}
        </Notice>
      )}
      {selection && role === "supplier" && (
        <Suspense fallback={null}>
          <SupplierOrderLink selectionId={selection.id} />
        </Suspense>
      )}
      {selection && role === "buyer" && dealPayment && (
        <div className="flex flex-col gap-2 rounded-xl border bg-card p-4">
          {dealPayment.order ? (
            <p className="flex flex-wrap items-center gap-2 text-sm">
              Purchase status:
              <StatusPill status={dealPayment.order.status} label={ORDER_STATUS_LABEL[dealPayment.order.status]} />
              <Link href={`/buyer/orders/${dealPayment.order.id}`} className="text-primary underline">
                View Purchase
              </Link>
            </p>
          ) : (
            <>
              <p className="text-sm">
                {(() => {
                  const pct = deals.quotes.find((q) => q.id === selection.quoteId)?.downpaymentPercent ?? 100;
                  const due = downpaymentSplit(selection.amountCentavos, pct);
                  return due.laterCentavos > 0
                    ? `Pay the ${pct}% downpayment of ${php(due.nowCentavos)} now; the balance of ${php(due.laterCentavos)} is due before shipment. `
                    : `Pay ${php(selection.amountCentavos)} now. `;
                })()}
                Payment goes securely through BUYSON. The supplier is paid after delivery.
                {selection.amountIsEstimate && " Fees the supplier did not quote are not included; settle them with the supplier."}
              </p>
              <DealCheckout
                selectionId={selection.id}
                idempotencyKey={dealPayment.idempotencyKey}
                addresses={dealPayment.addresses}
                returnTo={`/buyer/rfqs/${rfq.id}`}
                pickup={deals.quotes.find((q) => q.id === selection.quoteId)?.deliveryTerms === "buyer_pickup"}
              />
            </>
          )}
        </div>
      )}

      {rfq.status === "draft" && (
        <Notice>
          {isBuyer
            ? "This quote request is a draft. Choose Edit Draft, then Request Quotations to post it."
            : "This request is a draft. Submit it to start matching with suppliers."}
        </Notice>
      )}
      {rfq.status === "cancelled" && <Notice tone="warn">This request was cancelled.</Notice>}
      {rfq.status !== "draft" && rfq.status !== "cancelled" && (
      <ol aria-label="Request progress" className="flex flex-wrap gap-2">
        {STEPS.map((s, i) => {
          // needs_information is still the "Submitted" step: BUYSON is waiting on the buyer.
          const current = s.status === (rfq.status === "needs_information" ? "under_review" : rfq.status);
          return (
            <li
              key={s.status}
              aria-current={current ? "step" : undefined}
              className={cn(
                "flex items-center gap-2 rounded-full border px-3 py-1 text-sm",
                current ? "border-primary bg-primary text-primary-foreground" : "text-muted-foreground",
              )}
            >
              <span className="font-semibold">{i + 1}</span>
              {(plain && s.buyerLabel) || s.label}
            </li>
          );
        })}
      </ol>
      )}

      <div className={cn("grid gap-4", !isSeller && "md:grid-cols-2")}>
        <Panel title={plain ? "Product & Specifications" : "Product & specifications"}>
          <div className="flex flex-col gap-2 text-sm">
            <p>{rfq.description || "—"}</p>
            <RfqAttachments attachments={deals.attachments} />
            <h3 className="pt-1 font-medium">Specifications</h3>
            <p>{rfq.specs || "—"}</p>
          </div>
          <div className="flex flex-col">
            <Row k="Required by" v={date(rfq.requiredBy)} />
            <Row k="Target budget" v={rfq.budgetCentavos === null ? "Not specified" : php(rfq.budgetCentavos)} />
          </div>
        </Panel>

        {/* Sellers see only their own invitation (RLS), so the list would name just them (F-SEL-049). */}
        {!isSeller && (
        <Panel title={isBuyer ? "Matched Suppliers" : "Matched suppliers"}>
          {invites.length ? (
            <ul className="flex flex-col divide-y">
              {invites.map((i) => (
                <li key={i.supplierId} className="flex items-center justify-between gap-2 py-2 text-sm">
                  <strong className="font-medium">{supplierName(deals, i.supplierId)}</strong>
                  <StatusPill status={i.status} label={isBuyer ? BUYER_INVITE_LABEL[i.status] : undefined} />
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title="No supplier invitations recorded yet." />
          )}
        </Panel>
        )}
      </div>

      <Suspense fallback={null}>
        <LatestQuotes rfq={rfq} role={role} invites={invites} latest={latest} offers={offers} deals={deals} />
      </Suspense>

      <Panel title={plain ? "Negotiation History" : "Negotiation history"}>
        {offers.length ? (
          <ul className="flex flex-col divide-y">
            {offers.map((o) => {
              const thread = offers.filter((x) => x.supplierId === o.supplierId);
              const open = openCounter(thread, latest.find((q) => q.supplierId === o.supplierId)?.id);
              const canRespond = rfq.status === "quoting" && open?.id === o.id && o.actorId !== me && role !== "admin";
              const by = o.actorId === me ? "You" : o.actorId === rfq.buyerId ? "Buyer" : supplierName(deals, o.supplierId);
              return <OfferItem key={o.id} offer={o} by={by} canRespond={canRespond} unit={rfq.unit} />;
            })}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">No counteroffers yet.</p>
        )}
      </Panel>

      <Panel title="Conversation">
        <p className="text-xs text-muted-foreground">
          {isSeller
            ? "Only you, the buyer and BUYSON support can see this conversation."
            : "Only you, this supplier and BUYSON support can see this conversation."}
        </p>
        {threads.length ? (
          <MessageThread rfqId={rfq.id} threads={threads} composer={composer} />
        ) : (
          <p className="text-sm text-muted-foreground">
            {isBuyer
              ? "Messages open once a supplier is invited to this quote request."
              : isSeller
                ? "You declined this invitation, so messaging is closed."
                : "Messages become available after an eligible supplier is invited to this RFQ."}
          </p>
        )}
      </Panel>
    </div>
  );
}

/** Once the buyer has paid for the deal, links the supplier to the resulting order. */
async function SupplierOrderLink({ selectionId }: { selectionId: string }) {
  const order = await orderForSelection(selectionId);
  if (!order) return <p className="text-sm text-muted-foreground">The buyer has not paid for this deal yet.</p>;
  return (
    <p className="text-sm">
      The buyer paid and a sales order was created.{" "}
      <Link href={`/supplier/orders/${order.id}`} className="text-primary underline">
        View Sales Order
      </Link>
    </p>
  );
}

/** Reads the clock, so it runs at request time behind a Suspense boundary (Cache Components). */
async function LatestQuotes({
  rfq,
  role,
  invites,
  latest: quotes,
  offers,
  deals,
}: {
  rfq: Rfq;
  role: Role;
  invites: RfqInvite[];
  latest: Quote[];
  offers: Offer[];
  deals: DealBundle;
}) {
  await connection();
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Manila" });
  const terminal = TERMINAL.includes(rfq.status);
  const isBuyer = role === "buyer";
  const isSeller = role === "supplier";

  return (
    <Panel
            title={isBuyer ? "Quotes Received" : isSeller ? "Your Quote" : "Latest quotations"}
      aside={
        isBuyer
          ? `${quotes.length} quote${quotes.length === 1 ? "" : "s"}`
          : isSeller
            ? undefined
            : `${quotes.length} supplier offer${quotes.length === 1 ? "" : "s"}`
      }
    >
      {role === "buyer" && quotes.length >= 2 && (
        <QuoteComparison rfq={rfq} quotes={quotes} suppliers={deals.suppliers} today={today} />
      )}
      {quotes.length ? (
        <div className="grid gap-4 lg:grid-cols-2">
          {quotes.map((q) => {
            const expired = q.validUntil < today;
            const thread = offers.filter((o) => o.supplierId === q.supplierId);
            const open = openCounter(thread, q.id);
            const buyerCanAct = role === "buyer" && rfq.status === "quoting" && !expired;
            const canSelect = buyerCanAct && invites.some((i) => i.supplierId === q.supplierId && i.status === "accepted");
            return (
              <QuoteCard
                key={q.id}
                rfq={rfq}
                quote={q}
                supplierName={supplierName(deals, q.supplierId)}
                expired={expired}
                buyerCanAct={buyerCanAct}
                canSelect={canSelect}
                canCounter={!(open && open.actorId === deals.viewer.userId)}
                acceptOptions={acceptOptionsFor(thread, q.id, rfq.unit)}
                showRevise={role === "supplier" && !terminal}
                isBuyer={isBuyer}
                isSeller={isSeller}
              />
            );
          })}
        </div>
      ) : isBuyer ? (
        <EmptyState title="No quotes yet">
          <p>Quotes from invited suppliers show up here.</p>
        </EmptyState>
      ) : isSeller ? (
        <EmptyState title="You have not sent a quote on this request yet." />
      ) : (
        <EmptyState title="No supplier quotations have been submitted for this request." />
      )}
    </Panel>
  );
}

/** Accepted counteroffers on this quote; select_supplier takes the accept row's id and its copied terms. */
function acceptOptionsFor(thread: Offer[], quoteId: string, unit: string) {
  return thread
    .filter((o) => o.quoteId === quoteId && o.action === "accept")
    .map((o) => ({
      id: o.id,
      label: `Accepted negotiation: ${php(o.unitPriceCentavos)} / ${unitWord(1, unit)} · ${qty(o.quantity)} ${unitWord(o.quantity, unit)}`,
      quantity: o.quantity,
      unitPriceCentavos: o.unitPriceCentavos,
    }));
}

function QuoteCard({
  rfq,
  quote: q,
  supplierName,
  expired,
  buyerCanAct,
  canSelect,
  canCounter,
  acceptOptions,
  showRevise,
  isBuyer,
  isSeller,
}: {
  rfq: Rfq;
  quote: Quote;
  supplierName: string;
  expired: boolean;
  buyerCanAct: boolean;
  canSelect: boolean;
  canCounter: boolean;
  acceptOptions: { id: string; label: string; quantity: number; unitPriceCentavos: number }[];
  showRevise: boolean;
  isBuyer: boolean;
  isSeller: boolean;
}) {
  // Seller and buyer read the same quote words; admin keeps its own.
  const plain = isBuyer || isSeller;
  const { totalCentavos, partial } = quoteKnownTotal(q);
  return (
    <article className="flex flex-col gap-3 rounded-lg border bg-background p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="flex flex-col gap-1">
          <span className="text-xs font-semibold tracking-wide text-primary uppercase">{isBuyer ? "Supplier quote" : isSeller ? "Your quote" : "Supplier quotation"}</span>
          <h3 className="font-semibold">{supplierName}</h3>
        </div>
        <Badge variant="outline">Revision {q.revision}</Badge>
      </div>

      <p className="text-2xl font-bold">
        {php(q.unitPriceCentavos)} <span className="text-sm font-normal text-muted-foreground">/ {unitWord(1, rfq.unit)}</span>
      </p>
      <p className="text-sm text-muted-foreground">
        {qty(q.quantity)} {unitWord(q.quantity, rfq.unit)} quoted · {plain ? "indicative price" : "indicative offer"}
        {q.quantity !== rfq.quantity && ` · differs from the requested ${qty(rfq.quantity)}`}
      </p>

      <div className="flex flex-col">
        <Row k={plain ? "Estimated total" : "Known total"} v={php(totalCentavos)} />
        <Row k="Setup" v={php(q.setupFeeCentavos)} />
        <Row k="Shipping" v={php(q.shippingFeeCentavos)} />
        <Row k="Tax" v={php(q.taxCentavos)} />
        <Row k="Lead time" v={`${q.leadDays} days`} />
        <Row k={plain ? "Valid until" : "Valid through"} v={date(q.validUntil)} />
      </div>

      <PaymentTerms totalCentavos={totalCentavos} estimate={partial} percent={q.downpaymentPercent} terms={q.paymentTerms} />
      {q.notes && <p className="text-sm text-muted-foreground">{q.notes}</p>}

      {partial ? (
        <Notice tone="warn">Partial estimate — some charges were not provided.</Notice>
      ) : (
        <Notice>Estimated total of all disclosed charges; subject to confirmation.</Notice>
      )}
      {expired && (
        <Notice tone="warn">
          {isBuyer
            ? "This quote has expired. Message the supplier for an updated quote."
            : isSeller
              ? "This quote has expired. Revise it with a new valid-until date."
              : "This quotation has expired. Request an updated offer."}
        </Notice>
      )}

      {buyerCanAct && (
        <QuoteActions
          rfqId={rfq.id}
          quote={q}
          supplierName={supplierName}
          minQuantity={1}
          unit={rfq.unit}
          canSelect={canSelect}
          canCounter={canCounter}
          acceptOptions={acceptOptions}
        />
      )}
      {showRevise && (
        <div>
          <Link href={`/supplier/rfqs/${rfq.id}/quote`} className={buttonVariants({ variant: "outline", size: "sm" })}>
            Revise Quote
          </Link>
        </div>
      )}
    </article>
  );
}

/** The quote's payment terms, set apart so nobody misses them (owner, 2026-12-14, Q6). Amounts are from the quote. */
function PaymentTerms({ totalCentavos, estimate, percent, terms }: { totalCentavos: number; estimate: boolean; percent: number; terms: string }) {
  const { nowCentavos, laterCentavos } = downpaymentSplit(totalCentavos, percent);
  return (
    <section aria-label="Payment terms" className="flex flex-col gap-1 rounded-lg border-2 border-primary/40 bg-primary/5 p-3 text-sm">
      <h4 className="font-semibold">Payment Terms</h4>
      <Row k={estimate ? "Total contract price (estimate)" : "Total contract price"} v={php(totalCentavos)} />
      {laterCentavos > 0 ? (
        <>
          <Row k={`Downpayment at selection (${percent}%)`} v={php(nowCentavos)} />
          <Row k="Balance before shipment" v={php(laterCentavos)} />
        </>
      ) : (
        <Row k="Full payment at selection" v={php(nowCentavos)} />
      )}
      {terms && <p className="text-muted-foreground">Supplier&apos;s terms: {terms}</p>}
    </section>
  );
}

function OfferItem({ offer: o, by, canRespond, unit }: { offer: Offer; by: string; canRespond: boolean; unit: string }) {
  return (
    <li className="flex flex-col gap-1 py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <strong className="text-sm font-medium">
          {by}: {sentence(o.action)} · {php(o.unitPriceCentavos)} / {unitWord(1, unit)}
        </strong>
        <span className="text-xs text-muted-foreground">{date(o.createdAt)}</span>
      </div>
      <p className="text-xs text-muted-foreground">
        {qty(o.quantity)} {unitWord(o.quantity, unit)} · {o.leadDays} days · {o.paymentTerms}
      </p>
      {o.message && <p className="text-sm">{o.message}</p>}
      {canRespond && (
        <div className="pt-1">
          <OfferResponse rfqId={o.rfqId} supplierId={o.supplierId} offerId={o.id} />
        </div>
      )}
    </li>
  );
}

function Panel({
  eyebrow,
  title,
  aside,
  children,
}: {
  eyebrow?: string;
  title: string;
  aside?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-4 rounded-xl border bg-card p-4 sm:p-6">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div className="flex flex-col gap-1">
          {eyebrow && <span className="text-xs font-semibold tracking-wide text-primary uppercase">{eyebrow}</span>}
          <h2 className="text-lg font-semibold">{title}</h2>
        </div>
        {aside && <span className="text-sm text-muted-foreground">{aside}</span>}
      </div>
      {children}
    </section>
  );
}
