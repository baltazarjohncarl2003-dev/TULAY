"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { ChevronDownIcon, ImageIcon, PaperclipIcon, XIcon } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
import { Notice } from "@/components/common";
import { Field, NativeSelect } from "@/components/form";
import { AttachmentList, type AttachmentItem } from "@/components/rfq-attachments";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { saveRfq } from "@/lib/actions/deals";
import { stripImageMetadata } from "@/lib/strip-image-metadata";
import type { RfqAttachment } from "@/lib/data/deals";
import { joinPost, splitPost } from "@/lib/rfq-post";
import type { Category, Product, Rfq } from "@/lib/types";
import { UNIT_LABEL } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  RFQ_FILE_MAX_BYTES,
  RFQ_FILE_MAX_COUNT,
  RFQ_FILE_TYPES,
  rfqDraftSchema,
  rfqSchema,
  unitSchema,
} from "@/lib/validation/forms";

type Errors = Record<string, string[] | undefined>;

type Values = {
  post: string;
  categorySlug: string;
  specs: string;
  quantity: string;
  unit: string;
  city: string;
  province: string;
  requiredBy: string;
  budget: string;
  deliveryPreference: string;
  needsBirInvoice: boolean;
  sharingConsent: boolean;
  publicBoard: boolean;
};

const BLANK: Values = {
  post: "",
  categorySlug: "",
  specs: "",
  quantity: "",
  unit: "pcs",
  city: "",
  province: "",
  requiredBy: "",
  budget: "",
  deliveryPreference: "any",
  needsBirInvoice: false,
  sharingConsent: false,
  publicBoard: false,
};

// Top-to-bottom order, so the first invalid field gets focus.
const FIELD_ORDER = ["post", "quantity", "unit", "city", "province", "requiredBy", "categorySlug", "specs", "budget", "deliveryPreference", "sharingConsent"];

const DELIVERY_LABELS: Record<string, string> = {
  any: "No preference",
  supplier_delivery: "The supplier delivers to me",
  buyer_pickup: "I will pick it up",
  third_party_freight: "A freight or cargo company",
};

const QUICK_DATES = [
  { label: "In 1 week", days: 7 },
  { label: "In 2 weeks", days: 14 },
  { label: "In 1 month", days: 30 },
];

/** Extension -> MIME type, for files the browser gives no type (e.g. .docx on Windows without Office). */
const EXT_TYPE: Record<string, string | undefined> = {
  ...Object.fromEntries(Object.entries(RFQ_FILE_TYPES).map(([mime, ext]) => [ext, mime])),
  jpeg: "image/jpeg",
};
/** The file's MIME type and storage extension when it may be attached, else null. */
function allowedType(file: File) {
  const type =
    file.type && file.type !== "application/octet-stream"
      ? file.type
      : (EXT_TYPE[file.name.split(".").pop()?.toLowerCase() ?? ""] ?? "");
  return Object.hasOwn(RFQ_FILE_TYPES, type) ? { type, ext: RFQ_FILE_TYPES[type as keyof typeof RFQ_FILE_TYPES] } : null;
}
const MAX_MB = RFQ_FILE_MAX_BYTES / 1024 / 1024;
const PHOTO_TYPES = "image/jpeg,image/png,image/webp";
const DOC_TYPES = ".pdf,.docx,.xlsx";

/** YYYY-MM-DD plus whole days, in UTC so the calendar date never shifts. */
function addDays(ymd: string, days: number) {
  const d = new Date(`${ymd}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * A file picked in this form, not uploaded yet: photos already cleaned of metadata. `source` identifies the
 * picked original (to skip duplicates), `type` is the checked MIME type, `url` a local preview for photos.
 */
type Picked = { key: string; source: string; file: File; type: string; ext: string; url: string | null };

type Author = { name: string; firstName: string; avatarUrl: string | null; city: string; province: string };

type Props = {
  categories: Category[];
  /** Made per request on the server; a new one resets the form on every navigation. */
  idempotencyKey: string;
  /** The draft or "needs information" request being edited, or null when creating. */
  existing: Rfq | null;
  /** ?product= prefill: a catalog product and its supplier's name. */
  product: { product: Product; supplierName: string } | null;
  /** ?need= prefill: BUYSON AI text. */
  need: string | null;
  /** Admin setting rfq_max_per_day, read on the server. */
  maxPerDay: number;
  /** Files already on the request being edited. */
  attachments: RfqAttachment[];
  author: Author;
};

/** Prefill from ?draft= (an existing RFQ), ?product= (a catalog product) or ?need= (BUYSON AI text). */
function prefill({ existing, product, need, author }: Pick<Props, "existing" | "product" | "need" | "author">): Values {
  if (existing) {
    const c = existing.budgetCentavos;
    return {
      post: joinPost(existing.product, existing.description),
      categorySlug: existing.categorySlug,
      specs: existing.specs,
      quantity: existing.quantity ? String(existing.quantity) : "",
      unit: existing.unit,
      city: existing.city,
      province: existing.province,
      requiredBy: existing.requiredBy,
      // Centavos to peso text without floats.
      budget: c === null ? "" : `${Math.trunc(c / 100)}.${String(c % 100).padStart(2, "0")}`,
      deliveryPreference: existing.deliveryPreference,
      needsBirInvoice: existing.needsBirInvoice,
      sharingConsent: existing.sharingConsent,
      publicBoard: existing.publicBoard,
    };
  }
  const base = { ...BLANK, city: author.city, province: author.province };
  if (product) {
    const p = product.product;
    return {
      ...base,
      post: joinPost(p.title, p.description),
      categorySlug: p.categorySlug,
      specs: `Reference supplier: ${product.supplierName}. Please quote specifications, price tiers, and delivery terms.`,
      quantity: String(p.moq),
      unit: p.unit,
    };
  }
  return need ? { ...base, post: need.slice(0, 2500) } : base;
}

export function RfqForm({ categories, idempotencyKey, existing, product, need, maxPerDay, attachments, author }: Props) {
  return (
    <RfqFormFields
      key={idempotencyKey}
      values={prefill({ existing, product, need, author })}
      categories={categories}
      idempotencyKey={idempotencyKey}
      existing={existing}
      maxPerDay={maxPerDay}
      attachments={attachments}
      author={author}
    />
  );
}

/** Hint under a question, or its error. Controls point at it with `describedBy(name, errors)`. */
function Help({ name, errors, hint }: { name: string; errors: Errors; hint?: string }) {
  const err = errors[name]?.[0];
  if (err) {
    return (
      <p id={`${name}-error`} className="text-xs text-destructive" role="alert">
        {err}
      </p>
    );
  }
  return hint ? (
    <p id={`${name}-hint`} className="text-xs text-muted-foreground">
      {hint}
    </p>
  ) : null;
}
const describedBy = (name: string, errors: Errors, hint = true) =>
  errors[name]?.[0] ? `${name}-error` : hint ? `${name}-hint` : undefined;

function RfqFormFields({
  values,
  categories,
  idempotencyKey,
  existing,
  maxPerDay,
  attachments,
  author,
}: {
  values: Values;
  categories: Category[];
  idempotencyKey: string;
  existing: Rfq | null;
  maxPerDay: number;
  attachments: RfqAttachment[];
  author: Author;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);
  const [errors, setErrors] = useState<Errors>({});
  const [requiredBy, setRequiredBy] = useState(values.requiredBy);
  const [publicBoard, setPublicBoard] = useState(values.publicBoard);
  const [kept, setKept] = useState(attachments);
  const [picked, setPicked] = useState<Picked[]>([]);
  const [progress, setProgress] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  // Set just before leaving for the saved request, so nothing can be sent twice while the page changes.
  const [done, setDone] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const busy = pending || done || preparing;
  const previewUrls = useRef(new Set<string>());
  const photoInput = useRef<HTMLInputElement>(null);
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Manila" });

  useEffect(() => {
    // A file dropped just outside the card must not open in the tab and lose the post.
    const stop = (e: DragEvent) => {
      if (e.dataTransfer?.types.includes("Files")) e.preventDefault();
    };
    window.addEventListener("dragover", stop);
    window.addEventListener("drop", stop);
    // Free the photo previews when the form goes away.
    const urls = previewUrls.current;
    return () => {
      window.removeEventListener("dragover", stop);
      window.removeEventListener("drop", stop);
      urls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, []);

  // Photos are cleaned when added, so the preview and size show what will be uploaded. Everything that could
  // change `picked` (pickers, drop, paste, remove, post) waits while `preparing` is set.
  async function addFiles(list: File[]) {
    if (busy || !list.length) return;
    setPreparing(true);
    try {
      const next = [...picked];
      for (const original of list) {
        const allowed = allowedType(original);
        if (!allowed) {
          toast.error(`${original.name} cannot be added. Only photos (JPG, PNG, WebP), PDF, Word or Excel files can be added.`);
          continue;
        }
        const { type, ext } = allowed;
        const source = `${original.name}|${original.size}|${original.lastModified}`;
        if (next.some((p) => p.source === source)) continue; // already added
        if (kept.length + next.length >= RFQ_FILE_MAX_COUNT) {
          toast.error(`You can add up to ${RFQ_FILE_MAX_COUNT} files.`, { id: "rfq-file-count" });
          break;
        }
        // Board photos are public: drop hidden metadata (GPS location) and never upload the original.
        const file = type.startsWith("image/") ? await stripImageMetadata(original, type) : original;
        if (!file) {
          toast.error(`${original.name} could not be prepared. Try another photo.`);
          continue;
        }
        if (file.size > RFQ_FILE_MAX_BYTES) {
          toast.error(`${original.name} is too big. Each file can be up to ${MAX_MB} MB.`);
          continue;
        }
        const url = type.startsWith("image/") ? URL.createObjectURL(file) : null;
        if (url) previewUrls.current.add(url);
        next.push({ key: crypto.randomUUID(), source, file, type, ext, url });
      }
      setPicked(next);
    } finally {
      setPreparing(false);
    }
  }

  function removePicked(p: Picked) {
    if (p.url) {
      URL.revokeObjectURL(p.url);
      previewUrls.current.delete(p.url);
    }
    setPicked((list) => list.filter((x) => x.key !== p.key));
  }

  /** Removes a preview and puts focus back on "Add photos", since the remove button itself goes away. */
  function remove(fn: () => void) {
    fn();
    photoInput.current?.focus();
  }

  function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    void addFiles([...(e.target.files ?? [])]);
    e.target.value = "";
  }

  function showErrors(fe: Errors) {
    const shown: Errors = { ...fe, post: fe.product ?? fe.description };
    setErrors(shown);
    const first = FIELD_ORDER.find((f) => shown[f]);
    const el = first ? (formRef.current?.elements.namedItem(first) as HTMLElement | null) : null;
    el?.closest("details")?.setAttribute("open", ""); // a closed section cannot take focus
    el?.focus();
  }

  function onFormSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    // The clicked button decides the action: "Save for later" carries data-intent="draft".
    const isDraft = (e.nativeEvent as SubmitEvent).submitter?.dataset.intent === "draft";
    const { post, ...fields } = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    // Specifications stay optional for the buyer; a submitted request must still have them.
    const specs = fields.specs.trim() || (isDraft ? "" : "As described in the request.");
    const raw = { ...fields, ...splitPost(post), specs };
    const result = (isDraft ? rfqDraftSchema : rfqSchema).safeParse(raw);
    if (!result.success) {
      showErrors(z.flattenError(result.error).fieldErrors as Errors);
      return;
    }
    // The server replaces the file list with the one sent: kept files (by path; the buyer always gets it) first, then new uploads.
    const keepList = kept.map((a) => ({ path: a.path, fileName: a.fileName }));
    setErrors({});
    const files = picked;
    startTransition(async () => {
      const { createClient } = await import("@/lib/supabase/client");
      const bucket = createClient().storage.from("rfq-files");
      const uploaded: { path: string; fileName: string }[] = [];
      const discard = async () => {
        if (uploaded.length) await bucket.remove(uploaded.map((u) => u.path));
      };
      try {
        for (const [i, f] of files.entries()) {
          setProgress(`Uploading ${i + 1} of ${files.length}…`);
          const path = `${crypto.randomUUID()}.${f.ext}`;
          const { error } = await bucket.upload(path, f.file, { contentType: f.type });
          if (error) {
            console.error("rfq-files upload failed", error.message);
            await discard();
            toast.error(`${f.file.name} could not be uploaded. Try again, or remove this file.`);
            return;
          }
          uploaded.push({ path, fileName: f.file.name.trim().slice(0, 200) || `file.${f.ext}` });
        }
        setProgress(isDraft ? "Saving…" : "Posting…");
        // The server validates again and enforces the status rules; this check is only for feedback.
        const res = await saveRfq(existing?.id ?? null, raw, !isDraft, [...keepList, ...uploaded]);
        // Saved, but its files were not: drop this attempt's uploads (storage keeps attached ones) and open it.
        if (!res.ok && res.id) {
          console.error("rfq files not saved", res.error);
          await discard();
          toast("Your request was saved. Some files could not be added — open it to check.");
          setDone(true);
          router.push(`/buyer/rfqs/${res.id}`);
          return;
        }
        if (!res.ok) {
          toast.error(res.error);
          await discard();
          showErrors(res.fieldErrors ?? {});
          return;
        }
        if (isDraft) toast.success("Saved for later");
        else if (res.posted) toast.success("Quote request posted. Matching suppliers are being invited.");
        else toast.warning(res.reason ? `Not posted: ${res.reason}` : "Your request was saved but not posted yet. Open it and send it again.");
        setDone(true);
        router.push(`/buyer/rfqs/${res.id}`);
      } catch {
        // Uploads are kept: the request may have been saved before the connection dropped.
        toast.error("Could not reach the server. Check your connection and try again.");
      } finally {
        setProgress(null);
      }
    });
  }

  function close() {
    const post = formRef.current?.elements.namedItem("post") as HTMLTextAreaElement | null;
    const changed = (post?.value.trim() && post.value !== values.post) || picked.length > 0;
    if (changed && !window.confirm("Discard this post?")) return;
    if (window.history.length > 1) router.back();
    else router.push("/buyer/rfqs");
  }

  const categoryLabel = (c: Category) => {
    const parent = categories.find((p) => p.slug === c.parentSlug);
    return parent ? `${parent.name} › ${c.name}` : c.name;
  };

  const previews: AttachmentItem[] = [
    ...kept.map((a) => ({
      key: a.id,
      name: a.fileName,
      mimeType: a.mimeType,
      size: a.sizeBytes,
      src: `/rfq-files/${a.id}`,
      onRemove: busy ? undefined : () => remove(() => setKept((list) => list.filter((x) => x.id !== a.id))),
    })),
    ...picked.map((p) => ({
      key: p.key,
      name: p.file.name,
      mimeType: p.type,
      size: p.file.size,
      src: p.url ?? undefined,
      onRemove: busy ? undefined : () => remove(() => removePicked(p)),
    })),
  ];

  const pickerClass =
    "inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-medium hover:bg-muted has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50 has-[:disabled]:pointer-events-none has-[:disabled]:opacity-50";

  return (
    <form
      ref={formRef}
      onSubmit={onFormSubmit}
      onKeyDown={(e) => {
        // Enter in a small field must not post the request early.
        if (e.key === "Enter" && e.target instanceof HTMLInputElement && e.target.type !== "checkbox" && e.target.type !== "file") e.preventDefault();
      }}
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false);
      }}
      onDrop={(e) => {
        if (!e.dataTransfer.files.length) return;
        e.preventDefault();
        setDragging(false);
        void addFiles([...e.dataTransfer.files]);
      }}
      noValidate
      className={cn(
        "mx-auto w-full max-w-xl overflow-hidden rounded-2xl border bg-card shadow-sm",
        dragging && "ring-2 ring-primary",
      )}
    >
      {!existing && <input type="hidden" name="idempotencyKey" value={idempotencyKey} />}

      <header className="relative border-b px-12 py-3.5 text-center">
        <h1 className="text-lg font-bold">{existing ? "Edit Quote Request" : "Request Quotations"}</h1>
        <button
          type="button"
          onClick={close}
          disabled={busy}
          aria-label="Close and discard this request"
          className="absolute top-1/2 right-3 grid size-9 -translate-y-1/2 place-items-center rounded-full bg-muted hover:bg-muted/70 disabled:opacity-50"
        >
          <XIcon className="size-5" />
        </button>
      </header>

      <div className="grid gap-5 p-4">
        {existing?.status === "needs_information" && !!existing.reviewNote && (
          <Notice tone="warn">Note from BUYSON: {existing.reviewNote}</Notice>
        )}

        <div className="flex items-center gap-3">
          {author.avatarUrl ? (
            <Image src={author.avatarUrl} alt="" width={40} height={40} className="size-10 rounded-full object-cover" />
          ) : (
            <span aria-hidden className="grid size-10 place-items-center rounded-full bg-primary font-semibold text-primary-foreground">
              {author.name.charAt(0).toUpperCase()}
            </span>
          )}
          <p className="min-w-0 truncate text-sm font-semibold">{author.name}</p>
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="post" className="text-sm font-medium">
            What do you need?
          </label>
          <Textarea
            id="post"
            name="post"
            aria-invalid={errors.post ? true : undefined}
            aria-describedby={errors.post ? "post-error" : "post-hint"}
            maxLength={2500}
            rows={4}
            autoFocus
            placeholder={`What do you need, ${author.firstName}?`}
            defaultValue={values.post}
            onPaste={(e) => {
              // Pasted screenshots become photos; pasted text works as usual.
              const files = [...e.clipboardData.files];
              // Excel and Word put text and a picture on the clipboard: keep the text then.
              if (!files.length || e.clipboardData.getData("text/plain")) return;
              e.preventDefault();
              void addFiles(files);
            }}
            className="min-h-28 resize-y text-base"
          />
          {errors.post?.[0] ? (
            <p id="post-error" className="text-xs text-destructive" role="alert">
              Tell suppliers what you need.
            </p>
          ) : (
            <p id="post-hint" className="text-xs text-muted-foreground">
              Example: 500 black shirts with our logo on the front
            </p>
          )}

          <div className="mt-1 flex flex-wrap items-center gap-2">
            <label className={pickerClass}>
              <ImageIcon aria-hidden className="size-4 text-green-600" />
              Add photos
              <input ref={photoInput} type="file" accept={PHOTO_TYPES} multiple className="sr-only" disabled={busy} onChange={onPick} />
            </label>
            <label className={pickerClass}>
              <PaperclipIcon aria-hidden className="size-4 text-primary" />
              Add a file
              <input type="file" accept={DOC_TYPES} multiple className="sr-only" disabled={busy} onChange={onPick} />
            </label>
            <span className="text-xs text-muted-foreground">
              Photos, PDF, Word or Excel. Up to {RFQ_FILE_MAX_COUNT} files, {MAX_MB} MB each.<span className="hidden sm:inline"> You can also drag them here.</span>
            </span>
          </div>
          {previews.length > 0 && (
            <div className="mt-1">
              <AttachmentList items={previews} moreBadge={false} />
            </div>
          )}
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="quantity" className="text-sm font-medium">
            How many?
          </label>
          <div className="grid grid-cols-2 gap-3">
            <Input
              id="quantity"
              name="quantity"
              type="number"
              min={1}
              inputMode="numeric"
              defaultValue={values.quantity}
              aria-invalid={errors.quantity ? true : undefined}
              aria-describedby={describedBy("quantity", errors)}
            />
            <NativeSelect name="unit" aria-label="Unit" defaultValue={values.unit} className="h-9">
              {unitSchema.options.map((u) => (
                <option key={u} value={u}>
                  {UNIT_LABEL[u]}
                </option>
              ))}
            </NativeSelect>
          </div>
          <Help name="quantity" errors={errors} hint="Example: 500 pieces" />
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="city" className="text-sm font-medium">
            Deliver where?
          </label>
          <div className="grid grid-cols-2 gap-3">
            <Input
              id="city"
              name="city"
              maxLength={100}
              placeholder="City or town"
              defaultValue={values.city}
              aria-invalid={errors.city ? true : undefined}
              aria-describedby={describedBy("city", errors)}
            />
            <Input
              name="province"
              aria-label="Province"
              maxLength={100}
              placeholder="Province"
              defaultValue={values.province}
              aria-invalid={errors.province ? true : undefined}
              aria-describedby={describedBy("province", errors, false)}
            />
          </div>
          <Help name="city" errors={errors} hint="Example: Quezon City, Metro Manila" />
          <Help name="province" errors={errors} />
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="requiredBy" className="text-sm font-medium">
            Needed by?
          </label>
          <div className="flex flex-wrap items-center gap-2">
            {QUICK_DATES.map((q) => {
              const d = addDays(today, q.days);
              return (
                <button
                  key={q.days}
                  type="button"
                  aria-pressed={requiredBy === d}
                  onClick={() => setRequiredBy(d)}
                  className="rounded-full border px-3 py-1 text-sm outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground"
                >
                  {q.label}
                </button>
              );
            })}
            <Input
              id="requiredBy"
              name="requiredBy"
              type="date"
              min={today}
              value={requiredBy}
              onChange={(e) => setRequiredBy(e.target.value)}
              aria-invalid={errors.requiredBy ? true : undefined}
              aria-describedby={describedBy("requiredBy", errors)}
              className="w-auto"
            />
          </div>
          <Help name="requiredBy" errors={errors} hint="Pick a quick option or choose a date." />
        </div>

        <Field label="What kind of product is it?" name="categorySlug" errors={errors} hint="Pick the closest match.">
          <NativeSelect id="categorySlug" name="categorySlug" defaultValue={values.categorySlug} className="h-9">
            <option value="">Choose one</option>
            {categories.map((c) => (
              <option key={c.slug} value={c.slug}>
                {categoryLabel(c)}
              </option>
            ))}
          </NativeSelect>
        </Field>

        <details
          open={!!(values.specs || values.budget || values.needsBirInvoice || values.deliveryPreference !== "any") || undefined}
          className="group rounded-xl border p-3"
        >
          <summary className="flex cursor-pointer list-none items-center justify-between rounded-md text-sm font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
            Details, budget, delivery and receipt (optional)
            <ChevronDownIcon aria-hidden className="size-4 transition-transform group-open:rotate-180" />
          </summary>
          <div className="mt-3 grid gap-4">
            <Field label="Anything else suppliers should know?" name="specs" errors={errors} hint="Example: sizes S to XL, cotton, print on front and back">
              <Textarea id="specs" name="specs" maxLength={1800} defaultValue={values.specs} />
            </Field>
            <Field label="How much do you plan to spend? (₱)" name="budget" errors={errors} hint="Example: 50000">
              <Input id="budget" name="budget" inputMode="decimal" placeholder="0.00" defaultValue={values.budget} />
            </Field>
            <Field label="How should it reach you?" name="deliveryPreference" errors={errors}>
              <NativeSelect id="deliveryPreference" name="deliveryPreference" defaultValue={values.deliveryPreference} className="h-9">
                {Object.entries(DELIVERY_LABELS).map(([v, label]) => (
                  <option key={v} value={v}>
                    {label}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" name="needsBirInvoice" defaultChecked={values.needsBirInvoice} className="mt-0.5 size-4 accent-primary" />
              <span>I need an official receipt (BIR invoice)</span>
            </label>
          </div>
        </details>

        <div className="flex flex-col gap-1.5">
          <Field label="Who can see this?" name="publicBoard" errors={errors}>
            <NativeSelect
              id="publicBoard"
              name="publicBoard"
              value={publicBoard ? "on" : ""}
              onChange={(e) => setPublicBoard(e.target.value === "on")}
              aria-describedby={publicBoard ? "publicBoard-note" : undefined}
              className="h-9"
            >
              <option value="">Only suppliers BUYSON matches you with</option>
              <option value="on">Everyone on the Buyer Requests board</option>
            </NativeSelect>
          </Field>
          {publicBoard && (
            <p id="publicBoard-note" className="text-xs text-muted-foreground">
              Everyone can see this post, including your photos and files. Your name and budget stay hidden. Do not put phone numbers, addresses or other private details in your post, photos or files.
            </p>
          )}
        </div>

        <div className="flex flex-col gap-1">
          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              name="sharingConsent"
              defaultChecked={values.sharingConsent}
              aria-invalid={errors.sharingConsent ? true : undefined}
              aria-describedby={errors.sharingConsent ? "sharingConsent-error" : "sharingConsent-hint"}
              className="mt-0.5 size-4 accent-primary"
            />
            <span>I agree BUYSON can share this request with suppliers who can make it.</span>
          </label>
          {errors.sharingConsent?.[0] ? (
            <p id="sharingConsent-error" className="pl-6 text-xs text-destructive" role="alert">
              Tick this box to post your request.
            </p>
          ) : (
            <p id="sharingConsent-hint" className="pl-6 text-xs text-muted-foreground">
              We only share it with suppliers BUYSON has checked.
            </p>
          )}
        </div>

        <Button type="submit" data-intent="submit" disabled={busy} className="h-10 w-full text-base">
          {preparing ? "Preparing photos…" : busy ? (progress ?? "Posting…") : "Request Quotations"}
        </Button>
        <p aria-live="polite" className="sr-only">
          {preparing ? "Preparing photos…" : progress}
        </p>
        <div className="flex flex-wrap items-center justify-center gap-1 text-sm">
          <Button type="submit" variant="link" data-intent="draft" disabled={busy}>
            Save for Later
          </Button>
          <span aria-hidden className="text-muted-foreground">
            ·
          </span>
          <Button
            type="button"
            variant="link"
            // Opens BUYSON AI matches in a new tab so this post is kept.
            onClick={() => {
              const post = formRef.current?.elements.namedItem("post") as HTMLTextAreaElement | null;
              window.open(`/search?q=${encodeURIComponent(splitPost(post?.value ?? "").product)}`, "_blank", "noopener");
            }}
          >
            See Matching Suppliers<span className="sr-only"> (opens in a new tab)</span>
          </Button>
        </div>
        <p className="text-center text-xs text-muted-foreground">
          You can post up to {maxPerDay} quote requests a day. Posting is free.
        </p>
      </div>
    </form>
  );
}
