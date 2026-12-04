"use client";

import { CameraIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useTransition } from "react";
import { toast } from "sonner";
import { setAvatar } from "@/lib/actions/account";
import { setSupplierLogo } from "@/lib/actions/supplier";
import { cn } from "@/lib/utils";

const TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
const MAX_BYTES = 2 * 1024 * 1024; // matches the avatars and supplier-logos bucket limits

const KINDS = {
  avatar: { bucket: "avatars", save: setAvatar, noun: "profile picture", done: "Profile picture updated", shape: "rounded-full" },
  logo: { bucket: "supplier-logos", save: setSupplierLogo, noun: "company logo", done: "Company logo updated", shape: "rounded-lg" },
} as const;

/** Uploads `file` to <bucket>/<folder>/ and saves it with the kind's action; returns an error message or null. */
async function uploadAndSave(kind: keyof typeof KINDS, folder: string, file: File, ext: string): Promise<string | null> {
  const k = KINDS[kind];
  const storagePath = `${folder}/${crypto.randomUUID()}.${ext}`;
  const { createClient } = await import("@/lib/supabase/client");
  const bucket = createClient().storage.from(k.bucket);
  const { error } = await bucket.upload(storagePath, file, { contentType: file.type });
  if (error) return "Upload failed. Try again.";
  const res = await k.save(storagePath);
  if (res.ok) return null;
  await bucket.remove([storagePath]); // don't leave an unused file behind; the save action clears any that survive
  return res.error;
}

/**
 * Picture (or initial) with a camera button that uploads to <bucket>/<owner id>/ and saves it.
 * `ownerId` is the user id for an avatar, the supplier id for a logo. A supplier's account picture
 * stands for the company, so `logoSupplierId` saves the same file as that supplier's logo too.
 */
export function AvatarUpload({
  ownerId,
  name,
  url,
  kind = "avatar",
  logoSupplierId,
}: {
  ownerId: string;
  name: string;
  url: string | null;
  kind?: keyof typeof KINDS;
  logoSupplierId?: string;
}) {
  const k = KINDS[kind];
  const router = useRouter();
  const inputId = useId();
  const [pending, startTransition] = useTransition();

  function onChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const ext = TYPES[file.type];
    if (!ext || file.size > MAX_BYTES) {
      toast.error("Pictures must be JPG, PNG or WebP, 2 MB or smaller");
      return;
    }
    startTransition(async () => {
      const error = await uploadAndSave(kind, ownerId, file, ext);
      if (error) {
        toast.error(error);
        return;
      }
      const logoError = logoSupplierId ? await uploadAndSave("logo", logoSupplierId, file, ext) : null;
      if (logoError) toast.error(`Profile picture saved, but the company logo was not: ${logoError}`);
      else toast.success(logoSupplierId ? "Profile picture and company logo updated" : k.done);
      router.refresh();
    });
  }

  return (
    <div className="relative w-fit">
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element -- small public storage image, no optimizer needed
        <img src={url} alt="" className={cn("size-20", k.shape, kind === "logo" ? "border bg-white object-contain" : "object-cover")} />
      ) : (
        <div
          className={cn(
            "flex size-20 items-center justify-center bg-primary text-3xl font-bold text-primary-foreground",
            k.shape,
          )}
        >
          {name.slice(0, 1).toUpperCase()}
        </div>
      )}
      <label
        htmlFor={inputId}
        className="absolute -right-1 -bottom-1 grid size-8 cursor-pointer place-items-center rounded-full border bg-background shadow-sm hover:bg-muted has-[:disabled]:opacity-50"
      >
        <CameraIcon aria-hidden="true" className="size-4" />
        <span className="sr-only">{pending ? `Uploading ${k.noun}` : `Change ${k.noun}`}</span>
        <input id={inputId} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={pending} onChange={onChange} />
      </label>
    </div>
  );
}
