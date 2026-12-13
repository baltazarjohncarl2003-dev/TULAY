import Link from "next/link";
import { PageHeader } from "@/components/common";
import { ADMIN_NAV } from "@/components/nav";
import { canAdmin, getSessionUser } from "@/lib/auth";
import { adminWorkQueue } from "@/lib/data/admin";
import { listMyNotifications } from "@/lib/data/notifications";
import { date, qty } from "@/lib/format";

// Only app/(admin)/admin/page.tsx renders this; buyers and sellers have their own home pages.

// The admin pages offered as shortcuts; names, links and sub-roles come from the admin nav so they always agree.
const QUICK_LINKS = ["/admin/suppliers", "/admin/products", "/admin/rfqs", "/admin/claims", "/admin/payments", "/admin/payouts"];

export async function DashboardOverview() {
  const me = await getSessionUser();
  const [queue, notifications] = await Promise.all([me ? adminWorkQueue(me) : [], listMyNotifications(null, 5)]);
  const actions = ADMIN_NAV.filter((n) => QUICK_LINKS.includes(n.href) && (!n.roles || (me !== null && canAdmin(me, ...n.roles))));

  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="BUYSON Admin" title="Admin Overview" description="Work waiting for your admin roles, and shortcuts to your pages." />

      <section className="flex flex-col gap-3" aria-labelledby="waiting-heading">
        <h2 id="waiting-heading" className="text-heading tracking-tight">
          Waiting for You
        </h2>
        <AdminWorkQueue items={queue} />
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="flex flex-col gap-3 rounded-xl bg-card p-5 ring-1 ring-foreground/10" aria-labelledby="quick-heading">
          <h2 id="quick-heading" className="font-semibold">
            Quick Actions
          </h2>
          {actions.length === 0 ? (
            <p className="text-sm text-muted-foreground">Your admin roles have no pages yet. Ask a super admin to grant a role.</p>
          ) : (
            <div className="flex flex-col gap-2">
              {actions.map((a) => (
                <Link key={a.href} href={a.href} className="rounded-lg border px-3 py-2.5 text-sm font-medium hover:bg-muted">
                  {a.label}
                </Link>
              ))}
            </div>
          )}
        </section>

        <section className="flex flex-col gap-3 rounded-xl bg-card p-5 ring-1 ring-foreground/10" aria-labelledby="notifications-heading">
          <h2 id="notifications-heading" className="font-semibold">
            Recent Notifications
          </h2>
          {notifications.length > 0 ? (
            <div className="flex flex-col divide-y">
              {notifications.map((n) => (
                <div key={n.id} className="flex flex-col gap-0.5 py-3 first:pt-0 last:pb-0">
                  {n.link ? (
                    <Link href={n.link} className="text-sm font-medium hover:underline">
                      {n.title}
                    </Link>
                  ) : (
                    <span className="text-sm font-medium">{n.title}</span>
                  )}
                  <span className="text-sm text-muted-foreground">{n.body}</span>
                  <span className="text-xs text-muted-foreground">{date(n.createdAt)}</span>
                </div>
              ))}
            </div>
          ) : (
            <div className="flex flex-col gap-1 py-6 text-center">
              <h3 className="font-semibold">No notifications yet.</h3>
              <p className="text-sm text-muted-foreground">Notifications about your admin work show here.</p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

function AdminWorkQueue({ items }: { items: Awaited<ReturnType<typeof adminWorkQueue>> }) {
  // Items for roles this admin does not hold are 0 and are hidden; only waiting work is listed.
  const waiting = items.filter((i) => i.count > 0);
  if (waiting.length === 0) {
    return (
      <div className="flex flex-col gap-1 rounded-xl bg-card p-5 text-center ring-1 ring-foreground/10">
        <h3 className="font-semibold">Nothing is waiting for you.</h3>
        <p className="text-sm text-muted-foreground">Work that needs your roles will be listed here.</p>
      </div>
    );
  }
  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {waiting.map((i) => (
        <li key={i.key}>
          <Link href={i.href} className="flex h-full flex-col gap-1 rounded-xl bg-card p-5 ring-1 ring-foreground/10 hover:bg-muted">
            <span className="text-3xl font-bold tracking-tight">{qty(i.count)}</span>
            <span className="text-sm text-muted-foreground">{i.count === 1 ? i.singular : i.plural}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
