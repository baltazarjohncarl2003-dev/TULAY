import Link from "next/link";
import { connection } from "next/server";
import { Check, TriangleAlert } from "lucide-react";
import { EmptyState, Notice, PageHeader, Row, StatusPill } from "@/components/common";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { listMyProducts } from "@/lib/data/catalog";
import { listClaims } from "@/lib/data/claims";
import { loadDashboardDeals } from "@/lib/data/deals";
import { listMyNotifications } from "@/lib/data/notifications";
import { listOpenOrders, listPayouts } from "@/lib/data/orders";
import { getNumberSettings } from "@/lib/data/settings";
import { getMyApplication, getMyNinjaVan, nextStep } from "@/lib/data/supplier";
import { date, dateTime, php, qty, unitWord } from "@/lib/format";
import {
  REQUIRED_DOCUMENTS,
  businessDaysBetween,
  missingDocuments,
  profileCompleteness,
} from "@/lib/supplier-stats";
import { latestQuotesOf } from "@/lib/quotes";
import { sellerGate } from "@/lib/seller-status";
import { SUPPLIER_DOCUMENT_KINDS } from "@/lib/validation/forms";

const LISTING_STATUSES = [
  { status: "approved", label: "Approved products" },
  { status: "pending", label: "Products pending review" },
  { status: "rejected", label: "Products not approved" },
] as const;

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export async function SupplierDashboard() {
  await connection();
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Manila" });
  const [deals, mine, orders, claims, payouts, notifications, app, replyHours, courier] = await Promise.all([
    loadDashboardDeals(),
    listMyProducts(),
    listOpenOrders("supplier"),
    listClaims("supplier"),
    listPayouts(),
    listMyNotifications("supplier", 5),
    getMyApplication(),
    // Admin setting; until it exists no reply-time warning is shown (nothing is hardcoded).
    getNumberSettings(["invite_reply_hours"]).then(
      (s) => s.invite_reply_hours,
      () => null,
    ),
    getMyNinjaVan(),
  ]);
  const supplierId = deals.viewer.supplierId;
  const gate = sellerGate(app?.status ?? "none");

  const missing = missingDocuments(app?.documents.map((d) => d.kind) ?? []);
  const completeness = profileCompleteness(app);
  const reason = app?.history[0]?.reason;
  const showReason = app && ["rejected", "suspended", "restricted"].includes(app.status) && reason;

  const invites = deals.invites
    .filter((i) => i.supplierId === supplierId && i.status === "invited")
    .flatMap((i) => {
      const rfq = deals.rfqs.find((r) => r.id === i.rfqId && (r.status === "invited" || r.status === "quoting"));
      // Counted from the day the invitation was sent, not the RFQ's draft date.
      return rfq ? [{ rfq, waiting: businessDaysBetween((i.createdAt ?? rfq.createdAt).slice(0, 10), today) }] : [];
    });

  const toAct = orders.filter((o) => nextStep(o)?.action);
  const proofsToSend = toAct.filter((o) => nextStep(o)?.label.includes("proof"));
  const openClaims = claims.filter((c) => ["open", "awaiting_return", "refund_pending", "replacement_pending"].includes(c.status));
  const outOfStock = mine.products.filter((p) => p.status === "approved" && p.stock === 0);
  const rejected = mine.products.filter((p) => p.status === "rejected");
  const scheduledTotal = payouts.filter((p) => p.status === "scheduled").reduce((sum, p) => sum + p.amount_centavos, 0);

  // RFQ status, not selections: RLS hides a competitor's selection from this supplier.
  const latest = deals.rfqs.filter((r) => r.status === "quoting").flatMap((r) =>
    latestQuotesOf(deals.quotes, r.id)
      .filter((q) => q.supplierId === supplierId)
      .map((quote) => ({ rfq: r, quote })),
  );
  const awaiting = latest.filter(({ quote }) => quote.validUntil >= today);
  const expired = latest.filter(({ quote }) => quote.validUntil < today);
  // "Expiring soon" = the quote's last valid day, so no window is hardcoded.
  const renew = [...expired, ...awaiting.filter(({ quote }) => quote.validUntil === today)];

  // Only a counter with a matching filtered list links to it (F-SEL-034); the others name the list they are in.
  const tasks = [
    {
      // Pending suppliers cannot ship yet, so only a verified one is asked for a pickup address.
      count: app?.status === "verified" && !courier.pickup ? 1 : 0,
      text: "Set your pickup address. Couriers collect your orders from this address.",
      link: { href: "/supplier/profile", label: "Store Profile" },
    },
    {
      count: toAct.length,
      text:
        `${plural(toAct.length, "sales order needs", "sales orders need")} your next step` +
        (proofsToSend.length ? `, including ${plural(proofsToSend.length, "proof", "proofs")} to send` : ""),
      link: { href: "/supplier/orders?view=action", label: "Sales Orders: Needs Action" },
    },
    {
      count: openClaims.length,
      text: `${plural(openClaims.length, "problem report is", "problem reports are")} open`,
      link: { href: "/supplier/claims", label: "Problems & Returns" },
    },
    {
      count: outOfStock.length,
      text: `${plural(outOfStock.length, "approved product is", "approved products are")} out of stock`,
      link: { href: "/supplier/products", label: "Products" },
    },
    {
      count: rejected.length,
      text: `${plural(rejected.length, "product was", "products were")} not approved`,
      link: { href: "/supplier/products", label: "Products" },
    },
  ].filter((t) => t.count > 0);
  const nothingToDo = !tasks.length && !invites.length && !renew.length;

  const figures = [
    { label: "Open sales orders", value: qty(orders.length), note: "Not yet delivered or cancelled, as of now" },
    { label: "Scheduled payouts", value: php(scheduledTotal), note: "Scheduled, not yet released, as of now" },
    { label: "Quotes awaiting buyers", value: qty(awaiting.length), note: "Still valid, on open quote requests" },
    ...LISTING_STATUSES.map(({ status, label }) => ({
      label,
      value: qty(mine.products.filter((p) => p.status === status).length),
      note: "As of now",
    })),
  ];

  return (
    <>
      <PageHeader
        title="Overview"
        description={app?.businessName}
        actions={
          <Link href="/supplier/profile" className={buttonVariants({ variant: "outline", size: "sm" })}>
            Store Profile
          </Link>
        }
      />

      <div className="flex flex-col gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Needs Your Attention</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {nothingToDo && <p className="text-sm text-muted-foreground">Nothing needs your attention right now.</p>}

            {tasks.length > 0 && (
              <ul className="flex flex-col divide-y">
                {tasks.map((t) => (
                  <li key={t.text} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                    <span>{t.text}</span>
                    <Link href={t.link.href} className="text-primary underline">
                      {t.link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            )}

            {invites.length > 0 && (
              <section className="flex flex-col gap-1">
                <h3 className="text-sm font-medium">Invitations Not Answered</h3>
                <ul className="flex flex-col divide-y">
                  {invites.map(({ rfq, waiting }) => (
                    <li key={rfq.id} className="flex flex-col gap-1 py-3 text-sm">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span>
                          <strong className="font-medium">{rfq.ref}</strong> · {rfq.product} · {qty(rfq.quantity)}{" "}
                          {unitWord(rfq.quantity, rfq.unit)}
                        </span>
                        {/* A seller who cannot quote yet opens the request instead of a form that would fail. */}
                        <Link
                          href={gate ? `/supplier/rfqs/${rfq.id}` : `/supplier/rfqs/${rfq.id}/quote`}
                          className={buttonVariants({ variant: "outline", size: "sm" })}
                        >
                          {gate ? "View Quote Request" : "Start a Quote"}
                        </Link>
                      </div>
                      <span className="text-muted-foreground">
                        Waiting {waiting} business day{waiting === 1 ? "" : "s"}
                      </span>
                      {replyHours !== null && waiting >= 1 && (
                        <span className="flex items-center gap-2 font-medium text-amber-800 dark:text-amber-300">
                          <TriangleAlert aria-hidden className="size-4" />
                          Reply within {replyHours} business hours to keep receiving leads
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {renew.length > 0 && (
              <section className="flex flex-col gap-1">
                <h3 className="text-sm font-medium">Quotes to Renew</h3>
                <ul className="flex flex-col divide-y">
                  {renew.map(({ rfq, quote }) => (
                    <li key={quote.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                      <span className="flex flex-wrap items-center gap-1">
                        <strong className="font-medium">{quote.ref}</strong> on {rfq.ref} ·{" "}
                        {quote.validUntil < today ? (
                          <>
                            <StatusPill status="expired" label="Expired" /> since {date(quote.validUntil)}
                          </>
                        ) : (
                          "last valid day is today"
                        )}
                      </span>
                      <Link href={`/supplier/rfqs/${rfq.id}/quote`} className={buttonVariants({ variant: "outline", size: "sm" })}>
                        Revise Quote
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </CardContent>
        </Card>

        {gate && (
          <Card className={app ? undefined : "border-primary"}>
            <CardHeader>
              <CardTitle className="flex flex-wrap items-center gap-2">
                Application Status {app && <StatusPill status={app.status} />}
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              <Notice tone={app ? "warn" : "info"}>
                <strong className="font-medium">{gate.title}.</strong> {gate.text}
              </Notice>
              <div>
                <Link href={gate.action.href} className={buttonVariants({ size: "sm" })}>
                  {gate.action.label}
                </Link>
              </div>
              {app && (
                <>
                  <Row k="Submitted" v={date(app.submittedAt)} />
                  {showReason && <Notice tone="warn">Reason: {reason}</Notice>}
                  <h3 className="pt-1 text-sm font-medium">Documents</h3>
                  <ul className="flex flex-col divide-y">
                    {REQUIRED_DOCUMENTS.map((kind) => {
                      const isMissing = missing.includes(kind);
                      return (
                        <li key={kind} className="flex items-center justify-between gap-2 py-2 text-sm">
                          <span>{SUPPLIER_DOCUMENT_KINDS[kind]}</span>
                          {isMissing ? (
                            <span className="flex items-center gap-2 font-medium text-amber-800 dark:text-amber-300">
                              <TriangleAlert aria-hidden className="size-4" /> Missing
                              {/* Store Profile accepts uploads only while pending or rejected (F-SEL-011). */}
                              {(app.status === "pending" || app.status === "rejected") && (
                                <Link href="/supplier/profile" className="text-primary underline">
                                  Upload
                                </Link>
                              )}
                            </span>
                          ) : (
                            <span className="flex items-center gap-1 font-medium text-success">
                              <Check aria-hidden className="size-4" /> Uploaded
                            </span>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </>
              )}
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader>
            <CardTitle>Store Figures</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {figures.map((f) => (
                <div key={f.label} className="flex flex-col rounded-lg border p-3">
                  <dt className="order-2 text-sm">{f.label}</dt>
                  <dd className="order-1 text-2xl font-bold">{f.value}</dd>
                  <dd className="order-3 text-xs text-muted-foreground">{f.note}</dd>
                </div>
              ))}
            </dl>
            <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
              <Link href="/supplier/orders" className="text-primary underline">
                Sales Orders
              </Link>
              <Link href="/supplier/payouts" className="text-primary underline">
                Payouts
              </Link>
              <Link href="/supplier/quotes" className="text-primary underline">
                Quotes Sent
              </Link>
              <Link href="/supplier/products" className="text-primary underline">
                Products
              </Link>
            </p>
          </CardContent>
        </Card>

        {awaiting.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle>Quotes Awaiting Buyers</CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="flex flex-col divide-y">
                {awaiting.map(({ rfq, quote }) => (
                  <li key={quote.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                    <span>
                      <strong className="font-medium">{quote.ref}</strong> · Revision {quote.revision} ·{" "}
                      {php(quote.unitPriceCentavos)} / {unitWord(1, rfq.unit)} · valid until {date(quote.validUntil)}
                    </span>
                    <Link href={`/supplier/rfqs/${rfq.id}`} className={buttonVariants({ variant: "outline", size: "sm" })}>
                      View Quote Request
                    </Link>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader>
            <CardTitle>Recent Notifications</CardTitle>
          </CardHeader>
          <CardContent>
            {notifications.length ? (
              <ul className="flex flex-col divide-y">
                {notifications.map((n) => (
                  <li key={n.id} className="flex flex-col gap-0.5 py-2 text-sm">
                    <span className="font-medium">
                      {!n.readAt && <span className="mr-2 rounded-full bg-primary px-2 py-0.5 text-xs text-primary-foreground">New</span>}
                      {n.link.startsWith("/") && !n.link.startsWith("//") ? (
                        <Link href={n.link} className="underline-offset-4 hover:underline">
                          {n.title}
                        </Link>
                      ) : (
                        n.title
                      )}
                    </span>
                    <span className="text-muted-foreground">{n.body}</span>
                    <span className="text-xs text-muted-foreground">{dateTime(n.createdAt)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState title="No notifications yet." />
            )}
            <Link href="/supplier/notifications" className="mt-3 inline-block text-sm text-primary underline">
              All Notifications
            </Link>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Store Profile Completeness</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <label htmlFor="profile-progress" className="text-sm font-medium">
              {completeness.done} of {completeness.total} complete
            </label>
            <progress id="profile-progress" className="w-full" value={completeness.done} max={completeness.total} />
            <ul className="flex flex-col gap-1 text-sm">
              {completeness.items.map((i) => (
                <li key={i.label} className="flex items-center gap-2">
                  {i.done ? (
                    <Check aria-hidden className="size-4 text-success" />
                  ) : (
                    <span aria-hidden className="size-4 text-center text-muted-foreground">
                      ○
                    </span>
                  )}
                  <span>
                    {i.label}
                    <span className="sr-only">{i.done ? " (done)" : " (not done)"}</span>
                  </span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
