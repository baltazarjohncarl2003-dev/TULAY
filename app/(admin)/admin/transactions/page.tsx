import Link from "next/link";
import { EmptyState, PageHeader } from "@/components/common";
import { OrderStatusPill } from "@/components/order-status";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { canAdmin, requireRole } from "@/lib/auth";
import { ordersBySelection, parseListParams } from "@/lib/data/admin-money";
import { loadDealPage } from "@/lib/data/deals";
import { php } from "@/lib/format";
import { ListFilters, NeedsRole, Pager } from "../orders/list-controls";

export const metadata = { title: "Transactions" };

export default async function AdminTransactionsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requireRole("admin");
  const header = (
    <PageHeader
      eyebrow="Commercial tracking"
      title="Transactions"
      description="Each supplier selection with the order started from it. BUYSON never holds buyer money; payments go through the gateway."
    />
  );
  // Selections are readable by support only (RLS), so other admins would see an empty list.
  if (!canAdmin(user, "support")) {
    return (
      <>
        {header}
        <NeedsRole role="support" />
      </>
    );
  }

  const params = parseListParams(await searchParams, []);
  const { deals, paged } = await loadDealPage("admin_selections", params);
  const selections = paged.rows.flatMap((id) => deals.selections.find((s) => s.id === id) ?? []);
  const orders = await ordersBySelection(selections.map((s) => s.id));

  return (
    <>
      {header}
      <ListFilters params={params} statuses={[]} placeholder="Search by request ref or product" />

      {selections.length === 0 ? (
        <EmptyState title={params.q ? "No selections match." : "No selections recorded yet."} />
      ) : (
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Ref</TableHead>
                <TableHead>Quote request</TableHead>
                <TableHead>Buyer</TableHead>
                <TableHead>Supplier</TableHead>
                <TableHead>Known value</TableHead>
                <TableHead>Order</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {selections.map((s) => {
                const rfq = deals.rfqs.find((r) => r.id === s.rfqId);
                const buyer = deals.buyers[s.buyerId];
                const supplier = deals.suppliers.find((x) => x.id === s.supplierId);
                const order = orders[s.id];
                return (
                  <TableRow key={s.id}>
                    <TableCell>{s.ref}</TableCell>
                    <TableCell>
                      <Link href={`/admin/rfqs/${s.rfqId}`} className="text-primary hover:underline">
                        {rfq?.ref ?? "View request"}
                      </Link>
                    </TableCell>
                    <TableCell>{buyer ? [buyer.name, buyer.businessName].filter(Boolean).join(", ") || "Buyer" : "Unknown"}</TableCell>
                    <TableCell>{supplier?.businessName ?? "Unknown"}</TableCell>
                    <TableCell>
                      {php(s.amountCentavos)}
                      {s.amountIsEstimate && " (estimate)"}
                    </TableCell>
                    <TableCell>
                      {order ? (
                        <span className="inline-flex flex-wrap items-center gap-2">
                          <Link href={`/admin/orders/${order.id}`} className="font-medium text-primary hover:underline">
                            {order.ref}
                          </Link>
                          <OrderStatusPill status={order.status} />
                        </span>
                      ) : (
                        "No active order"
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}
      <Pager data={paged} params={params} />
    </>
  );
}
