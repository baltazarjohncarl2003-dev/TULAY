"use client";

import Link from "next/link";
import { AvatarUpload } from "@/components/avatar-upload";
import { StatusPill } from "@/components/common";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Field, useServerForm } from "@/components/form";
import { saveProfile } from "@/lib/actions/account";
import type { Profile, Role } from "@/lib/types";
import { date } from "@/lib/format";
import { accountSectionSchemas } from "@/lib/validation/forms";

const COMPLETION_FIELDS: [keyof Profile, string][] = [
  ["phone", "contact mobile"],
  ["businessName", "business name"],
  ["industry", "industry"],
  ["city", "city"],
  ["province", "province"],
  ["about", "about"],
];

// Buyers see "About your business" as optional, so it does not count against them.
const BUYER_COMPLETION_FIELDS = COMPLETION_FIELDS.filter(([key]) => key !== "about");

export function profileCompletion(p: Profile, fields = COMPLETION_FIELDS) {
  const missing = fields.filter(([key]) => !String(p[key] ?? "").trim()).map(([, label]) => label);
  const total = fields.length;
  const done = total - missing.length;
  return { done, total, pct: Math.round((done * 100) / total), missing };
}

export function AccountForm({
  profile,
  role,
  section = "all",
}: {
  profile: Profile;
  role: Role;
  section?: "all" | "personal" | "business";
}) {
  const { errors, onSubmit, pending } = useServerForm(accountSectionSchemas[section], (raw) => saveProfile(raw, section), "Profile saved");
  const buyer = role === "buyer";
  const seller = role === "supplier";
  // Staff accounts keep personal details only: no business fields, completion meter or trading copy (F-ADM-023).
  const admin = role === "admin";
  const completion = profileCompletion(profile, buyer ? BUYER_COMPLETION_FIELDS : COMPLETION_FIELDS);
  const personal = section !== "business";
  const business = section !== "personal";
  // "personal" and "business" are the buyer pages; "all" is the seller and admin page (Stage D wording).
  const copy = {
    all: { title: "Personal and Business Details", submit: "Save Profile" },
    personal: { title: "Personal Details", submit: "Save Details" },
    business: { title: "Business Details", submit: "Save Business Details" },
  }[section];
  // Business view and selling accounts speak as the company (owner's V2 list, item 16).
  const heading = section === "business" || role === "supplier" ? profile.businessName || profile.name : profile.name;

  return (
    <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
      <Card>
        <CardContent className="flex flex-col items-center gap-3 text-center">
          <AvatarUpload ownerId={profile.id} name={heading} url={profile.avatarUrl} />
          {/* setAvatar also copies the picture to the store logo when the account sells (owner decision 2026-12). */}
          {buyer && (
            <p className="text-xs text-muted-foreground">If you also sell on BUYSON, this picture is your store logo too.</p>
          )}
          {seller && (
            <p className="text-xs text-muted-foreground">This picture is also your store logo: changing it replaces the logo on your storefront.</p>
          )}
          <h2 className="text-lg font-semibold">{heading}</h2>
          <p className="text-sm break-all text-muted-foreground">{profile.email}</p>
          <div className="flex flex-wrap justify-center gap-2">
            {/* One account buys and sells, so buyers get no account-type pill. */}
            {!buyer && (
              <span className="rounded-full bg-accent px-2.5 py-0.5 text-xs font-medium text-accent-foreground">
                {seller ? "Seller" : "Admin"}
              </span>
            )}
            <StatusPill status={profile.status} />
          </div>
          <div className="w-full border-t pt-4 text-sm text-muted-foreground">
            <p>
              {profile.updatedAt ? `Last updated: ${date(profile.updatedAt)}` : "Verified email sign-in enabled"}
            </p>
            <p className="mt-2">
              {buyer ? "Your sign-in email cannot be changed here." : "Your account type and sign-in email cannot be changed here."}
            </p>
          </div>
          {!admin && (
            <div className="w-full text-left text-sm">
              <p id="profile-completion-label" className="font-medium">Profile {completion.pct}% complete</p>
              <progress
                aria-labelledby="profile-completion-label"
                max={completion.total}
                value={completion.done}
                className="mt-1 h-2 w-full"
              />
              {completion.missing.length > 0 && (
                <p className="mt-1 text-muted-foreground">Add: {completion.missing.join(", ")}</p>
              )}
            </div>
          )}
          {seller && (
            <Link href="/supplier/profile" className={buttonVariants({ variant: "outline" })}>
              Edit Store Profile
            </Link>
          )}
          {role === "buyer" && section === "personal" && (
            <Link href="/buyer/profile" className={buttonVariants({ variant: "outline" })}>
              Edit Business Details
            </Link>
          )}
          {role === "buyer" && section === "business" && (
            <Link href="/buyer/account" className={buttonVariants({ variant: "outline" })}>
              Edit Personal Details
            </Link>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{copy.title}</CardTitle>
          <CardDescription>
            {admin ? (
              "Your BUYSON staff account details."
            ) : section === "business" ? (
              "Suppliers you order from or select for a quote request see your business name and location so they can quote and fulfil the order."
            ) : seller ? (
              <>
                Your details as the account holder. Buyers see your store as set on your Store Profile, not these details.
                When you buy on BUYSON, suppliers you order from or select for a quote request see your name, business
                name, email and mobile number so they can fulfil the order. Nobody else sees them. See our{" "}
                <Link href="/privacy" className="text-primary underline">
                  privacy notice
                </Link>
                .
              </>
            ) : (
              <>
                Suppliers you order from or select for a quote request see your name, business name, email and mobile number so they
                can fulfil the order. Nobody else sees them. See our{" "}
                <Link href="/privacy" className="text-primary underline">
                  privacy notice
                </Link>
                .
              </>
            )}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={onSubmit} noValidate className="grid gap-4 sm:grid-cols-2">
            {personal && (
              <Field label="Full name" name="name" errors={errors}>
                <Input id="name" name="name" autoComplete="name" defaultValue={profile.name} required />
              </Field>
            )}
            {personal && (
              <Field label="Verified email (read-only)" name="email">
                <Input id="email" type="email" value={profile.email} readOnly />
              </Field>
            )}
            {personal && (
              <Field label="Contact mobile" name="phone" errors={errors}>
                <Input id="phone" name="phone" type="tel" placeholder="09XXXXXXXXX" defaultValue={profile.phone} />
              </Field>
            )}
            {business && (
              <Field
                label={buyer || seller ? "Business name" : "Business / store name"}
                name="businessName"
                errors={errors}
                hint={seller ? "Used when you buy. Your store's name is the trading name on your Store Profile." : undefined}
              >
                <Input id="businessName" name="businessName" placeholder={seller ? undefined : "Optional for individual buyers"} defaultValue={profile.businessName} />
              </Field>
            )}
            {business && (
              <Field label="Industry" name="industry" errors={errors}>
                <Input id="industry" name="industry" placeholder="e.g. Food and beverage" defaultValue={profile.industry} />
              </Field>
            )}
            {business && (
              <Field label="City / municipality" name="city" errors={errors}>
                <Input id="city" name="city" placeholder="e.g. Quezon City" defaultValue={profile.city} />
              </Field>
            )}
            {business && (
              <Field label="Province / region" name="province" errors={errors}>
                <Input id="province" name="province" placeholder="e.g. Metro Manila" defaultValue={profile.province} />
              </Field>
            )}
            {business && (
              <Field label="Business website (HTTPS)" name="website" errors={errors}>
                <Input id="website" name="website" type="url" placeholder="https://" defaultValue={profile.website} />
              </Field>
            )}
            {business && (
              <Field label="About your business (optional)" name="about" errors={errors} className="sm:col-span-2">
                <Textarea id="about" name="about" placeholder={seller ? "Describe your business" : "Describe your business and sourcing interests"} defaultValue={profile.about} />
              </Field>
            )}
            <div className="flex flex-col gap-2 sm:col-span-2 sm:flex-row sm:items-center sm:justify-between">
              <Button type="submit" disabled={pending}>{copy.submit}</Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
