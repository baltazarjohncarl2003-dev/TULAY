import Link from "next/link";
import { notFound } from "next/navigation";
import { Notice } from "@/components/common";
import { RfqDetail } from "@/components/rfq-detail";
import { buttonVariants } from "@/components/ui/button";
import { getSessionUser } from "@/lib/auth";
import { loadDeal } from "@/lib/data/deals";
import { sellerGate } from "@/lib/seller-status";
import { InviteActions } from "@/app/(supplier)/supplier/invites/invite-actions";

export const metadata = { title: "Quote Request" };

export default async function SupplierRfqPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [deals, user] = await Promise.all([loadDeal(id), getSessionUser()]);
  // RLS returns a request to a supplier only when they are invited to it.
  const invite = deals.invites.find((i) => i.rfqId === id && i.supplierId === deals.viewer.supplierId);
  const rfq = invite ? deals.rfqs.find((r) => r.id === id) : undefined;
  if (!invite || !rfq) notFound();

  // Same rules as the quote form page: an open request and an invitation that is not declined (F-SEL-001).
  const open = rfq.status === "invited" || rfq.status === "quoting";
  const closed = rfq.status === "supplier_selected" || rfq.status === "cancelled";
  const quoted = deals.quotes.some((q) => q.rfqId === id && q.supplierId === invite.supplierId);
  const gate = sellerGate(user?.supplier?.status ?? "none");
  const mayQuote = open && invite.status !== "declined";

  return (
    <RfqDetail
      rfq={rfq}
      role="supplier"
      deals={deals}
      sellerActions={
        !gate && (
          <>
            {mayQuote && !quoted && (
              <Link href={`/supplier/rfqs/${id}/quote`} className={buttonVariants({ size: "sm" })}>
                Start a Quote
              </Link>
            )}
            <InviteActions rfqId={id} status={invite.status} closed={closed} />
          </>
        )
      }
      sellerNotice={
        gate &&
        mayQuote && (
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
        )
      }
    />
  );
}
