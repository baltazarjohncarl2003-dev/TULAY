import Link from "next/link";
import { Notice, PageHeader } from "@/components/common";
import { canAdmin, requireRole } from "@/lib/auth";
import { listDeliveryVehicles } from "@/lib/data/delivery";
import { NeedsRole } from "../orders/list-controls";
import { DeliveryClient } from "./delivery-client";

export const metadata = { title: "Delivery Rates" };

export default async function Page() {
  const user = await requireRole("admin");
  const header = (
    <PageHeader eyebrow="Platform" title="Delivery Rates" description="Courier vehicles and the rates BUYSON uses to estimate delivery." />
  );
  if (!canAdmin(user, "super_admin")) {
    return (
      <>
        {header}
        <NeedsRole role="super admin" />
      </>
    );
  }

  const { vehicles, fillPct, roadPct } = await listDeliveryVehicles();
  return (
    <>
      {header}
      <div className="flex flex-col gap-6">
        <Notice>
          Vehicle limits come from Lalamove&apos;s vehicle list. Rates are the figures Lalamove forwards under the
          partnership; until then, type them in. Estimates assume cartons fill {fillPct}% of a vehicle and roads are{" "}
          {roadPct}% of the straight line (change these in{" "}
          <Link href="/admin/settings" className="underline">
            Settings
          </Link>
          ).
        </Notice>
        <DeliveryClient vehicles={vehicles} />
      </div>
    </>
  );
}
