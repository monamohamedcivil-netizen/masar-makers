import "server-only";

import { createAdminClient } from "@/lib/supabase/server";

/*
 * صور قوالب الشهادات المرفوعة من لوحة التحكم.
 * - بتتخزن WebP في مساحة certificate-templates (خاصة).
 * - بتتعرض من الموقع نفسه (/api/certificates/...) علشان تحميل الـ PDF يشتغل،
 *   وبكاش طويل في المتصفح، ونسخة في ذاكرة السيرفر — فمبتتحمّلش من Supabase غير أول مرة.
 */

export const TEMPLATE_BUCKET = "certificate-templates";

export type CourseCertificateKind = "F" | "A";

/** صورة الكورس الافتراضية الموجودة في الموقع (لو مفيش صورة مرفوعة). */
export function staticCourseTemplate(courseCode: string, kind: CourseCertificateKind) {
  return `/certificates/templates/${courseCode}/${kind}.webp`;
}

/**
 * رابط صورة شهادة الكورس: المرفوعة من لوحة التحكم لو موجودة، وإلا الصورة الافتراضية.
 * استعلام صغير واحد بيحصل بس وقت عرض الشهادة.
 */
export async function resolveCourseTemplate(
  courseId: string | null | undefined,
  courseCode: string,
  kind: CourseCertificateKind,
) {
  if (courseId) {
    try {
      const { data, error } = await createAdminClient()
        .from("course_certificate_images")
        .select("updated_at")
        .eq("course_id", courseId)
        .eq("kind", kind)
        .maybeSingle();
      if (!error && data?.updated_at) {
        return `/api/certificates/course-template/${courseId}/${kind}?v=${new Date(data.updated_at).getTime()}`;
      }
    } catch {
      // الجدول لسه مش موجود: نستخدم الصورة الافتراضية.
    }
  }
  return staticCourseTemplate(courseCode, kind);
}

/* ---------- كاش بسيط في ذاكرة السيرفر للصور اللي اتحمّلت من التخزين ---------- */

type Cached = { bytes: ArrayBuffer; type: string };
const memory = new Map<string, Cached>();
const MAX_ITEMS = 30;

export async function readTemplateObject(storagePath: string): Promise<Cached | null> {
  const hit = memory.get(storagePath);
  if (hit) return hit;

  const { data, error } = await createAdminClient().storage.from(TEMPLATE_BUCKET).download(storagePath);
  if (error || !data) return null;

  const item = { bytes: await data.arrayBuffer(), type: data.type || "image/webp" };
  if (memory.size >= MAX_ITEMS) {
    const first = memory.keys().next().value;
    if (first) memory.delete(first);
  }
  memory.set(storagePath, item);
  return item;
}

export function imageResponse(item: Cached) {
  return new Response(item.bytes, {
    headers: {
      "Content-Type": item.type,
      // الرابط بيتغير مع كل صورة جديدة (?v=…)، فالكاش آمن لمدة طويلة.
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
