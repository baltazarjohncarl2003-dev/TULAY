import Link from "next/link";
import { EmptyState, Notice, PageHeader, StatusPill } from "@/components/common";
import { buttonVariants } from "@/components/ui/button";
import { Pager } from "@/app/(admin)/admin/orders/list-controls";
import { parseListParams } from "@/lib/data/admin-money";
import { loadDealPage } from "@/lib/data/deals";
import { getMyApplication } from "@/lib/data/supplier";
import { date, qty, unitWord } from "@/lib/format";
import { sellerGate } from "@/lib/seller-status";
import { InviteActions } from "./invite-actions";

export const metadata = { title: "Invitations" };

const INVITE_LABEL = { invited: "Invited", accepted: "Accepted", declined: "Declined" } as const;

export default async function SupplierInvitesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = parseListParams(await searchParams, []);
  const [{ deals, paged }, application] = await Promise.all([loadDealPage("supplier_invites", params), getMyApplication()]);
  const supplierId = deals.viewer.supplierId;
  const gate = sellerGate(application?.status ?? "none");
  // paged.rows holds RFQ ids, newest invitation first.
  const rows = paged.rows.flatMap((rfqId) => {
    const invite = deals.invites.find((i) => i.rfqId === rfqId && i.supplierId === supplierId);
    const rfq = deals.rfqs.find((r) => r.id === rfqId);
    return invite && rfq ? [{ invite, rfq }] : [];
  });

  return (
    <>
      <PageHeader
        eyebrow="Quotes"
        title="Invitations"
        description="Quote requests (RFQ) BUYSON matched to your store, and the ones you joined from Buyer Requests. Sending a quote accepts the invitation."
        actions={application && <StatusPill status={application.status} />}
      />

      {gate && (
        <div className="mb-4">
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
        </div>
      )}

      {rows.length ? (
        <ul className="flex flex-col gap-3">
          {rows.map(({ invite, rfq }) => {
            const open = rfq.status === "invited" || rfq.status === "quoting";
            const closed = rfq.status === "supplier_selected" || rfq.status === "cancelled";
            const quoted = deals.quotes.some((q) => q.rfqId === rfq.id && q.supplierId === supplierId);
            // RLS shows a selection to this seller only when it is theirs.
            const won = deals.selections.some((s) => s.rfqId === rfq.id && s.supplierId === supplierId);
            const closedState =
              rfq.status === "cancelled"
                ? { status: "cancelled", label: "Closed", reason: "The buyer cancelled this quote request." }
                : rfq.status === "supplier_selected"
                  ? won
                    ? { status: "supplier_selected", label: "Your quote was selected", reason: "The buyer selected your quote." }
                    : { status: "cancelled", label: "Closed", reason: "The buyer chose another supplier." }
                  : null;
            return (
              <li key={rfq.id} className="flex flex-col gap-3 rounded-lg border bg-card p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex flex-col gap-0.5">
                    <span className="text-xs font-semibold tracking-wide text-primary uppercase">{rfq.ref}</span>
                    <h2 className="font-semibold">{rfq.product}</h2>
                  </div>
                  {closedState ? (
                    <StatusPill status={closedState.status} label={closedState.label} />
                  ) : (
                    <StatusPill
                      status={invite.status}
                      label={quoted && invite.status !== "declined" ? "Quote sent" : INVITE_LABEL[invite.status]}
                    />
                  )}
                </div>

                <p className="text-sm text-muted-foreground">
                  {`${qty(rfq.quantity)} ${unitWord(rfq.quantity, rfq.unit)} • ${rfq.city}, ${rfq.province} • Needed by ${date(rfq.requiredBy)}`}
                </p>
                {closedState && <p className="text-sm">{closedState.reason}</p>}

                <div className="flex flex-wrap gap-2">
                  <Link href={`/supplier/rfqs/${rfq.id}`} className={buttonVariants({ variant: "outline", size: "sm" })}>
                    View Quote Request
                  </Link>
                  {!gate && open && invite.status !== "declined" && (
                    <Link href={`/supplier/rfqs/${rfq.id}/quote`} className={buttonVariants({ size: "sm" })}>
                      {quoted ? "Revise Quote" : "Start a Quote"}
                    </Link>
                  )}
                  <InviteActions rfqId={rfq.id} status={invite.status} closed={closed} canRespond={!gate} />
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <EmptyState title="No invitations yet">
          {!gate && (
            <p>
              BUYSON invites you to quote requests that match your{" "}
              <Link href="/supplier/auto-matching" className="text-primary underline">
                Matching Preferences
              </Link>
              . You can also start a quote from{" "}
              <Link href="/supplier/requests" className="text-primary underline">
                Buyer Requests
              </Link>
              .
            </p>
          )}
        </EmptyState>
      )}
      {paged.pages > 1 && <Pager data={paged} params={params} />}
    </>
  );
}
