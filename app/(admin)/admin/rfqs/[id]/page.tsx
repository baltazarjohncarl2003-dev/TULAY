import { notFound } from "next/navigation";
import { PageHeader } from "@/components/common";
import { RfqDetail } from "@/components/rfq-detail";
import { canAdmin, requireRole } from "@/lib/auth";
import { loadDeal } from "@/lib/data/deals";
import { NeedsRole } from "../../orders/list-controls";
import { RfqQueueActions } from "../rfq-queue-actions";

export const metadata = { title: "Quote Request" };

// Admins see every submitted RFQ; drafts stay with the buyer.
export default async function AdminRfqPage({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, user] = await Promise.all([params, requireRole("admin")]);
  const deals = await loadDeal(id);
  const can = canAdmin(user, "support");
  const rfq = deals.rfqs.find((r) => r.id === id && r.status !== "draft");
  if (!rfq) {
    // Without the support role the database may hide a real request; say so instead of "not found".
    if (!can) {
      return (
        <>
          <PageHeader eyebrow="Sourcing operations" title="Quote Request" />
          <NeedsRole role="support" />
        </>
      );
    }
    notFound();
  }

  return (
    <>
      <RfqDetail rfq={rfq} role="admin" deals={deals} />
      {/* Queue actions need the support role; others read the request only. */}
      {can && (
        <section className="mt-6 flex flex-col gap-3" aria-labelledby="queue-actions-heading">
          <h2 id="queue-actions-heading" className="text-heading tracking-tight">
            Request Actions
          </h2>
          <div className="flex flex-wrap gap-2">
            <RfqQueueActions
              rfqId={rfq.id}
              rfqRef={rfq.ref}
              status={rfq.status}
              showView={false}
              can={can}
            />
          </div>
        </section>
      )}
    </>
  );
}
