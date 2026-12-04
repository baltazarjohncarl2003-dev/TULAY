/**
 * Browser only. Redraws a JPEG, PNG or WebP photo on a canvas and encodes it again as `type`, which drops hidden
 * metadata (EXIF, GPS location). Phone photos keep their upright orientation. Returns null when the photo cannot be
 * decoded or encoded as the same type (callers must then not upload the original).
 */
export async function stripImageMetadata(file: File, type: string): Promise<File | null> {
  let bitmap: ImageBitmap | undefined;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(bitmap, 0, 0);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.92));
    // A browser that cannot encode this type silently returns PNG instead; the bucket path ext would then lie.
    if (!blob || blob.type !== type) return null;
    return new File([blob], file.name, { type, lastModified: file.lastModified });
  } catch {
    return null;
  } finally {
    bitmap?.close();
  }
}
