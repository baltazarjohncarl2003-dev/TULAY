import Link from "next/link";
import { redirect } from "next/navigation";
import { EmptyState, Notice, PageHeader, StatusPill } from "@/components/common";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { getSessionUser } from "@/lib/auth";
import { CLAIM_TYPE_LABEL, claimStatusLabel } from "@/lib/claim-display";
import { claimSettings, listClaims } from "@/lib/data/claims";
import { date } from "@/lib/format";
import { sellerGate } from "@/lib/seller-status";
import { createClient } from "@/lib/supabase/server";
import { RestockingFee } from "./restocking-fee";

export const metadata = { title: "Problems & Returns" };

/** Basis points as a percent text with integer math only ("250" -> "2.5"). */
function percentText(bps: number): string {
  const whole = Math.trunc(bps / 100);
  const frac = bps % 100;
  if (frac === 0) return String(whole);
  return frac % 10 === 0 ? `${whole}.${frac / 10}` : `${whole}.${String(frac).padStart(2, "0")}`;
}

export default async function SupplierClaimsPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  const supabase = await createClient();
  const [claims, settings, { data: supplier, error }] = await Promise.all([
    listClaims("supplier"),
    claimSettings(),
    user.supplier
      ? supabase.from("suppliers").select("restocking_fee_bps").eq("id", user.supplier.id).maybeSingle()
      : { data: null, error: null },
  ]);
  if (error) throw new Error(error.message);
  const gate = sellerGate(user.supplier?.status ?? "none");
  const capBps = settings.restockingFeeMaxBps;

  return (
    <>
      <PageHeader
        eyebrow="Sales Orders"
        title="Problems & Returns"
        description="Problems buyers report on your orders. Answer each open report within the response time shown."
      />

      {gate ? (
        <div className="mb-6">
          <Notice tone="warn">
            <div className="flex flex-col items-start gap-2">
              <p>
                <strong>{gate.title}.</strong> {gate.text}
              </p>
              <Link href={gate.action.href} className={buttonVariants({ size: "sm" })}>
                {gate.action.label}
              </Link>
            </div>
          </Notice>
        </div>
      ) : (
        <Card className="mb-6">
          <CardHeader>
            <CardTitle>Restocking Fee</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            {capBps === 0 ? (
              <p className="text-sm text-muted-foreground">Restocking fees are off on BUYSON for now.</p>
            ) : (
              <>
                <p className="text-sm text-muted-foreground">
                  {`Charged only on change-of-mind returns. BUYSON's cap is ${percentText(capBps)}%.`}
                </p>
                <RestockingFee currentBps={supplier?.restocking_fee_bps ?? 0} capBps={capBps} />
              </>
            )}
          </CardContent>
        </Card>
      )}

      {claims.length ? (
        <div className="overflow-x-auto rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Report</TableHead>
                <TableHead>Order</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Opened</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {claims.map((c) => (
                <TableRow key={c.id}>
                  <TableCell className="font-medium">
                    <Link href={`/supplier/claims/${c.id}`} className="text-primary underline">
                      {c.ref}
                    </Link>
                  </TableCell>
                  <TableCell>
                    <Link href={`/supplier/orders/${c.orderId}`} className="text-primary underline">
                      {c.orderRef}
                    </Link>
                  </TableCell>
                  <TableCell>{CLAIM_TYPE_LABEL[c.type]}</TableCell>
                  <TableCell>
                    <div className="flex flex-col items-start gap-1">
                      <StatusPill status={c.status} label={claimStatusLabel(c.status)} />
                      {c.status === "open" && (
                        <span className="text-xs text-muted-foreground">Answer within {settings.responseDays} days</span>
                      )}
                    </div>
                  </TableCell>
                  <TableCell>{date(c.createdAt)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      ) : (
        <EmptyState title="No problem reports yet">When a buyer reports a problem with one of your orders, it appears here.</EmptyState>
      )}
    </>
  );
}
