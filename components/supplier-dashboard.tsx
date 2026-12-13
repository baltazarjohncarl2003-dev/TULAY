import Link from "next/link";
import { connection } from "next/server";
import { ArrowRight, Bell, Check, Circle, ClipboardCheck, FileCheck2, Inbox, MessageSquare, Package, ShieldCheck, TriangleAlert, Wallet } from "lucide-react";
import { EmptyState, Notice, PageHeader, StatusPill } from "@/components/common";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { listMyProducts } from "@/lib/data/catalog";
import { loadUnreadChatCount } from "@/lib/data/chats";
import { listClaims } from "@/lib/data/claims";
import { loadDashboardDeals } from "@/lib/data/deals";
import { listMyNotifications } from "@/lib/data/notifications";
import { listOpenOrders, listPayouts } from "@/lib/data/orders";
import { getNumberSettings } from "@/lib/data/settings";
import { getMyApplication, nextStep, type SupplierApplication } from "@/lib/data/supplier";
import { date, dateTime, php, qty } from "@/lib/format";
import { listingOutOfStock, REQUIRED_DOCUMENTS, businessDaysBetween, missingDocuments, profileCompleteness } from "@/lib/supplier-stats";
import { latestQuotesOf } from "@/lib/quotes";
import { SUPPLIER_DOCUMENT_KINDS } from "@/lib/validation/forms";

const textLink = "inline-flex min-h-11 items-center gap-2 text-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring";
const outlineButton = buttonVariants({ variant: "outline", className: "min-h-11 px-4" });

function BusinessCompleteness({ application }: { application: SupplierApplication | null }) {
  const completeness = profileCompleteness(application);
  return (
    <Card>
      <CardHeader><h2 className="flex items-center gap-2 text-card-title"><ClipboardCheck aria-hidden className="size-5 text-primary" />Business Profile</h2><p className="text-sm text-muted-foreground">Keep the details buyers need up to date.</p></CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div><label htmlFor="profile-progress" className="text-sm font-medium">{completeness.done} of {completeness.total} complete</label><progress id="profile-progress" className="mt-2 h-2 w-full accent-primary" value={completeness.done} max={completeness.total} /></div>
        <ul className="flex flex-col gap-3 text-sm">{completeness.items.map((item) => <li key={item.label} className="flex items-start gap-2">{item.done ? <Check aria-hidden className="mt-0.5 size-4 shrink-0 text-success" /> : <Circle aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground" />}<span>{item.label}<span className="sr-only">{item.done ? " (complete)" : " (incomplete)"}</span></span></li>)}</ul>
        <Link href="/supplier/profile" className={textLink}>View profile<ArrowRight aria-hidden className="size-4" /></Link>
      </CardContent>
    </Card>
  );
}

function ApplicationDashboard({ application }: { application: SupplierApplication | null }) {
  const missing = missingDocuments(application?.documents.map((document) => document.kind) ?? []);
  const reason = application?.history[0]?.reason;
  const showReason = application && ["rejected", "suspended", "restricted"].includes(application.status) && reason;
  return (
    <div className="flex min-w-0 flex-col gap-6">
      <PageHeader eyebrow="Seller Application" title={application?.businessName ?? "Start Selling on BUYSON"} description="Prepare your business profile and documents. Your application status and next steps are here." actions={<Link href="/supplier/profile" className={buttonVariants({ className: "min-h-11 px-4" })}>{application ? "View application" : "Start Application"}<ArrowRight aria-hidden className="size-4" /></Link>} />
      <div className="grid min-w-0 items-start gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader className="border-b"><h2 className="flex flex-wrap items-center gap-2 text-card-title"><ShieldCheck aria-hidden className="size-5 text-primary" />Application Status{application && <StatusPill status={application.status} />}</h2></CardHeader>
          <CardContent className="flex flex-col gap-5">
            {application ? <><p className="text-sm text-muted-foreground">Submitted {date(application.submittedAt)}. Selling tools become available when your business is verified.</p>{showReason && <Notice tone="warn">Review feedback: {reason}</Notice>}</> : <p className="text-sm text-muted-foreground">Tell us about your business and upload the required documents. BUYSON reviews applications before suppliers can quote or sell.</p>}
            <div><h3 className="mb-2 text-sm font-semibold">Required Documents</h3><ul className="divide-y">{REQUIRED_DOCUMENTS.map((kind) => <li key={kind} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"><span>{SUPPLIER_DOCUMENT_KINDS[kind]}</span>{missing.includes(kind) ? <span className="inline-flex items-center gap-1.5 text-muted-foreground"><Circle aria-hidden className="size-4" />Not uploaded</span> : <span className="inline-flex items-center gap-1.5 text-success"><Check aria-hidden className="size-4" />Uploaded</span>}</li>)}</ul></div>
            <Link href="/supplier/profile" className={outlineButton}>{missing.length ? "Complete Business Setup" : "Review Business Details"}</Link>
          </CardContent>
        </Card>
        <BusinessCompleteness application={application} />
      </div>
    </div>
  );
}

export async function SupplierDashboard() {
  await connection();
  // Application status is checked before any operational query is started.
  const app = await getMyApplication();
  if (!app || app.status !== "verified") return <ApplicationDashboard application={app} />;

  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Manila" });
  const [deals, mine, orders, claims, payouts, notifications, unreadChats, replyHours] = await Promise.all([
    loadDashboardDeals("supplier"),
    listMyProducts(),
    listOpenOrders("supplier"),
    listClaims("supplier"),
    listPayouts(),
    listMyNotifications("supplier", 5),
    loadUnreadChatCount("supplier"),
    getNumberSettings(["invite_reply_hours"]).then((settings) => settings.invite_reply_hours, () => null),
  ]);
  const supplierId = deals.viewer.supplierId;
  const invites = deals.invites
    .filter((invite) => invite.supplierId === supplierId && invite.status === "invited")
    .flatMap((invite) => {
      const rfq = deals.rfqs.find((request) => request.id === invite.rfqId && request.status !== "supplier_selected" && request.status !== "cancelled");
      return rfq ? [{ rfq, waiting: invite.createdAt ? businessDaysBetween(invite.createdAt.slice(0, 10), today) : null }] : [];
    });
  const toAct = orders.flatMap((order) => {
    const step = nextStep(order);
    return step?.action ? [{ order, step }] : [];
  });
  const openClaims = claims.filter((claim) => ["open", "escalated", "awaiting_return", "refund_pending", "replacement_pending"].includes(claim.status));
  const outOfStock = mine.products.filter((product) => product.status === "approved" && listingOutOfStock(product));
  const rejectedListings = mine.products.filter((product) => product.status === "rejected");
  const pendingListings = mine.products.filter((product) => product.status === "pending");
  const scheduledTotal = payouts.filter((payout) => payout.status === "scheduled").reduce((sum, payout) => sum + payout.amount_centavos, 0);
  // RFQ status is authoritative; another supplier's selection is hidden by RLS.
  const latest = deals.rfqs.filter((rfq) => rfq.status === "quoting").flatMap((rfq) => latestQuotesOf(deals.quotes, rfq.id).filter((quote) => quote.supplierId === supplierId).map((quote) => ({ rfq, quote })));
  const awaiting = latest.filter(({ quote }) => quote.validUntil >= today);
  const expired = latest.filter(({ quote }) => quote.validUntil < today);
  const queue = [
    { label: "Orders needing action", count: toAct.length, href: "/supplier/orders?view=action", icon: Package },
    { label: "Claims to Review", count: openClaims.length, href: "/supplier/claims", icon: TriangleAlert },
    { label: "New Invitations", count: invites.length, href: "/supplier/invites", icon: Inbox },
  ];

  return (
    <div className="flex min-w-0 flex-col gap-6">
      <PageHeader eyebrow="Seller Workspace" title={app.businessName} description="Review sales orders, reply to buyers and track your listings." actions={<Link href="/supplier/products" className={buttonVariants({ className: "min-h-11 gap-2 px-4" })}><Package aria-hidden className="size-4" />View products</Link>} />

      <section aria-labelledby="work-queue-heading" className="-mt-3">
        <div className="mb-3 flex flex-wrap items-center gap-2"><h2 id="work-queue-heading" className="text-heading">Needs Your Attention</h2><span className="inline-flex items-center gap-1 text-meta text-success"><ShieldCheck aria-hidden className="size-4" />Verified business</span></div>
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          {queue.map(({ label, count, href, icon: Icon }) => <Link key={href} href={href} className="group flex min-h-24 flex-col items-start gap-2 rounded-xl border bg-card p-3 sm:flex-row sm:p-4 transition-colors hover:border-primary/40 hover:bg-primary/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"><Icon aria-hidden className="mt-1 size-5 shrink-0 text-primary" /><span className="min-w-0"><span className="block text-title tabular-nums">{count}</span><span className="mt-1 block text-sm font-medium">{label}</span></span><ArrowRight aria-hidden className="ml-auto mt-1 hidden size-4 shrink-0 sm:block text-muted-foreground" /></Link>)}
          <Link href="/supplier/messages" className="flex min-h-24 flex-col items-start gap-2 rounded-xl border bg-card p-3 sm:flex-row sm:p-4 transition-colors hover:border-primary/40 hover:bg-primary/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"><MessageSquare aria-hidden className="mt-1 size-5 shrink-0 text-primary" /><span className="min-w-0"><span className="block text-title tabular-nums">{unreadChats === null ? "—" : unreadChats >= 100 ? "100+" : unreadChats}</span><span className="mt-1 block text-sm font-medium">Unread Conversations</span>{unreadChats === null && <span className="mt-1 block text-meta text-muted-foreground">Open messages to check</span>}</span><ArrowRight aria-hidden className="ml-auto mt-1 hidden size-4 shrink-0 sm:block text-muted-foreground" /></Link>
        </div>
      </section>

      <div className="grid min-w-0 items-start gap-6 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-6">
          <Card>
            <CardHeader className="flex flex-wrap items-center justify-between gap-2 border-b"><h2 className="flex items-center gap-2 text-card-title"><Package aria-hidden className="size-5 text-primary" />Next Operations</h2><Link href="/supplier/orders" className={textLink}>All Orders<ArrowRight aria-hidden className="size-4" /></Link></CardHeader>
            <CardContent>{toAct.length ? <ul className="divide-y">{toAct.slice(0, 6).map(({ order, step }) => <li key={order.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3"><div className="min-w-0"><p className="text-sm font-semibold">{order.ref}</p><p className="mt-1 break-words text-sm text-muted-foreground">{step.label}</p></div><Link href={`/supplier/orders/${order.id}`} className={textLink}>Open Order<ArrowRight aria-hidden className="size-4" /></Link></li>)}</ul> : <EmptyState as="h3" title="Your orders are up to date">Proof, production, and fulfilment tasks will appear when they are ready for you.</EmptyState>}</CardContent>
          </Card>

          <Card>
            <CardHeader className="border-b"><div className="flex flex-wrap items-center justify-between gap-2"><h2 className="flex items-center gap-2 text-card-title"><Inbox aria-hidden className="size-5 text-primary" />New Invitations</h2><Link href="/supplier/invites" className={textLink}>View Invitations<ArrowRight aria-hidden className="size-4" /></Link></div><p className="text-sm text-muted-foreground">Review the request and respond with a quotation or decline.</p>{replyHours !== null && <p className="text-meta text-muted-foreground">Invitation response window: {replyHours} business hours.</p>}</CardHeader>
            <CardContent>{invites.length ? <ul className="divide-y">{invites.slice(0, 5).map(({ rfq, waiting }) => <li key={rfq.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3"><div className="min-w-0"><p className="break-words text-sm font-semibold">{rfq.product}</p><p className="mt-1 text-meta text-muted-foreground">{rfq.ref} · {qty(rfq.quantity)} {rfq.unit}</p>{waiting !== null && <p className="mt-1 text-meta text-muted-foreground">Waiting {waiting} business day{waiting === 1 ? "" : "s"}</p>}</div><Link href="/supplier/invites" className={textLink}>Review Invitation<ArrowRight aria-hidden className="size-4" /></Link></li>)}</ul> : <EmptyState as="h3" title="No new invitations">New requests matched to your business will appear here.</EmptyState>}</CardContent>
          </Card>

          <Card>
            <CardHeader className="border-b"><div className="flex flex-wrap items-center justify-between gap-2"><h2 className="flex items-center gap-2 text-card-title"><FileCheck2 aria-hidden className="size-5 text-primary" />Quotes Awaiting Buyers</h2><Link href="/supplier/quotes" className={textLink}>All Quotes<ArrowRight aria-hidden className="size-4" /></Link></div></CardHeader>
            <CardContent>
              {awaiting.length ? <ul className="divide-y">{awaiting.slice(0, 5).map(({ rfq, quote }) => <li key={quote.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3"><div className="min-w-0"><p className="break-words text-sm font-semibold">{rfq.product}</p><p className="mt-1 text-meta text-muted-foreground">{quote.ref} · Revision {quote.revision} · Valid until {date(quote.validUntil)}</p><p className="mt-1 text-sm"><span className="price">{php(quote.unitPriceCentavos)}</span><span className="text-muted-foreground"> / unit</span></p></div><Link href={`/supplier/rfqs/${rfq.id}`} className={textLink}>View Request<ArrowRight aria-hidden className="size-4" /></Link></li>)}</ul> : <EmptyState as="h3" title="No quotes awaiting a decision">Your current quotations will appear here after you send them.</EmptyState>}
              {expired.length > 0 && <div className="mt-4 border-t pt-3"><h3 className="text-sm font-semibold">Expired Quotes</h3><ul className="divide-y">{expired.slice(0, 3).map(({ rfq, quote }) => <li key={quote.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2"><div className="min-w-0"><p className="break-words text-sm">{rfq.product}</p><p className="text-meta text-muted-foreground">{quote.ref} · Expired {date(quote.validUntil)}</p></div><Link href={`/supplier/rfqs/${rfq.id}/quote`} className={textLink}>Revise Quote<ArrowRight aria-hidden className="size-4" /></Link></li>)}</ul></div>}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-wrap items-center justify-between gap-2 border-b"><h2 className="flex items-center gap-2 text-card-title"><TriangleAlert aria-hidden className="size-5 text-primary" />Listing Health</h2><Link href="/supplier/products" className={textLink}>Manage Listings<ArrowRight aria-hidden className="size-4" /></Link></CardHeader>
            <CardContent><ul className="divide-y">{[{ label: "Rejected listings to review", count: rejectedListings.length }, { label: "Approved listings out of stock", count: outOfStock.length }, { label: "Listings pending review", count: pendingListings.length }].map((item) => <li key={item.label}><Link href="/supplier/products" className="flex min-h-12 items-center justify-between gap-4 py-2 text-sm hover:text-primary"><span>{item.label}</span><span className="font-semibold tabular-nums">{item.count}</span></Link></li>)}</ul></CardContent>
          </Card>
        </div>

        <div className="flex min-w-0 flex-col gap-6">
          <Card>
            <CardHeader><h2 className="flex items-center gap-2 text-card-title"><Wallet aria-hidden className="size-5 text-primary" />Scheduled Payouts</h2></CardHeader>
            <CardContent><p className="price break-words text-title">{php(scheduledTotal)}</p><p className="mt-2 text-sm text-muted-foreground">Total in the scheduled payouts shown in your payout history.</p><Link href="/supplier/payouts" className={textLink}>View Payouts<ArrowRight aria-hidden className="size-4" /></Link></CardContent>
          </Card>
          <BusinessCompleteness application={app} />
          <Card>
            <CardHeader className="flex flex-wrap items-center justify-between gap-2 border-b"><h2 className="flex items-center gap-2 text-card-title"><Bell aria-hidden className="size-5 text-primary" />Recent Updates</h2><Link href="/supplier/notifications" className={textLink}>View All<ArrowRight aria-hidden className="size-4" /></Link></CardHeader>
            <CardContent>{notifications.length ? <ul className="divide-y">{notifications.map((notification) => <li key={notification.id} className="py-3"><Link href={notification.link.startsWith("/") && !notification.link.startsWith("//") ? notification.link : "/supplier/notifications"} className="flex min-h-11 items-center gap-2 break-words text-sm font-medium hover:text-primary hover:underline">{!notification.readAt && <span className="size-2 shrink-0 rounded-full bg-primary"><span className="sr-only">Unread: </span></span>}{notification.title}</Link><p className="break-words text-sm text-muted-foreground">{notification.body}</p><p className="mt-2 text-meta text-muted-foreground">{dateTime(notification.createdAt)}</p></li>)}</ul> : <EmptyState as="h3" title="No updates yet">Business, order, and quotation updates will appear here.</EmptyState>}</CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
