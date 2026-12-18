import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import Loading from "@/app/(buyer)/buyer/loading";
import { EmptyState, Notice, PageHeader, StatusPill } from "@/components/common";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { buyerActions, buyerStats } from "@/lib/buyer-stats";
import { RFQ_STATUS_LABEL } from "@/lib/rfq-display";
import { listClaims } from "@/lib/data/claims";
import { getDealCounts, loadDashboardDeals } from "@/lib/data/deals";
import { listMyNotifications } from "@/lib/data/notifications";
import { listMyAddresses, listOpenOrders } from "@/lib/data/orders";
import { date, dateTime, php } from "@/lib/format";
import { compareQuotes, latestQuotesOf } from "@/lib/quotes";

const RECENT_REQUESTS = 5;

export function BuyerDashboard() {
  return (
    <Suspense fallback={<Loading />}>
      <DashboardBody />
    </Suspense>
  );
}

/** Reads the clock (quote expiry) and the session, so it runs at request time behind Suspense (Cache Components). */
async function DashboardBody() {
  await connection();
  const [deals, counts, orders, claims, notifications, addresses] = await Promise.all([
    loadDashboardDeals(),
    getDealCounts(),
    listOpenOrders("buyer"),
    listClaims("buyer"),
    listMyNotifications("buyer", 5),
    listMyAddresses(),
  ]);
  const buyerId = deals.viewer.userId;
  const firstName = deals.buyers[buyerId]?.name.split(" ")[0] || "there";
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Manila" });
  const stats = buyerStats(deals, counts, buyerId, today);
  const rfqs = deals.rfqs.filter((r) => r.buyerId === buyerId).sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const actions = buyerActions(orders, claims);

  // Each hint says what buyerStats (lib/buyer-stats.ts, public.deal_counts) actually counts.
  const tiles = [
    { label: "Open quote requests", value: stats.openRfqs, hint: "Posted and still open" },
    { label: "Quotes received", value: stats.quotesReceived, hint: "One per supplier and request, all time" },
    { label: "Waiting for your reply", value: stats.awaitingYou, hint: "Valid quotes on open requests, supplier not yet selected" },
    { label: "Suppliers selected", value: stats.suppliersSelected, hint: "All time" },
  ];

  // Only open requests, and only quotes still valid today: a closed request or an expired quote is nothing to compare.
  const quoted = rfqs
    .filter((rfq) => rfq.status === "invited" || rfq.status === "quoting")
    .map((rfq) => {
      const quotes = latestQuotesOf(deals.quotes, rfq.id).filter((q) => q.validUntil >= today);
      if (!quotes.length) return null;
      const lowest = Math.min(...compareQuotes(quotes, rfq.quantity).map((c) => c.totalCentavos));
      const validUntil = quotes.map((q) => q.validUntil).sort()[0];
      return { rfq, count: quotes.length, lowest, validUntil };
    })
    .filter((x) => x !== null);

  return (
    <>
      <PageHeader
        title={`Welcome back, ${firstName}`}
        actions={
          <>
            <Link href="/buyer/rfqs/new" className={buttonVariants()}>
              Request Quotations
            </Link>
            <Link href="/search" className={buttonVariants({ variant: "outline" })}>
              Try AI Mode
            </Link>
          </>
        }
      />
      <div className="flex flex-col gap-6">
        {addresses.length === 0 ? (
          <Card className="border-primary">
            <CardHeader>
              <CardTitle>Add Your Delivery Address</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col items-start gap-3">
              <p className="text-sm text-muted-foreground">
                Save the address where your orders should go. Checkout uses it, and delivery prices need its map pin.
              </p>
              <Link href="/buyer/addresses?next=%2Fbuyer" className={buttonVariants()}>
                Add Address
              </Link>
            </CardContent>
          </Card>
        ) : (
          addresses.every((a) => a.lat == null) && (
            <Notice>
              Pin your address on the map to see live delivery prices.{" "}
              <Link href="/buyer/addresses" className="font-medium text-primary underline">
                Pin It
              </Link>
            </Notice>
          )
        )}

        <form action="/marketplace" method="get" role="search" aria-label="Products and suppliers" className="flex gap-2">
          <label htmlFor="buyer-home-search" className="sr-only">
            Search products and suppliers
          </label>
          <Input
            id="buyer-home-search"
            name="q"
            type="search"
            placeholder="Search products and suppliers"
            maxLength={80}
            className="h-11"
          />
          <Button type="submit" className="h-11">
            Search
          </Button>
        </form>

        <Card>
          <CardHeader>
            <CardTitle>Needs Your Attention</CardTitle>
          </CardHeader>
          <CardContent>
            {actions.length ? (
              <ul className="flex flex-col divide-y">
                {actions.map((a) => (
                  <li key={a.key} className="py-2 text-sm">
                    <Link href={a.href} className="font-medium text-primary underline">
                      {a.text}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState title="Nothing needs your attention">
                Payments due, proofs to approve, deliveries to confirm and open problem reports show up here.
              </EmptyState>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle>Recent Quote Requests</CardTitle>
            <Link href="/buyer/rfqs" className="text-sm text-primary underline">
              My Quote Requests
            </Link>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {tiles.map((t) => (
                <Link key={t.label} href="/buyer/rfqs" className="rounded-lg border p-4 transition-colors hover:bg-muted/50">
                  <div className="text-2xl font-bold tabular-nums">{t.value}</div>
                  <div className="text-sm">{t.label}</div>
                  <div className="text-xs text-muted-foreground">{t.hint}</div>
                </Link>
              ))}
            </div>
            {rfqs.length ? (
              <ul className="flex flex-col divide-y">
                {rfqs.slice(0, RECENT_REQUESTS).map((r) => (
                  <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                    <Link
                      href={r.status === "draft" ? `/buyer/rfqs/new?draft=${r.id}` : `/buyer/rfqs/${r.id}`}
                      className="min-w-0 truncate font-medium text-primary underline"
                    >
                      {r.ref} · {r.product}
                    </Link>
                    <StatusPill status={r.status} label={RFQ_STATUS_LABEL[r.status]} />
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState title="No quote requests yet">
                Ask suppliers to quote on what you need.
                <Link href="/buyer/rfqs/new" className={buttonVariants({ variant: "outline" })}>
                  Request Quotations
                </Link>
              </EmptyState>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Latest Quotes</CardTitle>
          </CardHeader>
          <CardContent>
            {quoted.length ? (
              <ul className="flex flex-col divide-y">
                {quoted.map(({ rfq, count, lowest, validUntil }) => (
                  <li key={rfq.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                    <div className="flex min-w-0 flex-col gap-1">
                      <span className="flex items-center gap-2 font-medium">
                        {rfq.product} <StatusPill status={rfq.status} label={RFQ_STATUS_LABEL[rfq.status]} />
                      </span>
                      <span className="text-muted-foreground">
                        {count} valid quote{count === 1 ? "" : "s"} · Lowest estimated total {php(lowest)} · First expires{" "}
                        {date(validUntil)}
                      </span>
                    </div>
                    <Link href={`/buyer/rfqs/${rfq.id}`} className={buttonVariants({ variant: "outline", size: "sm" })}>
                      Compare Quotes
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState title="No quotes yet">Quotes appear here once suppliers respond to your quote requests.</EmptyState>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle>Recent Notifications</CardTitle>
            <Link href="/buyer/notifications" className="text-sm text-primary underline">
              All Notifications
            </Link>
          </CardHeader>
          <CardContent>
            {notifications.length ? (
              <ul className="flex flex-col divide-y">
                {notifications.map((n) => (
                  <li key={n.id} className="flex flex-col gap-0.5 py-2 text-sm">
                    <Link href={n.link || "/buyer/notifications"} className={n.readAt ? "" : "font-semibold"}>
                      {n.title}
                    </Link>
                    <span className="text-muted-foreground">{n.body}</span>
                    <span className="text-xs text-muted-foreground">{dateTime(n.createdAt)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState title="No notifications yet">Notifications about your purchases, quotes and problem reports appear here.</EmptyState>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
