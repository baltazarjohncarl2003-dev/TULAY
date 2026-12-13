"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useId, useRef, useTransition } from "react";
import { toast } from "sonner";
import { ConfirmButton } from "@/components/confirm-button";
import { useServerAction } from "@/components/form";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { addProductMedia, removeProductMedia } from "@/lib/actions/catalog";
import { createClient } from "@/lib/supabase/client";
import { PRODUCT_MEDIA_MAX_BYTES, PRODUCT_MEDIA_TYPES } from "@/lib/validation/forms";

const EXTENSIONS: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
const BUCKET_MARKER = "/product-media/";

export function ProductImages({
  supplierId,
  productId,
  productTitle,
  imageUrls,
  canList,
}: {
  supplierId: string;
  productId: string;
  /** Names the listing in the image alt text and the removal dialog. */
  productTitle: string;
  imageUrls: string[];
  /** False for suspended or unverified suppliers: the database refuses every change. */
  canList: boolean;
}) {
  const router = useRouter();
  const fileId = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const [pending, startTransition] = useTransition();
  const { run, pending: removing } = useServerAction();

  function onUpload(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const file = new FormData(e.currentTarget).get("file");
    // An empty file input still yields a File with size 0, so treat that as "none chosen".
    if (!(file instanceof File) || file.size === 0) {
      toast.error("Choose an image");
      return;
    }
    if (!(PRODUCT_MEDIA_TYPES as readonly string[]).includes(file.type) || file.size > PRODUCT_MEDIA_MAX_BYTES) {
      toast.error("Images must be JPG, PNG or WebP, 5 MB or smaller");
      return;
    }
    const storagePath = `${supplierId}/${productId}/${crypto.randomUUID()}.${EXTENSIONS[file.type]}`;

    startTransition(async () => {
      const { error } = await createClient()
        .storage.from("product-media")
        .upload(storagePath, file, { contentType: file.type, upsert: false });
      if (error) {
        toast.error("Upload failed. Try again.");
        return;
      }
      const res = await addProductMedia({ productId, storagePath });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Image added");
      formRef.current?.reset();
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col gap-3">
      {imageUrls.length > 0 && (
        <ul className="flex flex-wrap gap-3">
          {imageUrls.map((url, i) => (
            <li key={url} className="flex flex-col gap-1">
              <div className="relative size-20 overflow-hidden rounded-md border">
                <Image src={url} alt={`${productTitle}, image ${i + 1}`} fill unoptimized sizes="5rem" className="object-cover" />
              </div>
              <ConfirmButton
                label={`Remove Image ${i + 1}`}
                title={`Remove image ${i + 1}?`}
                confirmLabel="Remove Image"
                variant="outline"
                size="sm"
                disabled={!canList}
                pending={removing}
                onConfirm={() => run(() => removeProductMedia(url.split(BUCKET_MARKER)[1] ?? ""), "Image removed")}
              >
                This image is deleted from “{productTitle}” at once and cannot be restored. You can upload it again later.
              </ConfirmButton>
            </li>
          ))}
        </ul>
      )}

      <form ref={formRef} onSubmit={onUpload} noValidate className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={fileId}>Add image</Label>
          <input
            id={fileId}
            name="file"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="text-sm file:mr-3 file:rounded-md file:border file:px-2.5 file:py-1"
          />
        </div>
        <Button type="submit" disabled={pending || !canList}>
          Upload Image
        </Button>
      </form>
    </div>
  );
}
