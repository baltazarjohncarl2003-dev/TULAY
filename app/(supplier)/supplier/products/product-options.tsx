"use client";

import { PlusIcon, Trash2Icon } from "lucide-react";
import { useRef, useState } from "react";
import { rememberSubmission } from "@/lib/form-snapshot";
import { z } from "zod";
import { useServerAction } from "@/components/form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { setStock, setVariants } from "@/lib/actions/orders";
import type { ProductVariant } from "@/lib/types";
import { MAX_QUANTITY } from "@/lib/validation/forms";

// Client checks mirror the server rules in lib/actions/orders.ts; the server checks again.
const MAX_OPTIONS = 50;

const optionRowsSchema = z
  .array(
    z.object({
      name: z.string().trim().min(1, "Every option needs a name").max(80, "Keep option names to 80 characters"),
      priceDelta: z.string().trim().regex(/^-?(\d+(\.\d{1,2})?)?$/, "Price change like 5.00 or -5.00"),
    }),
  )
  .max(MAX_OPTIONS, `At most ${MAX_OPTIONS} options`);

const stockSchema = z
  .string()
  .trim()
  .regex(/^\d*$/, "Stock is a whole number of 0 or more")
  .refine((s) => s === "" || Number(s) <= MAX_QUANTITY, "Stock is too large");

/** Signed centavos to peso text without floats: -500 -> "-5.00", 1250 -> "12.50". */
function pesosText(c: number): string {
  const abs = Math.abs(c);
  const text = `${Math.trunc(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
  return c < 0 ? `-${text}` : text;
}

export function ProductOptions({
  productId,
  variants,
  stock,
  canList,
}: {
  productId: string;
  variants: ProductVariant[];
  stock: number | null;
  canList: boolean;
}) {
  return (
    <section className="flex min-w-0 flex-col gap-5 rounded-lg border bg-surface p-3 sm:p-4">
      <h3 className="text-card-title">Options and Stock</h3>
      <OptionsEditor productId={productId} variants={variants} canList={canList} />
      <StockEditor productId={productId} variants={variants} stock={stock} canList={canList} />
    </section>
  );
}

type OptionRow = { key: number; name: string; priceDelta: string };

function OptionsEditor({
  productId,
  variants,
  canList,
}: {
  productId: string;
  variants: ProductVariant[];
  canList: boolean;
}) {
  const [rows, setRows] = useState<OptionRow[]>(() =>
    variants.map((v, i) => ({ key: i, name: v.name, priceDelta: pesosText(v.priceDeltaCentavos) })),
  );
  const snapshot = JSON.stringify(rows);
  const [savedRows, setSavedRows] = useState(snapshot);
  const [nextKey, setNextKey] = useState(variants.length);
  const [error, setError] = useState<string | null>(null);
  const { run, pending } = useServerAction();
  const editor = useRef<HTMLDivElement>(null);

  function save() {
    const parsed = optionRowsSchema.safeParse(rows);
    const names = rows.map((r) => r.name.trim());
    const message = !parsed.success
      ? parsed.error.issues[0].message
      : new Set(names).size !== names.length
        ? "Option names must be unique"
        : null;
    setError(message);
    if (message) return;
    const saved = rememberSubmission(editor.current);
    run(
      () => setVariants(productId, rows.map((r) => ({ name: r.name, priceDelta: r.priceDelta }))),
      "Options saved",
      () => { saved(); setSavedRows(snapshot); },
    );
  }

  return (
    <div ref={editor} data-unsaved={savedRows !== snapshot} className="flex flex-col gap-3">
      <p className="text-xs text-muted-foreground">
        Options such as size or colour. The price change is added to the listing price, e.g. 5.00 or -5.00.
      </p>
      {rows.map((r, i) => (
        <div key={r.key} className="grid min-w-0 grid-cols-[minmax(0,1fr)_2.75rem] gap-2 rounded-lg border bg-card p-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_2.75rem]">
          <Input
            aria-label={`Option ${i + 1} name`}
            maxLength={80}
            placeholder="Size or colour"
            className="min-h-11"
            disabled={pending || !canList}
            value={r.name}
            onChange={(e) => setRows((rs) => rs.map((x) => (x.key === r.key ? { ...x, name: e.target.value } : x)))}
          />
          <Input
            aria-label={`Option ${i + 1} price change (PHP)`}
            inputMode="decimal"
            placeholder="0.00"
            className="col-start-1 row-start-2 min-h-11 sm:col-start-auto sm:row-start-auto"
            disabled={pending || !canList}
            value={r.priceDelta}
            onChange={(e) =>
              setRows((rs) => rs.map((x) => (x.key === r.key ? { ...x, priceDelta: e.target.value } : x)))
            }
          />
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="col-start-2 row-span-2 row-start-1 size-11 sm:col-start-auto sm:row-span-1 sm:row-start-auto"
            disabled={pending || !canList}
            aria-label={`Remove option ${i + 1}`}
            onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))}
          >
            <Trash2Icon />
          </Button>
        </div>
      ))}
      {error && (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="min-h-11"
          disabled={rows.length >= MAX_OPTIONS || pending || !canList}
          onClick={() => {
            setRows((rs) => [...rs, { key: nextKey, name: "", priceDelta: "" }]);
            setNextKey(nextKey + 1);
          }}
        >
          <PlusIcon /> Add option
        </Button>
        <Button type="button" className="min-h-11" disabled={pending || !canList || savedRows === snapshot} onClick={save}>
          Save options
        </Button>
      </div>
    </div>
  );
}

function StockEditor({
  productId,
  variants,
  stock,
  canList,
}: {
  productId: string;
  variants: ProductVariant[];
  stock: number | null;
  canList: boolean;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-3 border-t pt-4">
      <h4 className="text-sm font-semibold">Stock</h4>
      <p className="text-xs text-muted-foreground">
        Units on hand. Leave blank for made-to-order items, which are not stock-tracked.
      </p>
      {variants.length ? (
        variants.map((v) => (
          <StockInput
            key={`${v.id}:${v.stock}`}
            productId={productId}
            variantId={v.id}
            label={v.name}
            initial={v.stock}
            canList={canList}
          />
        ))
      ) : (
        <StockInput key={`listing:${stock}`} productId={productId} variantId={null} label="This listing" initial={stock} canList={canList} />
      )}
    </div>
  );
}

function StockInput({
  productId,
  variantId,
  label,
  initial,
  canList,
}: {
  productId: string;
  variantId: string | null;
  label: string;
  initial: number | null;
  canList: boolean;
}) {
  const [value, setValue] = useState(initial === null ? "" : String(initial));
  const [error, setError] = useState<string | null>(null);
  const { run, pending } = useServerAction();
  const editor = useRef<HTMLDivElement>(null);

  function save() {
    const parsed = stockSchema.safeParse(value);
    if (!parsed.success) {
      setError(parsed.error.issues[0].message);
      return;
    }
    setError(null);
    // `initial` is the stock the server last showed; the database refuses the save if a sale changed it since.
    run(() => setStock(productId, variantId, parsed.data, initial), "Stock updated", rememberSubmission(editor.current));
  }

  return (
    <div ref={editor} className="flex flex-col gap-1">
      <div className="grid min-w-0 gap-2 sm:grid-cols-[minmax(0,1fr)_9rem_auto] sm:items-center">
        <span className="min-w-0 text-sm break-words">{label}</span>
        <Input
          aria-label={`Stock for ${label}`}
          inputMode="numeric"
          placeholder="Not tracked"
          className="min-h-11"
          disabled={pending || !canList}
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
        <Button type="button" className="min-h-11" variant="outline" disabled={pending || !canList} onClick={save}>
          Save stock
        </Button>
      </div>
      {error && (
        <p className="text-xs text-destructive" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
