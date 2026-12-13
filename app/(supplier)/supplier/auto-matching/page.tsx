import Link from "next/link";
import { Notice, PageHeader } from "@/components/common";
import { buttonVariants } from "@/components/ui/button";
import { getSessionUser } from "@/lib/auth";
import { sellerGate } from "@/lib/seller-status";
import { createClient } from "@/lib/supabase/server";
import { DiscoveryForm } from "./discovery-form";

export const metadata = { title: "Matching Preferences" };

export default async function SupplierAutoMatchingPage() {
  const user = await getSessionUser();
  const supabase = await createClient();
  const sid = user?.supplier?.id;
  const { data: s, error } = sid
    ? await supabase
        .from("suppliers")
        .select("id, status, auto_invites, delivery_areas, keywords, max_quantity")
        .eq("id", sid)
        .maybeSingle()
    : { data: null, error: null };
  if (error) throw new Error(error.message);
  const gate = sellerGate(s?.status ?? "none");

  return (
    <>
      <PageHeader
        eyebrow="Business"
        title="Matching Preferences"
        description="Choose whether BUYSON may invite you to quote requests (RFQ) automatically, without an administrator assigning each one."
      />
      {gate && (
        <div className="mb-6">
          <Notice tone="warn">
            <p className="font-medium">{gate.title}</p>
            <p>{gate.text}</p>
            <Link href={gate.action.href} className={buttonVariants({ size: "sm", className: "mt-2" })}>
              {gate.action.label}
            </Link>
          </Notice>
        </div>
      )}
      {s && (
        <DiscoveryForm
          approved={s.status === "verified"}
          autoInvites={s.auto_invites}
          deliveryAreas={s.delivery_areas.join(", ")}
          keywords={s.keywords}
          maxQuantity={s.max_quantity}
        />
      )}
    </>
  );
}
