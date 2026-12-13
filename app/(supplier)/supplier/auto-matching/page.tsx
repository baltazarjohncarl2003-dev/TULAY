import { requireVerifiedSeller } from "@/lib/auth";
import Link from "next/link";
import { Notice, PageHeader } from "@/components/common";
import { getSessionUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { DiscoveryForm } from "./discovery-form";

export const metadata = { title: "Automatic Matching" };

export default async function SupplierAutoMatchingPage() {
  await requireVerifiedSeller();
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

  return (
    <>
      <PageHeader
        eyebrow="Seller workspace"
        title="Receive Matching Requests Automatically"
        description="Control whether BUYSON may send you RFQs without an administrator manually assigning each one."
      />
      {s ? (
        <DiscoveryForm
          approved={s.status === "verified"} // DB value; the UI calls this "approved"
          autoInvites={s.auto_invites}
          deliveryAreas={s.delivery_areas.join(", ")}
          keywords={s.keywords}
          maxQuantity={s.max_quantity}
        />
      ) : (
        <Notice>
          <Link href="/supplier/profile" className="text-primary underline">
            Apply as a supplier first
          </Link>
        </Notice>
      )}
    </>
  );
}
