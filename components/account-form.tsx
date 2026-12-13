"use client";

import Link from "next/link";
import { AvatarUpload } from "@/components/avatar-upload";
import { StatusPill } from "@/components/common";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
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

export function profileCompletion(p: Profile) {
  const missing = COMPLETION_FIELDS.filter(([key]) => !String(p[key] ?? "").trim()).map(([, label]) => label);
  const total = COMPLETION_FIELDS.length;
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
  const completion = profileCompletion(profile);
  const personal = section !== "business";
  const business = section !== "personal";
  const title = { all: "Account details", personal: "Personal details", business: "Business profile" }[section];
  // Business view and selling accounts speak as the company (owner's V2 list, item 16).
  const heading = section === "business" || role === "supplier" ? profile.businessName || profile.name : profile.name;

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,17rem)_minmax(0,1fr)]">
      <Card>
        <CardContent className="flex flex-col items-center gap-3 text-center">
          <AvatarUpload ownerId={profile.id} name={heading} url={profile.avatarUrl} />
          {role !== "admin" && <p className="text-meta text-muted-foreground">Changing your photo also updates your store logo if you have a store.</p>}
          <h2 className="text-lg font-semibold">{heading}</h2>
          <p className="text-sm break-all text-muted-foreground">{profile.email}</p>
          <div className="flex flex-wrap justify-center gap-2">
            <span className="rounded-full bg-accent px-2.5 py-0.5 text-xs font-medium text-accent-foreground capitalize">
              {role === "supplier" ? "Seller" : role}
            </span>
            <StatusPill status={profile.status} />
          </div>
          <div className="w-full border-t pt-4 text-sm text-muted-foreground">
            <p>
              {profile.updatedAt ? `Last updated: ${date(profile.updatedAt)}` : "Verified email sign-in enabled"}
            </p>
            <p className="mt-2">Your account type and sign-in email cannot be changed here.</p>
          </div>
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
          {role === "supplier" && (
            <Link href="/supplier/profile" className={buttonVariants({ variant: "outline" })}>
              Edit storefront profile
            </Link>
          )}
          {role === "buyer" && section === "personal" && (
            <Link href="/buyer/profile" className={buttonVariants({ variant: "outline" })}>
              Edit business profile
            </Link>
          )}
          {role === "buyer" && section === "business" && (
            <Link href="/buyer/account" className={buttonVariants({ variant: "outline" })}>
              Edit personal details
            </Link>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <h1 className="text-title">{title}</h1>
          <CardDescription>
            {role === "admin" ? "Changes apply to your administrator account." : (
              <>
                These details are shared across your account. {role === "supplier"
                  ? "Edit your store profile separately to change what customers see."
                  : "Suppliers you select may see contact details to fulfill your order."}{" "}
                <Link href={role === "supplier" ? "/supplier/help/privacy" : "/privacy"} className="text-primary underline">Privacy notice</Link>
              </>
            )}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form data-track-defaults onSubmit={onSubmit} noValidate className="grid gap-4 sm:grid-cols-2">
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
              <Field label="Business / store name" name="businessName" errors={errors}>
                <Input id="businessName" name="businessName" placeholder="Optional for individual buyers" defaultValue={profile.businessName} />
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
                <Textarea id="about" name="about" placeholder="Describe your business and sourcing interests" defaultValue={profile.about} />
              </Field>
            )}
            <div className="flex flex-col gap-2 sm:col-span-2 sm:flex-row sm:items-center sm:justify-between">
              <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save changes"}</Button>
              <Button type="reset" variant="outline" className="ml-2" disabled={pending}>Cancel</Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
