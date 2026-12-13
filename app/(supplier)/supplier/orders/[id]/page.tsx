import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { paymentSummary, splitBalanceDue } from "@/lib/order-display";
import { requireVerifiedSeller } from "@/lib/auth";
import { notFound } from "next/navigation";
import { RequestBalanceButton } from "@/components/balance-actions";
import { Notice, PageHeader, Row, StatusPill } from "@/components/common";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { manualRefundsByOrder } from "@/lib/data/claims";
import { getOrder, rfqForSelection, payoutDelayDays, signedOrderFileUrls } from "@/lib/data/orders";
import { orderPayableNets, payoutEligibleAt, payoutsForOrder, youReceive } from "@/lib/data/payouts";
import { date, label, php, qty } from "@/lib/format";
import { getCourier } from "@/lib/shipping";
import { FulfilmentActions, HandoverCard } from "./fulfilment-actions";
import { ProofUpload } from "./proof-upload";

export const metadata = { title: "Sales order" };

// The courier that can book from BUYSON. The fake one throws in production; the page must still render there.
function bookableCourier() {
  try {
    return getCourier().name;
  } catch {
    return null;
  }
}

export default async function SupplierOrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id: supplierId } = await requireVerifiedSeller();
  const { id } = await params;
  const order = await getOrder(id);
  // One account buys and sells: its own purchases must not open in the supplier view.
  if (!order || !supplierId || order.supplierId !== supplierId) notFound();

  // Buyer contact stays on the server; the client component gets the order without it.
  const { buyer, ...orderForClient } = order;
  const refunded = order.refunds.filter((r) => r.status === "succeeded").reduce((sum, r) => sum + r.amountCentavos, 0);
  const db = await createClient();
  const [manual, nets, payouts, delay, urls, rfq, chat] = await Promise.all([
    manualRefundsByOrder(),
    orderPayableNets(supplierId),
    payoutsForOrder(order.id),
    payoutDelayDays(),
    signedOrderFileUrls([...order.artwork.map((a) => a.storagePath), ...order.proofs.map((p) => p.storagePath)]),
    order.selectionId ? rfqForSelection(order.selectionId) : null,
    db.from("direct_conversations").select("id").eq("buyer_id", order.buyerId).eq("supplier_id", supplierId).maybeSingle(),
  ]);
  const chatId = rfq ? rfq.id + ":" + supplierId : chat.data?.id;
  const manualRefunded = manual[order.id] ?? 0;
  const receive = youReceive(order, manualRefunded, nets[order.id]);
  const eligibleAt = payoutEligibleAt(order, delay);
  const balance = order.totalCentavos - order.paidOnlineCentavos;
  const balanceUnpaid = splitBalanceDue(order);
  const readyForHandover = order.status === "in_production" || (order.status === "paid" && !order.custom);
  const latestProof = order.proofs.at(-1);
  const canSendProof =
    (order.status === "paid" || order.status === "confirmed") && !order.proofApprovedAt && latestProof?.status !== "sent";
  const addressLine = order.shipTo
    ? [order.shipTo.recipient, order.shipTo.phone, order.shipTo.line1, order.shipTo.line2, order.shipTo.barangay, order.shipTo.city, order.shipTo.province, order.shipTo.postalCode]
        .filter(Boolean)
        .join(", ")
    : "Buyer picks up";

  return (
    <>
      <PageHeader
        eyebrow="Sales order"
        title={order.ref}
        description={paymentSummary(order)}
        actions={<StatusPill status={order.status} />}
      />

      <nav aria-label="Sales order actions" className="mb-4 flex flex-wrap gap-x-5 text-sm font-medium text-primary [&_a]:py-3 [&_a]:underline">
        <Link href="/supplier/orders">Sales orders</Link>
        {chatId && <Link href={`/supplier/messages?c=${chatId}`}>Message buyer</Link>}
      </nav>

      {balanceUnpaid && (
        <div className="mb-6 flex flex-col gap-3">
          <Notice tone="warn">
            Balance unpaid: {php(balance)}. The order can ship once the buyer pays it.
          </Notice>
          <RequestBalanceButton orderId={order.id} />
        </div>
      )}

      <div className="mb-6 grid items-start gap-4 lg:grid-cols-2">
        <section className="rounded-lg border bg-card p-4">
          <h2 className="mb-2 font-semibold">Buyer</h2>
          {buyer ? (
            <>
              <Row k="Name" v={buyer.name} />
              <Row k="Business" v={buyer.businessName} />
              <Row k="Email" v={buyer.email} />
              <Row k="Phone" v={buyer.phone} />
            </>
          ) : (
            <p className="text-sm text-muted-foreground">Buyer details are not available.</p>
          )}
        </section>

        <section className="rounded-lg border bg-card p-4">
          <h2 className="mb-2 font-semibold">Totals</h2>
          <Row k="Order total" v={php(order.totalCentavos)} />
          <Row k="Paid online" v={php(order.paidOnlineCentavos)} />
          {order.paidAt && <Row k="First payment" v={date(order.paidAt)} />}
          {balanceUnpaid && <Row k="Remaining balance" v={php(balance)} />}
          <Row
            k="BUYSON commission"
            v={order.commissionCentavos === 0 ? "0% during testing" : php(order.commissionCentavos)}
          />
          <Row k="Payment gateway fee (paid by you)" v={php(order.gatewayFeeCentavos)} />
          <Row k="Refunds paid online" v={php(refunded)} />
          {manualRefunded > 0 && <Row k="Paid back directly (COD)" v={php(manualRefunded)} />}
          <div className="mt-2 border-t pt-2">
            <Row k="You receive" v={receive === null ? "—" : php(receive)} />
          </div>
          <div className="mt-2 border-t pt-2">
            <Row k="Delivered" v={date(order.deliveredAt)} />
            <Row k="Payout eligible from" v={eligibleAt ? date(eligibleAt) : "After delivery"} />
            {payouts.length ? (
              payouts.map((p) => (
                <Row key={p.ref} k={p.ref} v={`${php(p.amountCentavos)} · ${label(p.status)}${p.releasedAt ? ` ${date(p.releasedAt)}` : ""}`} />
              ))
            ) : (
              <Row k="Payout" v="Not scheduled yet" />
            )}
          </div>
        </section>
      </div>

      <section className="mb-6 rounded-lg border bg-card p-4">
        <h2 className="mb-2 font-semibold">Delivery</h2>
        <Row k="Mode" v={label(order.fulfilmentMode)} />
        <Row k="Deliver to" v={addressLine} />
        {order.paymentOption === "cod" && (
          <>
            <Row k="Collect on delivery" v={php(order.totalCentavos - order.paidOnlineCentavos)} />
            <p className="text-xs text-muted-foreground">The courier collects this and remits it to you.</p>
          </>
        )}
        {order.shippingDueCentavos > 0 && (
          <div className="mt-3">
            <Notice tone="warn">
              Waiting for the buyer to pay {php(order.shippingDueCentavos)} more for delivery. You can book once they pay, or check the price again.
            </Notice>
          </div>
        )}
        {order.courierBookingClaimedAt && !order.shipment && (
          <div className="mt-3">
            <Notice tone="warn">A Lalamove booking is being checked by BUYSON support. Do not book again.</Notice>
          </div>
        )}
        <div className="mt-4">
          {!(readyForHandover && (balanceUnpaid || order.courierBookingClaimedAt)) && (
            <FulfilmentActions order={orderForClient} bookWith={order.fulfilmentMode === "courier" ? bookableCourier() : null} />
          )}
        </div>
      </section>

      {order.fulfilmentMode === "courier" && !["delivered", "completed", "cancelled"].includes(order.status) && (
        <HandoverCard order={orderForClient} />
      )}

      {order.custom && (
        <>
          <h2 className="mb-3 text-lg font-semibold">Artwork and proofs</h2>
          <div className="mb-6 grid gap-4 lg:grid-cols-2">
            <section className="rounded-lg border bg-card p-4">
              <h3 className="mb-2 font-semibold">Artwork</h3>
              {order.artwork.length ? (
                <ul className="flex flex-col divide-y text-sm">
                  {order.artwork.map((a) => (
                    <li key={a.id} className="flex flex-col gap-0.5 py-2">
                      {urls[a.storagePath] ? (
                        <a href={urls[a.storagePath]} target="_blank" rel="noopener noreferrer" className="font-medium text-primary underline">
                          {a.fileName}
                        </a>
                      ) : (
                        <span className="font-medium">{a.fileName}</span>
                      )}
                      {a.note && <span className="text-muted-foreground">{a.note}</span>}
                      <span className="text-xs text-muted-foreground">{date(a.createdAt)}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground">The buyer has not uploaded artwork yet.</p>
              )}
            </section>

            <section className="rounded-lg border bg-card p-4">
              <h3 className="mb-2 font-semibold">Proofs</h3>
              {order.proofs.length ? (
                <ul className="flex flex-col divide-y text-sm">
                  {order.proofs.map((p) => (
                    <li key={p.id} className="flex flex-col gap-1 py-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <strong>Proof v{p.version}</strong>
                        <StatusPill status={p.status} />
                        <span className="text-xs text-muted-foreground">{date(p.createdAt)}</span>
                      </div>
                      {urls[p.storagePath] && (
                        <a href={urls[p.storagePath]} target="_blank" rel="noopener noreferrer" className="text-primary underline">
                          Open proof
                        </a>
                      )}
                      {p.note && <span>Your note: {p.note}</span>}
                      {p.responseNote && <span className="text-muted-foreground">Buyer response: {p.responseNote}</span>}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground">No proof sent yet.</p>
              )}
              <div className="mt-4">
                {canSendProof && !order.artwork.length ? (
                  <p className="text-sm">Waiting for the buyer&apos;s artwork</p>
                ) : canSendProof ? (
                  <ProofUpload orderId={order.id} />
                ) : order.proofApprovedAt ? (
                  <p className="text-sm">Proof approved</p>
                ) : latestProof?.status === "sent" ? (
                  <p className="text-sm">Waiting for the buyer to review proof v{latestProof.version}</p>
                ) : null}
              </div>
            </section>
          </div>
        </>
      )}

      <h2 className="mb-3 text-lg font-semibold">Items</h2>
      <div className="mb-6 overflow-x-auto rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Item</TableHead>
              <TableHead>Option</TableHead>
              <TableHead>Quantity</TableHead>
              <TableHead>Unit price</TableHead>
              <TableHead>Line total</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {order.items.map((i) => (
              <TableRow key={i.id}>
                <TableCell className="font-medium">{i.title}</TableCell>
                <TableCell>{i.variantName || "—"}</TableCell>
                <TableCell>
                  {qty(i.quantity)} {i.unit}
                </TableCell>
                <TableCell>{php(i.unitPriceCentavos)}</TableCell>
                <TableCell>{php(i.lineTotalCentavos)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {order.shipment && (
        <>
          <h2 className="mb-3 text-lg font-semibold">Tracking</h2>
          <div className="mb-4 flex flex-col divide-y rounded-lg border bg-card px-4 text-sm">
            <Row k="Carrier" v={order.shipment.carrier} />
            <Row k="Tracking ref" v={order.shipment.trackingRef} />
            <Row k="Status" v={<StatusPill status={order.shipment.status} />} />
            {order.shipment.priceCentavos !== null && <Row k="Courier price" v={php(order.shipment.priceCentavos)} />}
            {order.shipment.shareLink && (
              <Row
                k="Live tracking"
                v={
                  <a href={order.shipment.shareLink} target="_blank" rel="noopener noreferrer" className="text-primary underline">
                    Track on Lalamove
                  </a>
                }
              />
            )}
          </div>
          {order.shipment.events.length ? (
            <ol className="mb-6 flex flex-col gap-3">
              {order.shipment.events.map((e, i) => (
                <li key={`${e.occurredAt}-${i}`} className="flex flex-col gap-1 border-l-2 pl-3 text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusPill status={e.status} />
                    <span className="text-muted-foreground">{date(e.occurredAt)}</span>
                  </div>
                  {e.note && <p className="text-muted-foreground">{e.note}</p>}
                </li>
              ))}
            </ol>
          ) : (
            <p className="mb-6 text-sm text-muted-foreground">No tracking updates yet.</p>
          )}
        </>
      )}

      <h2 className="mb-3 text-lg font-semibold">Status</h2>
      {order.history.length ? (
        <ol className="flex flex-col gap-3">
          {order.history.map((h, i) => (
            <li key={`${h.createdAt}-${i}`} className="flex flex-col gap-1 border-l-2 pl-3 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <StatusPill status={h.toStatus} />
                <span className="text-muted-foreground">{date(h.createdAt)}</span>
              </div>
              {h.reason && <p className="text-muted-foreground">{h.reason}</p>}
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-sm text-muted-foreground">No status changes yet.</p>
      )}
    </>
  );
}
