import { imageResponse, readTemplateObject } from "@/lib/certificates/template-images";
import { createAdminClient } from "@/lib/supabase/server";

/* صورة شهادة الكورس المرفوعة من لوحة التحكم (بتتطلب بس وقت عرض شهادة). */
export async function GET(_request: Request, context: { params: Promise<{ courseId: string; kind: string }> }) {
  const { courseId, kind } = await context.params;
  if (!/^[0-9a-f-]{36}$/i.test(courseId) || !["F", "A"].includes(kind)) {
    return new Response("Not found", { status: 404 });
  }

  const { data } = await createAdminClient()
    .from("course_certificate_images")
    .select("storage_path")
    .eq("course_id", courseId)
    .eq("kind", kind)
    .maybeSingle();
  if (!data?.storage_path) return new Response("Not found", { status: 404 });

  const item = await readTemplateObject(data.storage_path);
  if (!item) return new Response("Not found", { status: 404 });
  return imageResponse(item);
}
