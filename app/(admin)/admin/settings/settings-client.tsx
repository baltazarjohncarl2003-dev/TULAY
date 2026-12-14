"use client";

import { useRef, useState } from "react";
import { z } from "zod";
import { Notice } from "@/components/common";
import { ConfirmDialog } from "@/components/confirm-button";
import { Field, NativeSelect, useServerAction, useServerForm } from "@/components/form";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { CommissionRow, SettingRow } from "@/lib/data/admin";
import { CATEGORIES } from "@/lib/categories";
import { centavosToInput, date, dateTime, php, sentence, toCentavos } from "@/lib/format";
import { percentLabel } from "@/lib/offers";
import {
  addBannedTerm,
  addCommissionSchedule,
  addSearchSynonym,
  removeBannedTerm,
  removeSearchSynonym,
  updateSetting,
} from "@/lib/actions/admin";
import { commissionScheduleSchema, settingSchema } from "@/lib/validation/forms";

/** What this admin may change here (the database enforces the same sub-roles). */
export type SettingsCan = { settings: boolean; schedule: boolean; synonyms: boolean };

export function SettingsClient({
  settings,
  schedules,
  synonyms,
  bannedTerms,
  can,
}: {
  settings: SettingRow[];
  schedules: CommissionRow[];
  synonyms: { term: string; synonym: string }[];
  bannedTerms: string[];
  can: SettingsCan;
}) {
  // Each admin sees only the cards their roles can change (super admin: all of them).
  return (
    <>
      {can.settings && (
        <Card>
          <CardHeader>
            <CardTitle>Platform Settings</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-6">
            {settings.map((s) => (
              <SettingForm key={s.key} setting={s} />
            ))}
          </CardContent>
        </Card>
      )}

      {can.schedule && (
        <Card>
          <CardHeader>
            <CardTitle>Commission Schedule</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-6">
            {schedules.length === 0 ? (
              <p className="text-sm text-muted-foreground">No commission steps yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Starts</TableHead>
                      <TableHead>Category</TableHead>
                      <TableHead>Rate</TableHead>
                      <TableHead>Note</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {schedules.map((c) => (
                      <TableRow key={c.id}>
                        <TableCell>{date(c.startsAt)}</TableCell>
                        <TableCell>{c.categoryName ?? "All categories"}</TableCell>
                        <TableCell>{percentLabel(c.rateBps)}</TableCell>
                        <TableCell>{c.note}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
            <p className="text-xs text-muted-foreground">
              Steps can only start in the future and are never edited. The rate in force at checkout is frozen on each
              order.
            </p>
            <AddScheduleForm />
          </CardContent>
        </Card>
      )}

      {can.synonyms && (
        <>
          <SynonymsCard synonyms={synonyms} />
          {/* Same verifier role as synonyms. */}
          <BannedTermsCard terms={bannedTerms} />
        </>
      )}
    </>
  );
}

const bannedFormSchema = z.object({ bannedTerm: z.string().trim().min(2, "At least 2 characters").max(60) });

function BannedTermsCard({ terms }: { terms: string[] }) {
  const { errors, onSubmit, pending } = useServerForm(bannedFormSchema, addBannedTerm, "Banned item added");
  const { run, pending: removing } = useServerAction();
  return (
    <Card>
      <CardHeader>
        <CardTitle>Banned Items</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <p className="text-xs text-muted-foreground">
          Listings and RFQs that mention these words or phrases are refused, and BUYSON AI drops them from searches.
          Whole words only (plurals included), so avoid short words like &quot;gun&quot; that sit inside normal
          products such as &quot;glue gun&quot;.
        </p>
        {terms.length === 0 ? (
          <p className="text-sm text-muted-foreground">No banned items.</p>
        ) : (
          <ul className="flex flex-wrap gap-2 text-sm">
            {terms.map((term) => (
              <li key={term} className="flex items-center gap-2 rounded-lg border py-1 pr-1 pl-3">
                {term}
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={removing}
                  aria-label={`Remove ${term}`}
                  onClick={() => run(() => removeBannedTerm({ bannedTerm: term }), "Banned item removed")}
                >
                  Remove
                </Button>
              </li>
            ))}
          </ul>
        )}
        <form onSubmit={onSubmit} noValidate className="grid gap-4 sm:grid-cols-3 sm:items-end">
          <Field label="Word or phrase" name="bannedTerm" errors={errors}>
            <Input id="bannedTerm" name="bannedTerm" maxLength={60} />
          </Field>
          <Button type="submit" disabled={pending}>
            Add Banned Item
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

/** The typed number in plain units, so 5000 bps is never mistaken for 5000%. */
function unitHint(key: string, text: string): string | null {
  if (!/^\d{1,12}$/.test(text)) return null;
  const n = Number(text);
  if (key.endsWith("_bps")) return `${percentLabel(n)} (10000 = 100%)`;
  if (key.endsWith("_centavos")) return `${php(n)}${n === 0 ? " (off until set)" : ""}`;
  return /_(days|hours|minutes)$/.exec(key)?.[1] ?? null;
}

// The unit the value is typed in, said in the label instead of a raw key suffix.
const UNIT_SUFFIX: [RegExp, string][] = [
  [/_centavos$/, " (₱)"],
  [/_bps$/, " (basis points, 100 = 1%)"],
];
/** "fee_card_bps" -> "Fee card (basis points, 100 = 1%)"; "cod_max_order_centavos" -> "COD max order (₱)". */
function settingLabel(key: string): string {
  const unit = UNIT_SUFFIX.find(([re]) => re.test(key));
  const base = sentence(unit ? key.replace(unit[0], "") : key).replace(/\b(cod|ai|rfq|qrph)\b/gi, (w) => (w.toLowerCase() === "qrph" ? "QR Ph" : w.toUpperCase()));
  return base + (unit?.[1] ?? "");
}

const OPEN_ITEM = /^OPEN ITEM[^:]*:\s*/;
/** Database descriptions of money settings speak in centavos; the field is in pesos, so drop that wording. */
function pesoWording(text: string): string {
  return text
    .replace(/\s*\((?:in centavos)\)|\s+in centavos/gi, "")
    .replace(/\s*\(?\b\d[\d,]* = PHP [\d,.]*\d\)?\.?/g, "")
    .replace(/\s+([,.])/g, "$1");
}
// Fees and COD move buyers' and suppliers' money, so saving them asks first.
const NEEDS_CONFIRM = /^(fee_|cod_)|_centavos$/;

function SettingForm({ setting }: { setting: SettingRow }) {
  const { key, value, description, updatedAt } = setting;
  const { errors, onSubmit, pending } = useServerForm(settingSchema, updateSetting, "Setting saved");
  // Money settings are typed in pesos and sent as whole centavos (F-ADM-019); the server still checks the value.
  const money = key.endsWith("_centavos") && typeof value === "number";
  const [text, setText] = useState(typeof value === "string" ? value : money ? centavosToInput(value) : String(value));
  // Shown only after a save attempt, so typing "12." is not flagged mid-entry.
  const [tried, setTried] = useState(false);
  let sent = text;
  let moneyError: string | null = null;
  if (money) {
    try {
      const c = toCentavos(text);
      if (c === null) moneyError = "Enter an amount in pesos, like 50.00.";
      else if (c > 2147483647) moneyError = "At most ₱21,474,836.47.";
      else sent = String(c);
    } catch {
      moneyError = "Enter an amount in pesos, like 50.00.";
    }
  }
  const [asking, setAsking] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const confirmed = useRef(false);
  const open = OPEN_ITEM.test(description);
  const name = settingLabel(key);
  const converted = typeof value === "number" && !money ? unitHint(key, text) : null;
  const hint = `${(money ? pesoWording(description) : description).replace(OPEN_ITEM, "")}${converted ? ` Now: ${converted}.` : ""} Last changed ${dateTime(updatedAt)}.`;
  // CLAUDE.md: COD is off (cod_max_order_centavos = 0) by owner decision; any other value turns it on.
  const codOn = key === "cod_max_order_centavos" && /^\d+$/.test(sent) && Number(sent) > 0;

  // The first submit of a fee or COD setting only opens the confirmation; its button submits for real.
  function submit(e: React.FormEvent<HTMLFormElement>) {
    if (moneyError) {
      e.preventDefault();
      setTried(true);
      return;
    }
    if (NEEDS_CONFIRM.test(key) && !confirmed.current) {
      e.preventDefault();
      setAsking(true);
      return;
    }
    confirmed.current = false;
    onSubmit(e);
  }

  return (
    <form ref={formRef} onSubmit={submit} noValidate className="flex flex-col gap-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <input type="hidden" name="key" value={key} />
        {money && <input type="hidden" name="value" value={sent} />}
        {/* Field ids follow its `name`; the input keeps name="value" for the action, so errors are re-keyed to this setting. */}
        <Field label={name} name={key} hint={hint} errors={errors.value ? { [key]: errors.value } : moneyError && tried ? { [key]: [moneyError] } : undefined} className="flex-1">
          <Input
            id={key}
            name={money ? undefined : "value"}
            value={text}
            onChange={(e) => setText(e.target.value)}
            inputMode={money ? "decimal" : typeof value === "number" ? "numeric" : undefined}
            placeholder={money ? "0.00" : undefined}
          />
        </Field>
        {open && <Badge variant="outline">Open item</Badge>}
        <Button type="submit" disabled={pending}>
          Save<span className="sr-only"> {name}</span>
        </Button>
      </div>
      {codOn && (
        <Notice tone="warn">
          Any amount above 0 turns cash on delivery on. COD is off by owner decision; turning it on needs a new owner
          decision.
        </Notice>
      )}
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        title={`Change ${name}?`}
        confirmLabel="Save Change"
        pending={pending}
        onConfirm={() => {
          confirmed.current = true;
          formRef.current?.requestSubmit();
        }}
      >
        <p>
          New value: <strong>{money && sent ? php(Number(sent)) : text.trim() || "(empty)"}</strong>
          {converted ? ` (${converted})` : ""}. It applies as soon as it is saved.
        </p>
        {codOn && <p className="mt-2 font-medium">This turns cash on delivery on, which needs a new owner decision.</p>}
      </ConfirmDialog>
    </form>
  );
}

const synonymFormSchema = z.object({
  term: z.string().trim().min(2, "At least 2 characters").max(60),
  synonym: z.string().trim().min(2, "At least 2 characters").max(60),
});

function SynonymsCard({ synonyms }: { synonyms: { term: string; synonym: string }[] }) {
  const { errors, onSubmit, pending } = useServerForm(synonymFormSchema, addSearchSynonym, "Synonym added");
  const { run, pending: removing } = useServerAction();
  return (
    <Card>
      <CardHeader>
        <CardTitle>Search Synonyms</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <p className="text-xs text-muted-foreground">
          Two words that should find each other in marketplace search, such as tarp and tarpaulin.
        </p>
        {synonyms.length === 0 ? (
          <p className="text-sm text-muted-foreground">No synonyms yet.</p>
        ) : (
          <ul className="flex flex-col gap-2 text-sm">
            {synonyms.map((x) => (
              <li key={`${x.term}~${x.synonym}`} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-2">
                <span>
                  {x.term} <span aria-hidden="true">↔</span> {x.synonym}
                </span>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={removing}
                  aria-label={`Remove ${x.term} and ${x.synonym}`}
                  onClick={() => run(() => removeSearchSynonym(x), "Synonym removed")}
                >
                  Remove
                </Button>
              </li>
            ))}
          </ul>
        )}
        <form onSubmit={onSubmit} noValidate className="grid gap-4 sm:grid-cols-3 sm:items-end">
          <Field label="Word" name="term" errors={errors}>
            <Input id="term" name="term" maxLength={60} />
          </Field>
          <Field label="Also finds" name="synonym" errors={errors}>
            <Input id="synonym" name="synonym" maxLength={60} />
          </Field>
          <Button type="submit" disabled={pending}>
            Add Synonym
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

function AddScheduleForm() {
  const key = useRef<string | null>(null); // one key per step, reused if the submit is retried
  const { errors, onSubmit, pending } = useServerForm(
    commissionScheduleSchema,
    (raw) => addCommissionSchedule(raw, (key.current ??= crypto.randomUUID())),
    "Commission step scheduled",
    () => {
      key.current = null;
    },
  );
  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4 sm:grid-cols-2">
      <Field label="Rate (%)" name="ratePercent" errors={errors}>
        <Input id="ratePercent" name="ratePercent" inputMode="decimal" placeholder="0.00" />
      </Field>
      <Field label="Starts on (Philippine time, midnight)" name="startsOn" errors={errors}>
        <Input id="startsOn" name="startsOn" type="date" />
      </Field>
      <Field label="Category" name="categorySlug" errors={errors}>
        <NativeSelect id="categorySlug" name="categorySlug" defaultValue="">
          <option value="">All categories</option>
          {CATEGORIES.filter((c) => c.parentSlug === null).map((c) => (
            <option key={c.slug} value={c.slug}>
              {c.name}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <Field label="Note (optional)" name="note" errors={errors}>
        <Input id="note" name="note" maxLength={300} />
      </Field>
      <div className="sm:col-span-2">
        <Button type="submit" disabled={pending}>
          Schedule Step
        </Button>
      </div>
    </form>
  );
}
