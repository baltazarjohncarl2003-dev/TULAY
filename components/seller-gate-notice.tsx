import Link from "next/link";
import { Notice } from "@/components/common";
import { buttonVariants } from "@/components/ui/button";
import { getSessionUser } from "@/lib/auth";
import { sellerGate } from "@/lib/seller-status";

/** "You can't sell yet" notice with its one next step, above a seller list that would otherwise just look empty (F-SEL-007). */
export async function SellerGateNotice() {
  const user = await getSessionUser();
  const gate = sellerGate(user?.supplier?.status ?? "none");
  if (!gate) return null;
  return (
    <div className="mb-6">
      <Notice tone="warn">
        <div className="flex flex-col items-start gap-2">
          <p>
            <strong>{gate.title}.</strong> {gate.text}
          </p>
          <Link href={gate.action.href} className={buttonVariants({ size: "sm" })}>
            {gate.action.label}
          </Link>
        </div>
      </Notice>
    </div>
  );
}
