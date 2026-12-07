// Browser-only: makes a screenshot small enough to upload. Large 4K PNGs can pass
// Netlify's 8 MB limit, so those are re-encoded as JPEG (and scaled down if needed).

export async function fitImage(file: File, maxBytes: number): Promise<File> {
  if (file.size <= maxBytes) return file;

  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  const name = file.name.replace(/\.\w+$/, "") + ".jpg";

  for (const scale of [1, 0.75, 0.5]) {
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.85));
    if (blob && blob.size <= maxBytes) return new File([blob], name, { type: "image/jpeg" });
  }
  throw new Error("Screenshot is too large to upload, even after shrinking it.");
}
