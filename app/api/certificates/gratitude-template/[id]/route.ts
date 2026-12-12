import { imageResponse, readTemplateObject } from "@/lib/certificates/template-images";
import { createAdminClient } from "@/lib/supabase/server";

/* صورة قالب شهادة الامتنان المرفوعة من لوحة التحكم (بتتطلب بس وقت عرض شهادة). */
export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new Response("Not found", { status: 404 });

  const { data } = await createAdminClient()
    .from("gratitude_certificate_templates")
    .select("image_path")
    .eq("id", id)
    .maybeSingle();
  const path = String(data?.image_path ?? "");
  if (!path) return new Response("Not found", { status: 404 });
  if (path.startsWith("/")) return Response.redirect(new URL(path, _request.url), 308);

  const item = await readTemplateObject(path);
  if (!item) return new Response("Not found", { status: 404 });
  return imageResponse(item);
}
