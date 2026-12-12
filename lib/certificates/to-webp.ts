/*
 * تحويل صورة الشهادة لـ WebP في المتصفح قبل الرفع (علشان تبقى خفيفة).
 * بنحافظ على مقاس الصورة لحد 3600 بكسل عرض علشان الطباعة تفضل واضحة.
 */
export async function toWebp(file: File, { maxWidth = 3600, quality = 0.9 } = {}): Promise<File> {
  if (!file.type.startsWith("image/")) throw new Error("الملف لازم يكون صورة.");

  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxWidth / bitmap.width);
  const width = Math.round(bitmap.width * scale);
  const height = Math.round(bitmap.height * scale);

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("المتصفح مش قادر يجهّز الصورة.");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  const blob: Blob | null = await new Promise((resolve) => canvas.toBlob(resolve, "image/webp", quality));
  if (!blob) throw new Error("تعذر تحويل الصورة.");

  // بعض المتصفحات (Safari القديم) ما بتدعمش WebP فبترجع PNG: نرفعها زي ما هي.
  const isWebp = blob.type === "image/webp";
  const base = file.name.replace(/\.[^.]+$/, "") || "certificate";
  return new File([blob], `${base}.${isWebp ? "webp" : "png"}`, { type: isWebp ? "image/webp" : "image/png" });
}
