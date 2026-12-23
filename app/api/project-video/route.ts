import { createAdminClient, createClient } from "@/lib/supabase/server";
import { PROJECT_BUCKET } from "@/lib/projects/constants";
import { isBunnyProjectVideo, resolveBunnyProjectVideoUrl } from "@/lib/projects/project-video";

/*
 * فيديو مشروع الطالب: الرابط الموقّع من Supabase بيتجهّز هنا بس لما الزائر يدوس تشغيل
 * (عناصر الفيديو preload="none")، بدل ما يتجهّز لكل الفيديوهات مع كل زيارة للصفحة.
 *
 * الإتاحة زي صور المشاريع:
 * - مشروع معتمد: للجميع (معروض أصلًا في صفحات المنصة).
 * - غير ذلك: لصاحب المشروع أو الأدمن فقط.
 */
export const dynamic = "force-dynamic";

const SIGN_SECONDS = 60 * 60;

function notFound() {
  return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
}

export async function GET(request: Request) {
  const id = new URL(request.url).searchParams.get("id")?.trim() ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(id)) return notFound();

  const admin = createAdminClient();
  const { data: project } = await admin
    .from("student_projects")
    .select("user_id,status,video_storage_path,video_url")
    .eq("id", id)
    .maybeSingle();

  const path = String(project?.video_storage_path ?? "").trim();
  if (!project || !path) return notFound();

  if (project.status !== "approved") {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return notFound();
    if (user.id !== project.user_id) {
      const { data: profile } = await supabase.from("profiles").select("role,is_active").eq("id", user.id).maybeSingle();
      const isAdmin = !!profile && profile.is_active !== false && ["admin", "super_admin"].includes(String(profile.role));
      if (!isAdmin) return notFound();
    }
  }

  if (/^https?:\/\//.test(path)) return Response.redirect(path, 302);

  // فيديو على Bunny: نحوّل لملف MP4 المضغوط (لحد 720p) بدل التخزين بتاع Supabase.
  if (isBunnyProjectVideo(path)) {
    const url = await resolveBunnyProjectVideoUrl(path);
    if (url === "processing") {
      return new Response("Video is still processing", {
        status: 409,
        headers: { "Cache-Control": "no-store", "Retry-After": "60" },
      });
    }
    if (!url) return notFound();
    return new Response(null, {
      status: 302,
      headers: { Location: url, "Cache-Control": "private, max-age=3000" },
    });
  }

  const { data, error } = await admin.storage.from(PROJECT_BUCKET).createSignedUrl(path, SIGN_SECONDS);
  if (error || !data?.signedUrl) return notFound();

  return new Response(null, {
    status: 302,
    headers: {
      Location: data.signedUrl,
      // نفس الزائر لو شغّل الفيديو تاني خلال ساعة ما يحتاجش رابط جديد.
      "Cache-Control": "private, max-age=3000",
    },
  });
}
