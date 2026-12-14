import { Fragment } from "react";
import Link from "next/link";
import { EmptyState, Notice, PageHeader, StatusPill } from "@/components/common";
import { SellerGateNotice } from "@/components/seller-gate-notice";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { listPayouts, myPayableBalance, payoutDelayDays } from "@/lib/data/orders";
import { date, php } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Payouts" };

/**
 * Order ids for the payout table's links (listPayouts returns only the order ref). RLS: the seller's own orders.
 * shortcut: one extra read with every ref in the URL; add order_id to listPayouts' select instead when lib/data is next touched.
 */
async function orderIdsByRef(refs: string[]): Promise<Map<string, string>> {
  if (!refs.length) return new Map();
  const supabase = await createClient();
  const { data, error } = await supabase.from("orders").select("id, ref").in("ref", refs);
  if (error) throw new Error(error.message);
  return new Map(data.map((o) => [o.ref, o.id]));
}

export default async function SupplierPayoutsPage() {
  const [payouts, balance, delay] = await Promise.all([listPayouts(), myPayableBalance(), payoutDelayDays()]);
  const refs = [...new Set(payouts.flatMap((p) => p.payout_items.flatMap((i) => (i.orders?.ref ? [i.orders.ref] : []))))];
  const orderIds = await orderIdsByRef(refs);

  return (
    <>
      <PageHeader
        eyebrow="Finance"
        title="Payouts"
        description="Payouts scheduled for your business and the payouts released to you."
      />
      <SellerGateNotice />

      <section className="mb-8 flex flex-col gap-3 rounded-lg border bg-card p-4">
        <h2 className="text-sm text-muted-foreground">Not yet paid out to you</h2>
        {balance < 0 ? (
          <Notice tone="warn">You owe {php(Math.abs(balance))}; it will be deducted from your next payout.</Notice>
        ) : (
          <p className="text-2xl font-semibold">{php(balance)}</p>
        )}
        <p className="text-sm text-muted-foreground">
          What buyers paid online for your orders, after fees, refunds and courier costs, that has not been released to you yet. It
          includes orders not yet delivered and payouts already scheduled.
        </p>
        <p className="text-sm text-muted-foreground">
          Payouts are released {delay} days after delivery. Later valid claims are deducted from the next payout.
        </p>
      </section>

      <h2 className="mb-3 text-lg font-semibold">Payouts</h2>
      {payouts.length ? (
        <div className="overflow-x-auto rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Ref</TableHead>
                <TableHead>Amount</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Scheduled</TableHead>
                <TableHead>Released</TableHead>
                <TableHead>Orders</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {payouts.map((p) => (
                <TableRow key={p.id}>
                  <TableCell className="font-medium">{p.ref}</TableCell>
                  <TableCell>{php(p.amount_centavos)}</TableCell>
                  <TableCell>
                    <StatusPill status={p.status} />
                  </TableCell>
                  <TableCell>{date(p.scheduled_at)}</TableCell>
                  <TableCell>{date(p.released_at)}</TableCell>
                  <TableCell>
                    {p.payout_items.length
                      ? p.payout_items.map((i, n) => {
                          const ref = i.orders?.ref;
                          const id = ref ? orderIds.get(ref) : undefined;
                          return (
                            <Fragment key={n}>
                              {n > 0 && ", "}
                              {ref && id ? (
                                <Link href={`/supplier/orders/${id}`} className="text-primary underline">
                                  {ref}
                                </Link>
                              ) : (
                                (ref ?? "—")
                              )}
                            </Fragment>
                          );
                        })
                      : "—"}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      ) : (
        <EmptyState title="No payouts yet." />
      )}
    </>
  );
}
