import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Notice, PageHeader } from "@/components/common";
import { buttonVariants } from "@/components/ui/button";
import { getSessionUser } from "@/lib/auth";
import { loadDeal } from "@/lib/data/deals";
import { qty, unitWord } from "@/lib/format";
import { latestQuotesOf } from "@/lib/quotes";
import { sellerGate } from "@/lib/seller-status";
import { QuoteForm } from "./quote-form";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const deals = await loadDeal(id);
  const revising = deals.quotes.some((q) => q.rfqId === id && q.supplierId === deals.viewer.supplierId);
  return { title: revising ? "Revise Quote" : "New Quote" };
}

export default async function SupplierQuotePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [deals, user] = await Promise.all([loadDeal(id), getSessionUser()]);
  const supplierId = deals.viewer.supplierId;
  // Only an invitation that is not declined, to an RFQ still open for quotes, can be quoted.
  const invited = deals.invites.some((i) => i.rfqId === id && i.supplierId === supplierId && i.status !== "declined");
  const rfq = invited ? deals.rfqs.find((r) => r.id === id) : undefined;
  if (!rfq || (rfq.status !== "invited" && rfq.status !== "quoting")) notFound();

  const latest = latestQuotesOf(deals.quotes, rfq.id).find((q) => q.supplierId === supplierId);
  // submit_quote accepts verified sellers only: anyone else gets the reason instead of a form that would fail.
  const gate = sellerGate(user?.supplier?.status ?? "none");
  // Created after the await (Cache Components): a fresh key per page load; a double submit reuses it.
  const idempotencyKey = crypto.randomUUID();
  const back = `/supplier/rfqs/${rfq.id}`;

  return (
    <>
      <PageHeader
        eyebrow="Quotes"
        title={latest ? "Revise Quote" : "New Quote"}
        description={`Quote request ${rfq.ref} · ${rfq.product} · ${qty(rfq.quantity)} ${unitWord(rfq.quantity, rfq.unit)} requested${
          latest ? ` · your quote is at Revision ${latest.revision}` : ""
        }`}
        actions={
          <Link href={back} className={buttonVariants({ variant: "outline", size: "sm" })}>
            <span aria-hidden="true">← </span>Quote Request {rfq.ref}
          </Link>
        }
      />
      {gate ? (
        <Notice tone="warn">
          <span className="flex flex-col items-start gap-2">
            <span>
              <strong className="font-medium">{gate.title}.</strong> {gate.text}
            </span>
            <Link href={gate.action.href} className={buttonVariants({ size: "sm" })}>
              {gate.action.label}
            </Link>
          </span>
        </Notice>
      ) : (
        // Suspense: the form reads today's date for the date picker (Cache Components).
        <Suspense fallback={null}>
          <QuoteForm rfq={rfq} latest={latest} idempotencyKey={idempotencyKey} cancelHref={back} />
        </Suspense>
      )}
    </>
  );
}
