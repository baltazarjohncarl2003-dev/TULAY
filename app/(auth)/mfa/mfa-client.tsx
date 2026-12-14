"use client";

import Image from "next/image";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Notice } from "@/components/common";
import { Field, useServerForm } from "@/components/form";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { loginCodeSchema } from "@/lib/validation/forms";
import { signOut } from "../login/actions";
import { enrollTotp, verifyTotp } from "./actions";

type Enrolment = { factorId: string; qrCode: string; secret: string };

/**
 * `factorId` is the account's verified authenticator, or null when none is set up yet. An admin without one cannot
 * enrol here (actions.ts refuses it), so the setup button is not offered to them.
 */
export function MfaClient({ factorId, isAdmin, next }: { factorId: string | null; isAdmin: boolean; next: string | null }) {
  const [enrolment, setEnrolment] = useState<Enrolment | null>(null);
  const [starting, startTransition] = useTransition();
  const activeFactor = factorId ?? enrolment?.factorId ?? null;
  const adminWithoutFactor = isAdmin && !factorId;
  const form = useServerForm(loginCodeSchema, (raw) => verifyTotp({ ...raw, factorId: activeFactor, next }), "Verified");

  function startEnrolment() {
    startTransition(async () => {
      const res = await enrollTotp();
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setEnrolment({ factorId: res.factorId, qrCode: res.qrCode, secret: res.secret });
    });
  }

  return (
    <Card>
      <CardHeader className="gap-2">
        <h1 className="text-title tracking-tight">Two-Step Verification</h1>
        <CardDescription>
          {factorId
            ? "Enter the 6-digit code from your authenticator app."
            : adminWithoutFactor
              ? "This admin account has no authenticator app set up, so the admin area cannot open."
              : "Set up an authenticator app (Google Authenticator, Microsoft Authenticator, 1Password...). An account needs one before it can be given an admin role."}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {adminWithoutFactor && (
          <Notice tone="warn">Ask a super admin for help. For security, an admin account cannot set up its authenticator here.</Notice>
        )}
        {!activeFactor && !adminWithoutFactor && (
          <Button onClick={startEnrolment} disabled={starting}>
            Set Up Authenticator App
          </Button>
        )}
        {enrolment && (
          <div className="flex flex-col items-center gap-2 text-center text-sm">
            <p>Scan this code with your authenticator app, then enter the 6-digit code it shows.</p>
            <Image src={enrolment.qrCode} alt="Authenticator QR code" width={180} height={180} unoptimized />
            <p className="text-muted-foreground">
              Can&apos;t scan? Enter this key: <code className="break-all text-foreground">{enrolment.secret}</code>
            </p>
          </div>
        )}
        {activeFactor && (
          <form onSubmit={form.onSubmit} noValidate className="flex flex-col gap-4">
            <Field label="Six-digit code" name="code" errors={form.errors}>
              <Input
                id="code"
                name="code"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                placeholder="000000"
                className="text-center text-lg tracking-[0.4em]"
              />
            </Field>
            <Button type="submit" disabled={form.pending}>
              Verify and Continue
            </Button>
          </form>
        )}
        <form action={signOut}>
          <Button type="submit" variant="outline" className="w-full">
            Sign Out
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
