import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { ArrowRight, Bell, Bookmark, CheckCheck, ClipboardList, FilePlus2, LayoutGrid, MessageSquare, Search, Store } from "lucide-react";
import { EmptyState, PageHeader, StatusPill } from "@/components/common";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { buyerActions } from "@/lib/buyer-stats";
import { loadUnreadChatCount } from "@/lib/data/chats";
import { listClaims } from "@/lib/data/claims";
import { getDealCounts, loadDashboardDeals } from "@/lib/data/deals";
import { listMyNotifications } from "@/lib/data/notifications";
import { listOpenOrders } from "@/lib/data/orders";
import { date, dateTime } from "@/lib/format";
import { latestQuotesOf } from "@/lib/quotes";

const QUICK_LINKS = [
  { href: "/marketplace", label: "Browse Products", description: "Find your next business essential", icon: Search },
  { href: "/suppliers", label: "Find Suppliers", description: "Discover businesses to work with", icon: Store },
  { href: "/categories", label: "Explore Categories", description: "Start with what your business needs", icon: LayoutGrid },
  { href: "/buyer/saved", label: "Saved Items", description: "Pick up where you left off", icon: Bookmark },
];

const textLink = "inline-flex min-h-11 items-center gap-2 text-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring";

export function BuyerDashboard() {
  return (
    <Suspense fallback={<div className="h-64 animate-pulse rounded-2xl bg-muted" aria-label="Loading your sourcing workspace" />}>
      <DashboardBody />
    </Suspense>
  );
}

/** Session data and quote validity are evaluated on the server at request time. */
async function DashboardBody() {
  await connection();
  const [deals, counts, orders, claims, notifications, unreadChats] = await Promise.all([
    loadDashboardDeals("buyer"),
    getDealCounts(),
    listOpenOrders("buyer"),
    listClaims("buyer"),
    listMyNotifications("buyer", 5),
    loadUnreadChatCount("buyer"),
  ]);
  const buyerId = deals.viewer.userId;
  const firstName = deals.buyers[buyerId]?.name.split(" ")[0] || "there";
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Manila" });
  const rfqs = deals.rfqs.filter((r) => r.buyerId === buyerId).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const actions = buyerActions(orders, claims);
  const needsInformation = rfqs.filter((r) => r.status === "needs_information");
  const quoted = rfqs
    .filter((r) => (r.status === "invited" || r.status === "quoting") && !deals.selections.some((s) => s.rfqId === r.id))
    .flatMap((rfq) => {
      const quotes = latestQuotesOf(deals.quotes, rfq.id).filter((q) => q.validUntil >= today);
      return quotes.length ? [{ rfq, count: quotes.length }] : [];
    });
  const hasAttention = actions.length > 0 || quoted.length > 0 || needsInformation.length > 0 || (unreadChats ?? 0) > 0;

  return (
    <div className="flex min-w-0 flex-col gap-7">
      <PageHeader
        eyebrow={`Welcome back, ${firstName}`}
        title="What does your business need?"
        description="Search the catalog or send suppliers your quantity, specifications and delivery date."
        actions={<Link href="/buyer/rfqs/new" className={buttonVariants({ className: "min-h-11 gap-2 px-4" })}><FilePlus2 aria-hidden className="size-4" />Request quotations</Link>}
      />

      <Card className={hasAttention ? "-mt-6 gap-2 ring-primary/20" : "-mt-6 gap-2"}>
        <CardHeader className="flex flex-wrap items-center justify-between gap-2 border-b">
          <h2 className="flex items-center gap-2 text-card-title"><CheckCheck aria-hidden className="size-5 text-primary" />Needs your attention</h2>
          <Link href="/buyer/orders" className={textLink}>My purchases<ArrowRight aria-hidden className="size-4" /></Link>
        </CardHeader>
        <CardContent>
          {hasAttention ? (
            <ul className="divide-y">
              {actions.map((action) => <li key={action.key}><Link href={action.href} className="flex min-h-14 items-center justify-between gap-3 py-3 text-sm font-medium text-primary hover:underline"><span className="min-w-0 break-words">{action.text}</span><ArrowRight aria-hidden className="size-4 shrink-0" /></Link></li>)}
              {needsInformation.map((rfq) => <li key={rfq.id}><Link href={`/buyer/rfqs/${rfq.id}`} className="flex min-h-14 items-center justify-between gap-3 py-3 text-sm font-medium text-primary hover:underline"><span className="min-w-0 break-words">Add information to {rfq.product}<span className="mt-1 block text-meta font-normal text-muted-foreground">{rfq.ref}</span></span><ArrowRight aria-hidden className="size-4 shrink-0" /></Link></li>)}
              {quoted.map(({ rfq, count }) => (
                <li key={rfq.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3">
                  <div className="min-w-0"><p className="break-words text-sm font-medium">{rfq.product}</p><p className="mt-1 text-meta text-muted-foreground">{count} valid quote{count === 1 ? "" : "s"} ready to review · {rfq.ref}</p></div>
                  <Link href={`/buyer/rfqs/${rfq.id}`} className={textLink}>{count > 1 ? "Compare quotes" : "Review quote"}<ArrowRight aria-hidden className="size-4" /></Link>
                </li>
              ))}
              {unreadChats !== null && unreadChats > 0 && <li><Link href="/buyer/messages" className="flex min-h-14 items-center justify-between gap-3 py-3 text-sm font-medium text-primary hover:underline"><span className="flex items-center gap-2"><MessageSquare aria-hidden className="size-4 shrink-0" />{unreadChats >= 100 ? "100+" : unreadChats} unread conversation{unreadChats === 1 ? "" : "s"}</span><ArrowRight aria-hidden className="size-4 shrink-0" /></Link></li>}
            </ul>
          ) : <div className="flex items-start gap-3 py-3"><CheckCheck aria-hidden className="mt-0.5 size-5 shrink-0 text-success" /><div><p className="text-sm font-medium">No sourcing tasks waiting.</p><p className="mt-1 text-sm text-muted-foreground">Payments, proof reviews, and supplier replies will appear here when they need you.</p></div></div>}
        {unreadChats === null && <Link href="/buyer/messages" className={textLink}>Check Supplier Conversations<ArrowRight aria-hidden className="size-4" /></Link>}
        </CardContent>
      </Card>

      <nav aria-label="Sourcing shortcuts" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {QUICK_LINKS.map(({ href, label, description, icon: Icon }) => (
          <Link key={href} href={href} className="group flex min-h-20 min-w-0 flex-col items-start gap-2 rounded-xl border bg-card p-3 sm:flex-row sm:items-center transition-colors hover:border-primary/40 hover:bg-primary/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/8 text-primary"><Icon aria-hidden className="size-5" /></span>
            <span className="min-w-0 flex-1"><span className="block font-semibold">{label}</span><span className="mt-1 hidden text-meta text-muted-foreground xl:block">{description}</span></span>
            <ArrowRight aria-hidden className="hidden size-4 shrink-0 text-muted-foreground transition-transform sm:block group-hover:translate-x-0.5" />
          </Link>
        ))}
      </nav>
      <Link className="-mt-5 flex min-h-11 items-center gap-2 text-sm font-medium text-primary lg:hidden" href="/search">Describe what you need in AI Mode<ArrowRight aria-hidden className="size-4" /></Link>

      <div className="grid min-w-0 items-start gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader className="flex flex-wrap items-center justify-between gap-2 border-b">
            <div><h2 className="flex items-center gap-2 text-card-title"><ClipboardList aria-hidden className="size-5 text-primary" />Recent Requests</h2><p className="mt-1 text-meta text-muted-foreground">{counts.buyerOpenRfqs} open sourcing request{counts.buyerOpenRfqs === 1 ? "" : "s"}</p></div>
            <Link href="/buyer/rfqs" className={textLink}>View All<ArrowRight aria-hidden className="size-4" /></Link>
          </CardHeader>
          <CardContent>
            {rfqs.length ? <ul className="divide-y">{rfqs.slice(0, 6).map((rfq) => (
              <li key={rfq.id}><Link href={rfq.status === "draft" ? `/buyer/rfqs/new?draft=${rfq.id}` : `/buyer/rfqs/${rfq.id}`} className="group flex min-h-20 min-w-0 items-center justify-between gap-3 py-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
                <span className="min-w-0"><span className="block break-words text-sm font-semibold group-hover:text-primary">{rfq.product}</span><span className="mt-1 block text-meta text-muted-foreground">{rfq.ref} · {date(rfq.createdAt)}{rfq.status === "draft" ? " · Continue draft" : ""}</span></span><StatusPill status={rfq.status} className="shrink-0" />
              </Link></li>
            ))}</ul> : <EmptyState as="h3" title="Your next supplier starts with a request"><p>Describe what you need and let suppliers prepare their quotations.</p><Link href="/buyer/rfqs/new" className={buttonVariants({ className: "min-h-11 px-4" })}>Request quotations</Link></EmptyState>}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-wrap items-center justify-between gap-2 border-b"><h2 className="flex items-center gap-2 text-card-title"><Bell aria-hidden className="size-5 text-primary" />Recent Updates</h2><Link href="/buyer/notifications" className={textLink}>View All<ArrowRight aria-hidden className="size-4" /></Link></CardHeader>
          <CardContent>
            {notifications.length ? <ul className="divide-y">{notifications.map((notification) => <li key={notification.id} className="py-3"><Link href={notification.link.startsWith("/") && !notification.link.startsWith("//") ? notification.link : "/buyer/notifications"} className="flex min-h-11 items-center gap-2 break-words text-sm font-medium hover:text-primary hover:underline">{!notification.readAt && <span className="size-2 shrink-0 rounded-full bg-primary"><span className="sr-only">Unread: </span></span>}{notification.title}</Link><p className="break-words text-sm text-muted-foreground">{notification.body}</p><p className="mt-2 text-meta text-muted-foreground">{dateTime(notification.createdAt)}</p></li>)}</ul> : <EmptyState as="h3" title="No updates yet">Your order, quotation, and claim updates will appear here.</EmptyState>}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
