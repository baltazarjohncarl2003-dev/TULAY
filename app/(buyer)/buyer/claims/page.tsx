import Link from "next/link";
import { EmptyState, PageHeader, StatusPill } from "@/components/common";
import { buttonVariants } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CLAIM_TYPE_LABEL, claimStatusLabel } from "@/lib/claim-display";
import { listClaims } from "@/lib/data/claims";
import { date } from "@/lib/format";

export const metadata = { title: "Problems & Returns" };

export default async function BuyerClaimsPage() {
  const claims = await listClaims("buyer");

  return (
    <>
      <PageHeader
        eyebrow="Purchases"
        title="Problems & Returns"
        description="Damaged, wrong or missing items, returns and print defects you reported on your purchases."
      />

      {claims.length ? (
        <div className="overflow-x-auto rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Ref</TableHead>
                <TableHead>Purchase</TableHead>
                <TableHead>Supplier</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Opened</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {claims.map((c) => (
                <TableRow key={c.id}>
                  <TableCell className="font-semibold">
                    <Link href={`/buyer/claims/${c.id}`} className="underline-offset-4 hover:underline">
                      {c.ref}
                    </Link>
                  </TableCell>
                  <TableCell>
                    <Link href={`/buyer/orders/${c.orderId}`} className="underline-offset-4 hover:underline">
                      {c.orderRef}
                    </Link>
                  </TableCell>
                  <TableCell>{c.supplierName}</TableCell>
                  <TableCell>{CLAIM_TYPE_LABEL[c.type]}</TableCell>
                  <TableCell>
                    <StatusPill status={c.status} label={claimStatusLabel(c.status)} />
                  </TableCell>
                  <TableCell>{date(c.createdAt)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      ) : (
        <EmptyState title="No problem reports yet">
          <p>To report a problem, open the purchase and use Report a Problem after delivery.</p>
          <Link href="/buyer/orders" className={buttonVariants({ variant: "outline" })}>
            My Purchases
          </Link>
        </EmptyState>
      )}
    </>
  );
}
