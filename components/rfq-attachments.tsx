import { FileSpreadsheetIcon, FileTextIcon, ImageIcon, PaperclipIcon, XIcon } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import type { RfqAttachment } from "@/lib/data/deals";
import { fileSize } from "@/lib/format";
import { cn } from "@/lib/utils";

// No hooks and no "use client": server pages show saved files, the request form shows previews with remove buttons.

/** One photo or file to show. `src` shows a photo, `href` opens the file, `onRemove` adds a remove (×) button. */
export type AttachmentItem = {
  key: string;
  name: string;
  mimeType: string;
  size: number;
  src?: string;
  href?: string;
  onRemove?: () => void;
};

const isPhoto = (i: AttachmentItem) => i.mimeType.startsWith("image/") && !!i.src;

/** A request's saved files, each served by `/rfq-files/<id>`. Renders nothing when there are none. */
export function RfqAttachments({ attachments, compact }: { attachments: RfqAttachment[]; compact?: boolean }) {
  return (
    <AttachmentList
      compact={compact}
      items={attachments.map((a) => ({
        key: a.id,
        name: a.fileName,
        mimeType: a.mimeType,
        size: a.sizeBytes,
        src: `/rfq-files/${a.id}`,
        href: `/rfq-files/${a.id}`,
      }))}
    />
  );
}

/**
 * Facebook-style photos (1 full width, 2 side by side, 3+ in a grid with "+N" on the last tile) and file cards.
 * Full view: photos past the 4th are listed as file cards, so every file stays reachable.
 * Compact (public board): one photo with "+N more", file names hidden behind a "2 files" line.
 * `moreBadge={false}` drops the "+N" tile label where the extra photos are listed as cards anyway.
 */
export function AttachmentList({ items, compact, moreBadge = true }: { items: AttachmentItem[]; compact?: boolean; moreBadge?: boolean }) {
  if (!items.length) return null;
  const photos = items.filter(isPhoto);
  const shown = photos.slice(0, compact ? 1 : 4);
  const more = photos.length - shown.length;
  const others = items.filter((i) => !isPhoto(i));
  const files = compact ? others : [...photos.slice(shown.length), ...others];

  return (
    <div className="flex flex-col gap-2">
      {shown.length > 0 && (
        <ul aria-label="Photos" className={cn("grid gap-1 overflow-hidden rounded-xl", shown.length === 1 ? "grid-cols-1" : "grid-cols-2")}>
          {shown.map((p, i) => {
            const single = shown.length === 1;
            const wide = shown.length === 3 && i === 0; // 3 photos: one wide on top, two below
            const img = (
              // eslint-disable-next-line @next/next/no-img-element -- private files redirect to signed URLs (or are local previews); next/image cannot optimize them
              <img
                src={p.src}
                // File names are buyer-written and public on the board, so compact cards do not show them.
                alt={compact ? `Photo ${i + 1}` : p.name}
                loading="lazy"
                // A fixed box per tile, so the page does not jump while photos load.
                className={cn(
                  "w-full object-cover",
                  single ? (compact ? "aspect-video" : "aspect-[4/3]") : wide ? "aspect-[2/1]" : "aspect-square",
                )}
              />
            );
            return (
              <li key={p.key} className={cn("relative bg-muted", wide && "col-span-2")}>
                {p.href ? (
                  <a href={p.href} target="_blank" rel="noopener" className="block outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
                    {img}
                  </a>
                ) : (
                  img
                )}
                {moreBadge && more > 0 && i === shown.length - 1 && (
                  <span
                    className={cn(
                      "pointer-events-none absolute grid place-items-center font-semibold text-white",
                      compact ? "right-2 bottom-2 rounded-full bg-black/60 px-2.5 py-1 text-sm" : "inset-0 bg-black/50 text-2xl",
                    )}
                  >
                    {compact ? `+${more} more` : `+${more}`}
                    <span className="sr-only"> {compact ? "photos" : "more photos"}</span>
                  </span>
                )}
                {p.onRemove && <RemoveButton name={p.name} onClick={p.onRemove} className="absolute top-1.5 right-1.5" />}
              </li>
            );
          })}
        </ul>
      )}

      {compact
        ? files.length > 0 && (
            <p className="flex items-center gap-1 text-xs text-muted-foreground">
              <PaperclipIcon aria-hidden className="size-3.5" />
              {files.length} {files.length === 1 ? "file" : "files"}
            </p>
          )
        : files.length > 0 && (
            <ul aria-label="Files" className="flex flex-col gap-2">
              {files.map((f) => (
                <FileCard key={f.key} item={f} />
              ))}
            </ul>
          )}
    </div>
  );
}

function FileCard({ item: f }: { item: AttachmentItem }) {
  const Icon = f.mimeType.startsWith("image/") ? ImageIcon : f.mimeType.includes("spreadsheet") ? FileSpreadsheetIcon : FileTextIcon;
  return (
    <li className="flex items-center gap-3 rounded-lg border bg-background p-2">
      <Icon aria-hidden className="size-8 shrink-0 text-muted-foreground" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium" title={f.name}>
          {f.name}
        </p>
        <p className="text-xs text-muted-foreground">{fileSize(f.size)}</p>
      </div>
      {f.href && (
        <a
          href={f.href}
          target="_blank"
          rel="noopener"
          aria-label={`Open ${f.name}`}
          className={buttonVariants({ variant: "outline", size: "sm" })}
        >
          Open
        </a>
      )}
      {f.onRemove && <RemoveButton name={f.name} onClick={f.onRemove} />}
    </li>
  );
}

function RemoveButton({ name, onClick, className }: { name: string; onClick: () => void; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`Remove ${name}`}
      className={cn(
        "grid size-9 shrink-0 place-items-center rounded-full border bg-background/90 shadow-sm outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50",
        className,
      )}
    >
      <XIcon aria-hidden className="size-4" />
    </button>
  );
}
