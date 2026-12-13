import { requireVerifiedSeller } from "@/lib/auth";
import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { ArrowLeft, FileText, MapPin, Package, UserRound } from "lucide-react";
import { Notice, PageHeader } from "@/components/common";
import { loadDeal } from "@/lib/data/deals";
import { date, qty } from "@/lib/format";
import { latestQuotesOf } from "@/lib/quotes";
import { QuoteForm } from "./quote-form";

export const metadata = { title: "Send Quotation" };

export default async function SupplierQuotePage({ params }: { params: Promise<{ id: string }> }) {
  await requireVerifiedSeller();
  const { id } = await params;
  const deals = await loadDeal(id);
  const supplierId = deals.viewer.supplierId;
  // Only an invitation that is not declined, to an RFQ still open for quotes, can be quoted.
  const invited = deals.invites.some((i) => i.rfqId === id && i.supplierId === supplierId && i.status !== "declined");
  const rfq = invited ? deals.rfqs.find((r) => r.id === id) : undefined;
  if (!rfq || (rfq.status !== "invited" && rfq.status !== "quoting")) notFound();

  const latest = latestQuotesOf(deals.quotes, rfq.id).find((q) => q.supplierId === supplierId);
  const buyer = deals.buyers[rfq.buyerId];
  const recipient = buyer?.businessName || buyer?.name || `Buyer for request ${rfq.ref}`;
  const acceptsOnSend = deals.invites.some((invite) => invite.rfqId === id && invite.supplierId === supplierId && invite.status === "invited");
  // Created after the await (Cache Components): a fresh key per page load; a double submit reuses it.
  const idempotencyKey = crypto.randomUUID();

  return (
    <div className="mx-auto flex w-full max-w-4xl min-w-0 flex-col gap-5">
      <Link href={`/supplier/rfqs/${rfq.id}`} className="inline-flex min-h-11 w-fit items-center gap-2 text-sm font-medium text-primary underline-offset-4 hover:underline">
        <ArrowLeft aria-hidden className="size-4" />Back to Request
      </Link>
      <PageHeader
        eyebrow="Seller workspace"
        title={latest ? "Revise Quotation" : "Prepare Quotation"}
        description="Set out the quantity, pricing, and terms you can offer this buyer."
      />
      <section aria-labelledby="quotation-recipient-heading" className="-mt-5 rounded-xl border bg-card p-4 sm:p-5">
        <div className="flex items-start gap-3">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"><UserRound aria-hidden className="size-5" /></span>
          <div className="min-w-0">
            <h2 id="quotation-recipient-heading" className="text-meta text-muted-foreground">Quotation Recipient</h2>
            <p className="mt-1 break-words text-card-title">{recipient}</p>
            <p className="mt-1 text-meta text-muted-foreground">Buyer request {rfq.ref}</p>
          </div>
        </div>
        <h3 className="mt-4 break-words text-card-title">{rfq.product}</h3>
        <div className="mt-3 grid gap-2 text-sm text-muted-foreground sm:grid-cols-2">
          <p className="flex items-start gap-2"><Package aria-hidden className="mt-0.5 size-4 shrink-0" /><span>Requested: {qty(rfq.quantity)} {rfq.unit}</span></p>
          <p className="flex items-start gap-2"><MapPin aria-hidden className="mt-0.5 size-4 shrink-0" /><span>{rfq.city}, {rfq.province}</span></p>
          <p className="flex items-start gap-2"><FileText aria-hidden className="mt-0.5 size-4 shrink-0" /><span>Buyer target: {date(rfq.requiredBy)}</span></p>
        </div>
      </section>
      {latest && <Notice>You are preparing version {latest.revision + 1}. Previously sent quotation versions remain available in the request.</Notice>}
      {acceptsOnSend && <Notice>Sending this quotation also accepts the buyer&apos;s invitation.</Notice>}
      {/* Suspense: the form reads today's date for the date picker (Cache Components). */}
      <Suspense fallback={null}>
        <QuoteForm rfq={rfq} latest={latest} idempotencyKey={idempotencyKey} />
      </Suspense>
    </div>
  );
}
