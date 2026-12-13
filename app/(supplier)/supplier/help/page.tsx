import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { PageHeader } from "@/components/common";

export const metadata = { title: "Seller help" };

export default async function SellerHelp() {
  const { supplier } = await requireRole("supplier");
  const links = [
    ["/supplier/profile", "Store profile and verification", "Check your application and required documents."],
    ...(supplier?.status === "verified" ? [
      ["/supplier/profile#ninjavan", "Pickup address", "Set your pickup pin and default vehicle."],
      ["/supplier/invites", "Invitations", "Review requests and send a quotation."],
      ["/supplier/orders?view=action", "Orders needing action", "Check the next step before production or delivery."],
      ["/supplier/payouts", "Payouts", "Check scheduled and released payouts."],
    ] : []),
    ["/supplier/help/contact", "Contact support", "Ask about your application, orders or account."],
    ["/supplier/help/returns", "Returns and refunds", "Read the policy for your orders."],
  ];
  return (
    <>
      <PageHeader title="Seller help" />
      <div className="grid gap-4 sm:grid-cols-2">
        {links.map(([href, title, text]) => (
          <Link key={title} href={href} className="rounded-xl border bg-card p-5 hover:border-primary">
            <h2 className="text-card-title">{title}</h2><p className="mt-1 text-sm text-muted-foreground">{text}</p>
          </Link>
        ))}
      </div>
    </>
  );
}
