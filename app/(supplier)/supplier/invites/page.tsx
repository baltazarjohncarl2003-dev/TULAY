import { requireVerifiedSeller } from "@/lib/auth";
import Link from "next/link";
import { ArrowRight, CalendarDays, Inbox, MapPin, Package } from "lucide-react";
import { EmptyState, Notice, PageHeader, StatusPill } from "@/components/common";
import { buttonVariants } from "@/components/ui/button";
import { Pager } from "@/app/(admin)/admin/orders/list-controls";
import { parseListParams } from "@/lib/data/admin-money";
import { loadDealPage } from "@/lib/data/deals";
import { getMyApplication } from "@/lib/data/supplier";
import { date, qty } from "@/lib/format";
import { InviteActions } from "./invite-actions";

export const metadata = { title: "Invitations" };

export default async function SupplierInvitesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireVerifiedSeller();
  const params = parseListParams(await searchParams, []);
  const [{ deals, paged }, application] = await Promise.all([loadDealPage("supplier_invites", params), getMyApplication()]);
  const supplierId = deals.viewer.supplierId;
  const rows = paged.rows.flatMap((rfqId) => {
    const invite = deals.invites.find((row) => row.rfqId === rfqId && row.supplierId === supplierId);
    const rfq = deals.rfqs.find((request) => request.id === rfqId);
    return invite && rfq ? [{ invite, rfq }] : [];
  });

  return (
    <>
      <PageHeader
        eyebrow="Seller workspace"
        title="Invitations"
        description="Review buyer requirements, respond to invitations, and prepare quotations for requests you can fulfil."
      />

      {application && application.status !== "verified" && rows.length > 0 && (
        <div className="mb-4"><Notice tone="warn">You can answer invitations once your supplier account is verified.</Notice></div>
      )}

      {rows.length ? (
        <section aria-label="Buyer invitations" className="overflow-hidden rounded-xl border bg-card">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-muted/30 px-4 py-4 sm:px-5">
            <h2 className="text-card-title">Buyer Requests</h2>
            <p className="text-meta text-muted-foreground">{qty(paged.total)} invitation{paged.total === 1 ? "" : "s"}</p>
          </div>
          <ul className="divide-y">
            {rows.map(({ invite, rfq }) => {
              const closed = rfq.status === "supplier_selected" || rfq.status === "cancelled";
              const canQuote = rfq.status === "invited" || rfq.status === "quoting";
              return (
                <li key={rfq.id} className="flex min-w-0 flex-col gap-4 p-4 sm:p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-meta font-medium text-muted-foreground">{rfq.ref}</p>
                      <h3 className="mt-2 break-words text-card-title">{rfq.product}</h3>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-meta text-muted-foreground">
                      <span>Invitation</span><StatusPill status={invite.status} />
                    </div>
                  </div>
                  <div className="grid gap-2 text-sm text-muted-foreground sm:grid-cols-3">
                    <p className="flex items-start gap-2"><Package aria-hidden className="mt-0.5 size-4 shrink-0" /><span>{qty(rfq.quantity)} {rfq.unit}</span></p>
                    <p className="flex items-start gap-2"><MapPin aria-hidden className="mt-0.5 size-4 shrink-0" /><span>{rfq.city}, {rfq.province}</span></p>
                    <p className="flex items-start gap-2"><CalendarDays aria-hidden className="mt-0.5 size-4 shrink-0" /><span>Buyer target: {date(rfq.requiredBy)}</span></p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-meta text-muted-foreground"><span>Request status</span><StatusPill status={rfq.status} /></div>
                  {closed && <p className="text-sm text-muted-foreground">This request is closed. Quotations can no longer be sent.</p>}
                  <div className="flex flex-wrap gap-2 border-t pt-3 [&_button]:min-h-11 [&_button]:px-4">
                    <Link href={`/supplier/rfqs/${rfq.id}`} className={buttonVariants({ variant: "outline", className: "min-h-11 gap-2 px-4" })}>
                      View request<ArrowRight aria-hidden className="size-4" />
                    </Link>
                    <InviteActions rfqId={rfq.id} status={invite.status} closed={closed} canRespond={application?.status === "verified"} />
                    {invite.status === "accepted" && canQuote && (
                      <Link href={`/supplier/rfqs/${rfq.id}/quote`} className={buttonVariants({ className: "min-h-11 gap-2 px-4" })}>
                        Prepare Quotation<ArrowRight aria-hidden className="size-4" />
                      </Link>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ) : (
        <EmptyState title="No buyer invitations yet">
          <Inbox aria-hidden className="size-8 text-primary" />
          <p>Keep your business capabilities up to date so matching requests can reach you.</p>
          <Link href="/supplier/profile" className={buttonVariants({ variant: "outline", className: "min-h-11 px-4" })}>Manage Business Profile</Link>
        </EmptyState>
      )}
      {paged.pages > 1 && <Pager data={paged} params={params} />}
    </>
  );
}
