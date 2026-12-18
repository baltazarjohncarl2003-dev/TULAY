import Link from "next/link";
import { AvatarUpload } from "@/components/avatar-upload";
import { Notice, PageHeader, Row, StatusPill } from "@/components/common";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { listMyAddresses } from "@/lib/data/orders";
import { getCourierVehicles, getMyApplication, getMyNinjaVan, getMyShippingRates, signedDocumentUrls } from "@/lib/data/supplier";
import { categoryName } from "@/lib/categories";
import { missingDocuments } from "@/lib/supplier-stats";
import { date, qty } from "@/lib/format";
import { sellerGate } from "@/lib/seller-status";
import { SUPPLIER_DOCUMENT_KINDS } from "@/lib/validation/forms";
import { DocumentUpload } from "./document-upload";
import { NinjaVanCard } from "./ninjavan-card";
import { ProfileForm } from "./profile-form";
import { ShippingRatesForm } from "./shipping-rates-form";

export const metadata = { title: "Store Profile" };

export default async function SupplierProfilePage() {
  const app = await getMyApplication();
  const urls = await signedDocumentUrls(app?.documents.map((d) => d.storagePath) ?? []);
  const [shipping, ninjavan, vehicles, addresses] =
    app?.status === "verified"
      ? await Promise.all([getMyShippingRates(), getMyNinjaVan(), getCourierVehicles(), listMyAddresses()])
      : [null, null, [], []];
  const missing = missingDocuments(app?.documents.map((d) => d.kind) ?? []);
  const missingText = missing.map((k) => SUPPLIER_DOCUMENT_KINDS[k]).join(", ");
  // Pending with every required document in = submitted; lock edits until BUYSON decides.
  const awaitingReview = app?.status === "pending" && missing.length === 0;
  const canEdit = !app || app.status === "rejected" || (app.status === "pending" && !awaitingReview);
  // Both are "BUYSON is reviewing" to the seller: one message, one pill (F-SEL-010).
  const reviewing = awaitingReview || app?.status === "under_review";
  const reviewGate = sellerGate("under_review");
  const holdGate = app?.status === "suspended" || app?.status === "restricted" ? sellerGate(app.status) : null;
  return (
    <>
      <PageHeader
        eyebrow="Business"
        title="Store Profile"
        description={app?.status === "verified" ? "Manage the business details buyers see on your storefront." : "BUYSON reviews every application before you can sell."}
        actions={app ? <StatusPill status={reviewing ? "under_review" : app.status} /> : undefined}
      />

      <div className="flex flex-col gap-6">
        {!app ? (
          <>
            <Notice>
              Tell us about your business and save your application. Then upload the four required documents: BUYSON
              reviews your application once all four are in.
            </Notice>
            <ProfileForm initial={null} />
          </>
        ) : canEdit ? (
          <>
            {app.status === "rejected" && app.history[0]?.toStatus === "rejected" && (
              <Notice tone="warn">
                Your application was not approved: {app.history[0]?.reason}. Update it and save to resubmit.
                {missing.length === 0 &&
                  " All required documents are in, so saving sends it straight back to BUYSON for review and you cannot edit it after that."}
              </Notice>
            )}
            {missing.length > 0 && (
              <Notice>
                Application saved {date(app.submittedAt)}. BUYSON reviews it once all four required documents are
                uploaded. Still missing: {missingText}. Check your details first: uploading the last document sends
                your application for review, and you cannot edit it after that.
              </Notice>
            )}
            <ProfileForm initial={app} />
          </>
        ) : (
          <>
            {reviewing && reviewGate && (
              <Card className="border-primary/30 bg-primary/5">
                <CardHeader>
                  <CardTitle>{reviewGate.title}</CardTitle>
                </CardHeader>
                <CardContent className="flex flex-col gap-2 text-sm">
                  <p>{reviewGate.text}</p>
                  <p className="text-muted-foreground">
                    Submitted {date(app.submittedAt)}. You can&apos;t edit it or upload more files while BUYSON reviews
                    it. We&apos;ll notify you once there is a decision.
                  </p>
                </CardContent>
              </Card>
            )}
            {app.status === "verified" && (
              <>
                <ProfileForm initial={app} />
                <nav aria-label="More store settings" className="flex flex-wrap gap-2">
                  <Link href="/supplier/account" className={buttonVariants({ variant: "outline", size: "sm" })}>Edit Account Details</Link>
                  <Link href="/supplier/auto-matching" className={buttonVariants({ variant: "outline", size: "sm" })}>Edit Matching Preferences</Link>
                  <Link href={`/suppliers/${app.id}?preview=1`} target="_blank" rel="noopener" className={buttonVariants({ variant: "outline", size: "sm" })}>
                    Preview Store<span className="sr-only"> (opens in a new tab)</span>
                  </Link>
                </nav>
              </>
            )}
            {holdGate && (
              <Notice tone="warn">
                <p className="font-medium">{holdGate.title}</p>
                <p>{holdGate.text}</p>
                {app.history[0]?.reason && <p>Reason: {app.history[0].reason}</p>}
                <Link href={holdGate.action.href} className={buttonVariants({ size: "sm", className: "mt-2" })}>
                  {holdGate.action.label}
                </Link>
              </Notice>
            )}
            {app.status !== "verified" && <Card>
              <CardHeader>
                <CardTitle>{app.businessName}</CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col gap-3">
                <p className="text-sm">{app.description}</p>
                <div className="flex flex-col">
                  <Row k="Legal name" v={app.legalName} />
                  <Row k="Category" v={categoryName(app.categorySlug)} />
                  <Row k="City, province" v={`${app.city}, ${app.province}`} />
                  <Row k="Minimum order quantity" v={qty(app.moq)} />
                  <Row k="Typical lead days" v={`${app.leadDays} days`} />
                </div>
              </CardContent>
            </Card>}
            {app.status === "verified" && shipping && (
              <Card>
                <CardHeader>
                  <CardTitle>Fallback Delivery Fees</CardTitle>
                </CardHeader>
                <CardContent>
                  <ShippingRatesForm rates={shipping.rates} flatFeeCentavos={shipping.flatFeeCentavos} />
                </CardContent>
              </Card>
            )}
            {app.status === "verified" && ninjavan && (
              <Card id="ninjavan" className="scroll-mt-20">
                <CardHeader>
                  <CardTitle>Courier Pickup</CardTitle>
                </CardHeader>
                <CardContent>
                  <NinjaVanCard pickup={ninjavan.pickup} vehicles={vehicles} addresses={addresses} />
                </CardContent>
              </Card>
            )}
          </>
        )}

        {app && (
          <Card>
            <CardHeader>
              <CardTitle>Store Logo</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-4 sm:flex-row sm:items-center">
              <AvatarUpload kind="logo" ownerId={app.id} name={app.businessName} url={app.logoUrl} />
              <div className="flex flex-col gap-2 text-sm text-muted-foreground">
                <p>
                  Shown to buyers on your storefront and in supplier listings. JPG, PNG or WebP, up to 2 MB. A square
                  image works best.
                </p>
                {/* setAvatar copies the account picture to the logo (owner decision 2026-12); a logo change does not touch the picture. */}
                <p>
                  Your account picture is also your store logo: changing the picture on your{" "}
                  <Link href="/supplier/account" className="text-primary underline">
                    Account
                  </Link>{" "}
                  page replaces this logo.
                </p>
              </div>
            </CardContent>
          </Card>
        )}

        {app && (
          <Card>
            <CardHeader>
              <CardTitle>Verification Documents</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              {app.documents.length === 0 ? (
                <p className="text-sm text-muted-foreground">No documents uploaded yet.</p>
              ) : (
                <div className="flex flex-col">
                  {app.documents.map((d) => (
                    <Row
                      key={d.id}
                      k={SUPPLIER_DOCUMENT_KINDS[d.kind]}
                      v={
                        <>
                          {urls[d.storagePath] ? (
                            <a href={urls[d.storagePath]} target="_blank" rel="noopener noreferrer" className="text-primary underline">
                              {d.fileName}
                            </a>
                          ) : (
                            d.fileName
                          )}{" "}
                          ({date(d.createdAt)})
                        </>
                      }
                    />
                  ))}
                </div>
              )}
              {canEdit ? (
                // key: after an upload the refresh preselects the next missing document.
                <DocumentUpload key={missing[0] ?? "other"} supplierId={app.id} defaultKind={missing[0] ?? "other"} />
              ) : (
                missing.length > 0 && (
                  <p className="text-sm text-muted-foreground">
                    Still missing: {missingText}. Uploads are closed{reviewing ? " while BUYSON reviews your application" : ""}.{" "}
                    <Link href="/contact" className="text-primary underline">
                      Contact BUYSON support
                    </Link>{" "}
                    to add a document.
                  </p>
                )
              )}
            </CardContent>
          </Card>
        )}

        <Notice tone="warn">
          Verification is an onboarding review only, not a quality guarantee. Upload your DTI/SEC registration, BIR
          certificate, business permit and a valid ID so we can verify you. Uploaded files are private to you and BUYSON
          verifiers and can&apos;t be deleted.
        </Notice>
      </div>
    </>
  );
}
