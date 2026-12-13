"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { ExternalLinkIcon, PlusIcon, SearchIcon, Trash2Icon } from "lucide-react";
import { EmptyState, Notice, PageHeader, StatusPill } from "@/components/common";
import { Field, NativeSelect, useServerAction, useServerForm } from "@/components/form";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { createProduct, deleteProduct, submitProduct, updateProduct } from "@/lib/actions/catalog";
import { CATEGORIES, categoryName } from "@/lib/categories";
import type { Category, Product } from "@/lib/types";
import { php, qty } from "@/lib/format";
import { MAX_PRICE_TIERS, productSchema } from "@/lib/validation/forms";
import { ProductImages } from "./product-images";
import { ProductOptions } from "./product-options";

const UNITS = ["pcs", "boxes", "packs", "sets", "kg"] as const;
const RETURN_CLASSES = [
  { value: "standard", label: "Standard (returnable)" },
  { value: "custom", label: "Custom / made to order" },
  { value: "final_sale", label: "Final sale" },
] as const;

/** Centavos to a peso text field value. Blank stays blank, so "not provided" is never shown as 0. */
const tierPesos = (c: number) => `${Math.trunc(c / 100)}.${String(c % 100).padStart(2, "0")}`;
const pesos = (c: number | null | undefined) => (c == null ? "" : tierPesos(c));

type TierRow = { key: number; minQty: string; unitPrice: string };

function categoryLabel(c: Category) {
  return c.parentSlug ? `${categoryName(c.parentSlug)} › ${c.name}` : c.name;
}

export function ProductForm({
  supplierId,
  canList,
  products,
  newProductKey,
  initialQuery,
  initialEdit,
}: {
  supplierId: string | null;
  canList: boolean;
  products: Product[];
  newProductKey: string;
  initialQuery: string;
  initialEdit: string | null;
}) {
  const [editingId, setEditingId] = useState<string | null>(() => products.some((p) => p.id === initialEdit) ? initialEdit : null);
  const [adding, setAdding] = useState(false);
  const [query, setQuery] = useState(initialQuery);
  const [status, setStatus] = useState("all");
  const editorRef = useRef<HTMLElement>(null);
  const editing = products.find((p) => p.id === editingId) ?? null;
  const filtered = products.filter((p) =>
    p.title.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()) && (status === "all" || p.status === status),
  );

  function closeEditor() {
    setEditingId(null);
    setAdding(false);
    const url = new URL(window.location.href);
    url.searchParams.delete("edit");
    window.history.replaceState(null, "", url);
  }

  function focusEditor() {
    requestAnimationFrame(() => {
      editorRef.current?.scrollIntoView({ block: "start" });
      editorRef.current?.focus({ preventScroll: true });
    });
  }

  function addProduct() {
    closeEditor();
    setAdding(true);
    focusEditor();
  }

  function clearFilters() {
    setQuery("");
    setStatus("all");
    const url = new URL(window.location.href);
    url.searchParams.delete("q");
    window.history.replaceState(null, "", url);
  }

  return (
    <>
      <PageHeader
        eyebrow="Seller workspace"
        title="My Product Listings"
        description="BUYSON reviews new listings. Changes to live listings appear immediately."
        actions={canList ? <Button className="min-h-11" onClick={addProduct}><PlusIcon /> Add product</Button> : undefined}
      />
      {initialEdit && !products.some((p) => p.id === initialEdit) && (
        <div className="mb-6"><Notice tone="warn">That product is unavailable in your catalog.</Notice></div>
      )}
      {supplierId === null ? (
        <div className="mb-10">
          <Notice>
            Apply as a supplier first.{" "}
            <Link href="/supplier/profile" className="text-primary underline">
              Go to your company profile
            </Link>
          </Notice>
        </div>
      ) : !canList ? (
        <div className="mb-6">
          <Notice tone="warn">Your supplier profile must be approved before you can submit public product listings.</Notice>
        </div>
      ) : editing || adding ? (
        <section ref={editorRef} tabIndex={-1} aria-labelledby="product-editor-heading" className="mb-8 flex min-w-0 scroll-mt-6 flex-col gap-4 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="product-editor-heading" className="text-heading">{editing ? "Edit Product" : "Add Product"}</h2>
            <div className="flex flex-wrap gap-2">
              {editing && <ProductPreview productId={editing.id} />}
              <Button variant="outline" className="min-h-11" onClick={closeEditor}>Cancel</Button>
            </div>
          </div>
          {editing && <p className="text-sm text-muted-foreground">Preview shows the last saved version. Save your changes to update it.</p>}
          {/* key resets the uncontrolled inputs and the form state when switching products */}
          <ProductFormBody key={editing?.id ?? newProductKey} product={editing} idempotencyKey={newProductKey} onDone={closeEditor} onCancel={closeEditor} />
        </section>
      ) : null}

      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-heading">Your Listings</h2>
        <p role="status" className="text-sm text-muted-foreground">{filtered.length} of {products.length} listings</p>
      </div>
      {products.length > 0 && (
        <div className="mb-5 grid min-w-0 gap-3 rounded-lg border bg-card p-4 sm:grid-cols-[minmax(0,1fr)_12rem_auto] sm:items-end">
          <div className="flex min-w-0 flex-col gap-1.5">
            <Label htmlFor="product-search">Search products</Label>
            <div className="relative">
              <SearchIcon aria-hidden="true" className="pointer-events-none absolute top-3.5 left-3 size-4 text-muted-foreground" />
              <Input id="product-search" type="search" placeholder="Search by product title" className="min-h-11 pl-9" value={query} onChange={(event) => {
                setQuery(event.target.value);
                const url = new URL(window.location.href);
                if (event.target.value) url.searchParams.set("q", event.target.value);
                else url.searchParams.delete("q");
                window.history.replaceState(null, "", url);
              }} />
            </div>
          </div>
          <div className="flex min-w-0 flex-col gap-1.5">
            <Label htmlFor="product-status">Listing status</Label>
            <NativeSelect data-filter id="product-status" className="min-h-11" value={status} onChange={(event) => setStatus(event.target.value)}>
              <option value="all">All statuses</option>
              <option value="draft">Draft</option>
              <option value="pending">Pending review</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
            </NativeSelect>
          </div>
          <Button variant="outline" className="min-h-11" disabled={!query && status === "all"} onClick={clearFilters}>Clear filters</Button>
        </div>
      )}
      {supplierId && filtered.length ? (
        <div className="flex flex-col gap-4">
          {filtered.map((p) => (
            <ProductRow
              key={p.id}
              product={p}
              supplierId={supplierId}
              canList={canList}
              onEdit={() => {
                setAdding(false);
                setEditingId(p.id);
                const url = new URL(window.location.href);
                url.searchParams.set("edit", p.id);
                window.history.replaceState(null, "", url);
                focusEditor();
              }}
            />
          ))}
        </div>
      ) : (
        <EmptyState title={products.length ? "No products match your filters." : "No product listings yet."}>
          {products.length ? <Button variant="outline" className="min-h-11" onClick={clearFilters}>Clear filters</Button> : <p>Add your first product, save a draft, then add images and submit it for review.</p>}
        </EmptyState>
      )}
    </>
  );
}

function ProductPreview({ productId }: { productId: string }) {
  return (
    <Link href={`/supplier/preview/product/${productId}`} target="_blank" rel="noopener" className={buttonVariants({ variant: "outline", className: "min-h-11" })}>
      <ExternalLinkIcon aria-hidden="true" /> Preview product<span className="sr-only"> (opens in a new tab)</span>
    </Link>
  );
}

function ProductRow({
  product: p,
  supplierId,
  canList,
  onEdit,
}: {
  product: Product;
  supplierId: string;
  canList: boolean;
  onEdit: () => void;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-4 rounded-lg border bg-card p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex min-w-0 flex-col gap-1">
          <h3 className="text-card-title break-words">{p.title}</h3>
          <p className="text-sm text-muted-foreground">
            MOQ {qty(p.moq)} {p.unit} · {p.indicativePriceCentavos === null ? "Quote only" : <span className="price">{php(p.indicativePriceCentavos)}</span>}
          </p>
        </div>
        <StatusPill status={p.status} />
      </div>
      {p.status === "rejected" && p.reviewNote && <Notice tone="warn">Reason from BUYSON: {p.reviewNote}</Notice>}
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" className="min-h-11" disabled={!canList} onClick={onEdit}>
          Edit product
        </Button>
        <ProductPreview productId={p.id} />
        {(p.status === "draft" || p.status === "rejected") && <SubmitButton productId={p.id} disabled={!canList} />}
        <DeleteListingButton product={p} disabled={!canList} />
      </div>
      <ProductImages supplierId={supplierId} productId={p.id} imageUrls={p.imageUrls ?? []} canList={canList} />
      <ProductOptions productId={p.id} variants={p.variants ?? []} stock={p.stock ?? null} canList={canList} />
    </div>
  );
}

function DeleteListingButton({ product, disabled }: { product: Product; disabled: boolean }) {
  const [open, setOpen] = useState(false);
  const { run, pending } = useServerAction();
  return (
    <Dialog open={open} onOpenChange={(next) => { if (!pending) setOpen(next); }}>
      <DialogTrigger render={<Button variant="destructive" className="min-h-11" disabled={disabled} />}>
        <Trash2Icon /> Delete listing
      </DialogTrigger>
      <DialogContent showCloseButton={false}>
        <DialogTitle>Delete this listing?</DialogTitle>
        <DialogDescription className="break-words">
          “{product.title}” will be removed from your storefront and listings. Existing orders and messages will keep their listing details.
        </DialogDescription>
        <DialogFooter>
          <DialogClose render={<Button variant="outline" className="min-h-11" disabled={pending} />}>Cancel</DialogClose>
          <Button variant="destructive" className="min-h-11" disabled={pending || disabled} onClick={() => run(
            () => deleteProduct(product.id),
            "Listing deleted",
            () => setOpen(false),
          )}>
            {pending ? "Deleting…" : "Delete listing"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function SubmitButton({ productId, disabled }: { productId: string; disabled: boolean }) {
  const { run, pending } = useServerAction();
  return (
    <Button
      className="min-h-11"
      disabled={disabled || pending}
      onClick={() => run(() => submitProduct(productId), "Submitted for review")}
    >
      Submit for review
    </Button>
  );
}

function ProductFormBody({ product, idempotencyKey, onDone, onCancel }: { product: Product | null; idempotencyKey: string; onDone: () => void; onCancel: () => void }) {
  const [tiers, setTiers] = useState<TierRow[]>(() =>
    (product?.priceTiers ?? []).map((t, i) => ({
      key: i,
      minQty: String(t.minQty),
      unitPrice: tierPesos(t.unitPriceCentavos),
    })),
  );
  const [nextKey, setNextKey] = useState(tiers.length);
  const { errors, onSubmit, pending } = useServerForm(
    productSchema,
    product
      ? (raw: Record<string, unknown>) => updateProduct(product.id, raw)
      : createProduct,
    product ? "Listing saved" : "Draft saved. Add images, then submit for review.",
    onDone,
  );
  const indicative = pesos(product?.indicativePriceCentavos);
  const tierErrors = [...(errors.tierMinQty ?? []), ...(errors.tierUnitPrice ?? [])];

  return (
    <>
      {product?.status === "approved" && <Notice>This listing is live. Saved changes show to buyers at once.</Notice>}
      <form onSubmit={onSubmit} noValidate className="grid min-w-0 gap-4 rounded-lg border bg-card p-4 sm:grid-cols-2 sm:p-6 [&>div]:min-w-0 [&_fieldset]:min-w-0 [&_input:not([type=hidden])]:min-h-11 [&_select]:min-h-11 [&_textarea]:min-h-28 [&_[data-slot=label]]:break-words">
        {!product && <input type="hidden" name="idempotencyKey" value={idempotencyKey} readOnly />}

        <Field label="Product title" name="title" errors={errors} className="sm:col-span-2">
          <Input
            id="title"
            name="title"
            maxLength={140}
            placeholder="Custom stand-up zipper pouch"
            defaultValue={product?.title ?? ""}
          />
        </Field>

        <Field label="Category" name="categorySlug" errors={errors}>
          <NativeSelect id="categorySlug" name="categorySlug" defaultValue={product?.categorySlug ?? ""}>
            <option value="">Select category</option>
            {CATEGORIES.map((c) => (
              <option key={c.slug} value={c.slug}>
                {categoryLabel(c)}
              </option>
            ))}
          </NativeSelect>
        </Field>

        <Field label="Listing type" name="listingType" errors={errors}>
          <NativeSelect id="listingType" name="listingType" defaultValue={product?.listingType ?? "product"}>
            <option value="product">Product</option>
            <option value="service">Service</option>
          </NativeSelect>
        </Field>

        <Field label="Description and custom options" name="description" errors={errors} className="sm:col-span-2">
          <Textarea
            id="description"
            name="description"
            maxLength={1500}
            placeholder="Materials, sizes, printing methods, finishes, etc."
            defaultValue={product?.description ?? ""}
          />
        </Field>

        <Field label="Minimum order quantity" name="moq" errors={errors}>
          <Input id="moq" name="moq" type="number" min={1} defaultValue={product?.moq ?? ""} />
        </Field>

        <Field label="Unit" name="unit" errors={errors}>
          <NativeSelect id="unit" name="unit" defaultValue={product?.unit ?? "pcs"}>
            {UNITS.map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </NativeSelect>
        </Field>

        <Field
          label="Indicative price per unit (PHP, optional)"
          name="indicativePrice"
          errors={errors}
          hint="Leave blank for quote-only"
        >
          <Input id="indicativePrice" name="indicativePrice" inputMode="decimal" placeholder="0.00" defaultValue={indicative} />
        </Field>

        <Field label="Typical lead days (optional)" name="leadDays" errors={errors}>
          <Input id="leadDays" name="leadDays" type="number" min={1} defaultValue={product?.leadDays ?? ""} />
        </Field>

        <Field label="Return class" name="returnClass" errors={errors}>
          <NativeSelect id="returnClass" name="returnClass" defaultValue={product?.returnClass ?? "standard"}>
            {RETURN_CLASSES.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </NativeSelect>
        </Field>

        <fieldset className="flex flex-col gap-2 sm:col-span-2">
          <legend className="text-sm font-medium">Volume price tiers (optional)</legend>
          <p className="text-xs text-muted-foreground">
            Lower unit prices for larger orders. Each row applies from that quantity up, and must be above the minimum order quantity.
          </p>
          {tiers.map((t, i) => (
            <div key={t.key} className="grid min-w-0 grid-cols-[minmax(0,1fr)_2.75rem] gap-2 rounded-lg border p-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_2.75rem]">
              <Input
                name="tierMinQty"
                type="number"
                min={1}
                step={1}
                aria-label={`Tier ${i + 1} minimum quantity`}
                placeholder="Minimum quantity"
                value={t.minQty}
                onChange={(e) => setTiers((rows) => rows.map((r) => (r.key === t.key ? { ...r, minQty: e.target.value } : r)))}
              />
              <Input
                name="tierUnitPrice"
                inputMode="decimal"
                placeholder="Unit price (PHP)"
                className="col-start-1 row-start-2 sm:col-start-auto sm:row-start-auto"
                aria-label={`Tier ${i + 1} unit price (PHP)`}
                value={t.unitPrice}
                onChange={(e) => setTiers((rows) => rows.map((r) => (r.key === t.key ? { ...r, unitPrice: e.target.value } : r)))}
              />
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="col-start-2 row-span-2 row-start-1 size-11 sm:col-start-auto sm:row-span-1 sm:row-start-auto"
                aria-label={`Remove tier ${i + 1}`}
                onClick={() => setTiers((rows) => rows.filter((r) => r.key !== t.key))}
              >
                <Trash2Icon />
              </Button>
            </div>
          ))}
          <div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="min-h-11"
              disabled={tiers.length >= MAX_PRICE_TIERS}
              onClick={() => {
                setTiers((rows) => [...rows, { key: nextKey, minQty: "", unitPrice: "" }]);
                setNextKey(nextKey + 1);
              }}
            >
              <PlusIcon /> Add tier
            </Button>
          </div>
          {tierErrors.map((m) => (
            <p key={m} className="text-sm text-destructive" role="alert">
              {m}
            </p>
          ))}
        </fieldset>

        <div className="flex flex-wrap items-end gap-2 border-t pt-4 sm:col-span-2">
          <Button type="submit" className="min-h-11" disabled={pending}>
            {product ? "Save changes" : "Save draft"}
          </Button>
          <Button type="button" variant="outline" className="min-h-11" disabled={pending} onClick={onCancel}>Cancel</Button>
        </div>
      </form>
    </>
  );
}
