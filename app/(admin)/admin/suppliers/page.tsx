import { EmptyState, Notice, PageHeader, StatusPill } from "@/components/common";
import { Card, CardAction, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { canAdmin, requireRole } from "@/lib/auth";
import { SUPPLIER_TABS, listSupplierApplications } from "@/lib/data/admin";
import { parseListParams } from "@/lib/data/admin-money";
import { date, qty, sentence } from "@/lib/format";
import { SUPPLIER_DOCUMENT_KINDS } from "@/lib/validation/forms";
import { NeedsRole, Pager } from "../orders/list-controls";
import { StatusTabs } from "./status-tabs";
import { SupplierReviewButtons } from "./supplier-review-buttons";

export const metadata = { title: "Supplier Reviews" };

const TABS = [
  { value: "", label: "Review Queue" },
  { value: "pending", label: "Pending" },
  { value: "under_review", label: "Under Review" },
  { value: "verified", label: "Verified" },
  { value: "rejected", label: "Rejected" },
  { value: "suspended", label: "Suspended" },
  { value: "restricted", label: "Restricted" },
  { value: "all", label: "All" },
];

export default async function AdminSuppliersPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requireRole("admin");
  const params = parseListParams(await searchParams, SUPPLIER_TABS);
  const result = await listSupplierApplications(params);
  const suppliers = result.rows;
  const canReview = canAdmin(user, "verifier");
  return (
    <>
      <PageHeader
        eyebrow="Trust operations"
        title="Supplier Reviews"
        description="Verify only companies that meet your documented onboarding requirements."
      />

      {!canReview && <NeedsRole role="verifier" />}
      <StatusTabs tabs={TABS} status={params.status} q={params.q} placeholder="Business or legal name" />

      <div className="mb-6">
        <Notice tone="warn">
          Verify only companies whose documents match their application. Document links expire after 5 minutes; reload the
          page for fresh links. Every decision is logged.
        </Notice>
      </div>

      {suppliers.length === 0 ? (
        <EmptyState title={params.q || params.status ? "No suppliers match these filters." : !canReview ? "Nothing to show." : "The review queue is empty."} />
      ) : (
        <div className="flex flex-col gap-4">
          {suppliers.map((s) => (
            <Card key={s.id}>
              <CardHeader>
                <CardTitle>{s.businessName}</CardTitle>
                <CardDescription>
                  {s.legalName} · {s.city}, {s.province}
                </CardDescription>
                <CardAction>
                  <StatusPill status={s.status} />
                </CardAction>
              </CardHeader>
              <CardContent className="flex flex-col gap-2 text-sm">
                <p>{s.description}</p>
                <p className="text-muted-foreground">
                  Category: {s.categoryName} · Minimum order (MOQ) {qty(s.moq)} · Lead {s.leadDays} days
                </p>
                <p className="text-muted-foreground">
                  {s.ownerEmail ? `Applicant: ${s.ownerName || s.ownerEmail} (${s.ownerEmail}) · ` : "Applicant details: super admins only · "}Submitted {date(s.submittedAt)}
                </p>
                {s.history.length > 0 && (
                  <div className="flex flex-col gap-1">
                    <h3 className="font-medium">Earlier Decisions</h3>
                    <ul className="flex flex-col gap-1 text-muted-foreground">
                      {s.history.map((h) => (
                        <li key={h.createdAt + h.toStatus}>
                          {date(h.createdAt)} · {sentence(h.toStatus)}: {h.reason}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                <div className="flex flex-col gap-1">
                  <h3 className="font-medium">Documents</h3>
                  {s.documents.length === 0 ? (
                    <p className="text-muted-foreground">No documents uploaded yet.</p>
                  ) : (
                    <ul className="flex flex-col gap-1">
                      {s.documents.map((d) => (
                        <li key={d.id}>
                          {SUPPLIER_DOCUMENT_KINDS[d.kind]}:{" "}
                          {d.url ? (
                            <a href={d.url} target="_blank" rel="noreferrer" className="text-primary underline">
                              {d.fileName}
                            </a>
                          ) : (
                            <span>{d.fileName} (verifier role needed to open)</span>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </CardContent>
              <CardFooter className="flex-wrap gap-2">
                {canReview && <SupplierReviewButtons supplierId={s.id} name={s.businessName} status={s.status} hasDocuments={s.documents.length > 0} />}
                {/* Only a verified store has a public page. */}
                {s.status === "verified" && (
                  <a href={`/suppliers/${s.id}`} target="_blank" rel="noopener" className="text-sm text-primary underline">
                    View Store<span className="sr-only"> (opens in a new tab)</span>
                  </a>
                )}
              </CardFooter>
            </Card>
          ))}
        </div>
      )}
      <Pager data={result} params={params} />
    </>
  );
}
