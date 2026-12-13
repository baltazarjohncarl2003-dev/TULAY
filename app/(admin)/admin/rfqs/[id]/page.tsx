import { notFound } from "next/navigation";
import { PageHeader } from "@/components/common";
import { RfqDetail } from "@/components/rfq-detail";
import { canAdmin, requireRole } from "@/lib/auth";
import { categoryName } from "@/lib/categories";
import { listSuppliers } from "@/lib/data/catalog";
import { loadDeal, suggestSuppliers } from "@/lib/data/deals";
import { NeedsRole } from "../../orders/list-controls";
import { RfqQueueActions } from "../rfq-queue-actions";
import { SuggestedInvite } from "../suggested-invite";

export const metadata = { title: "RFQ Details" };

// Admins see every submitted RFQ; drafts stay with the buyer.
export default async function AdminRfqPage({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, suppliers, user] = await Promise.all([params, listSuppliers(), requireRole("admin")]);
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

  const invitedSupplierIds = deals.invites.filter((i) => i.rfqId === rfq.id).map((i) => i.supplierId);
  const canMatch = rfq.status === "matching" || rfq.status === "invited" || rfq.status === "quoting";
  const suggested = canMatch ? await suggestSuppliers(rfq.id) : [];

  return (
    <>
      <RfqDetail rfq={rfq} role="admin" deals={deals} />
      {/* Queue actions need the support role; others read the request only. */}
      {can && (
        <section className="mt-6 flex flex-col gap-3" aria-labelledby="queue-actions-heading">
          <h2 id="queue-actions-heading" className="text-heading tracking-tight">
            Queue Actions
          </h2>
          <div className="flex flex-wrap gap-2">
            <RfqQueueActions
              rfqId={rfq.id}
              rfqRef={rfq.ref}
              status={rfq.status}
              invitedSupplierIds={invitedSupplierIds}
              suppliers={suppliers}
              showView={false}
              can={can}
            />
          </div>
          {canMatch && (
            <div className="flex flex-col gap-2">
              <h3 className="text-sm font-semibold">Suggested Suppliers</h3>
              {suggested.length === 0 ? (
                <p className="text-sm text-muted-foreground">No suggestions.</p>
              ) : (
                <ul className="flex flex-col gap-2 text-sm">
                  {suggested.map(({ supplier, score }) => (
                    <li key={supplier.id} className="flex flex-wrap justify-between gap-2 rounded-lg border p-3">
                      <span className="font-medium">{supplier.businessName}</span>
                      <span className="flex flex-wrap items-center gap-2 text-muted-foreground">
                        {categoryName(supplier.categorySlug)} · {supplier.province} · Match score {score}
                        <SuggestedInvite
                          rfqId={rfq.id}
                          supplierId={supplier.id}
                          supplierName={supplier.businessName}
                          invited={invitedSupplierIds.includes(supplier.id)}
                        />
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </section>
      )}
    </>
  );
}
