"use server";

import { createAdminClient, createClient } from "@/lib/supabase/server";
import {
  createBunnyVideo,
  deleteBunnyVideo,
  getBunnyProjectsConfig,
  uploadBunnyVideoBody,
} from "@/lib/bunny/stream";
import { PROJECT_BUCKET } from "@/lib/projects/constants";
import { BUNNY_PROJECT_VIDEO_PREFIX } from "@/lib/projects/project-video";

/*
 * أداة لمرة واحدة (منى 22/12/2026): نقل فيديوهات مشاريع الطلاب القديمة من Supabase
 * لمكتبة مشاريع Bunny، علشان التشغيل ما يستهلكش من باقة Supabase.
 * Bunny بيضغط الفيديو لدقة 720p حسب إعدادات المكتبة.
 * الملف الأصلي بيفضل في Supabase زي ما هو (مش بيتحذف).
 */

async function requireAdmin() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("يجب تسجيل الدخول أولًا.");
  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
  if (!["admin", "super_admin"].includes(String(profile?.role ?? ""))) {
    throw new Error("هذه العملية للإدارة فقط.");
  }
}

export type StorageProjectVideo = { projectId: string; projectTitle: string; path: string; sizeMb: number | null };

export async function listStorageProjectVideos(): Promise<
  { ok: true; configured: boolean; videos: StorageProjectVideo[]; movedCount: number } | { ok: false; error: string }
> {
  try {
    await requireAdmin();
    const db = createAdminClient();
    const { data, error } = await db
      .from("student_projects")
      .select("id, project_title, video_storage_path")
      .not("video_storage_path", "is", null);
    if (error) throw error;

    const rows = (data ?? []) as Array<{ id: string; project_title: string | null; video_storage_path: string | null }>;
    const onStorage = rows.filter((row) => {
      const path = String(row.video_storage_path ?? "").trim();
      return path && !path.startsWith(BUNNY_PROJECT_VIDEO_PREFIX) && !/^https?:\/\//.test(path);
    });

    const sizes = new Map<string, number>();
    for (const row of onStorage) {
      const path = String(row.video_storage_path);
      const folder = path.split("/").slice(0, -1).join("/");
      const name = path.split("/").pop() ?? "";
      const { data: files } = await db.storage.from(PROJECT_BUCKET).list(folder, { search: name, limit: 5 });
      const file = files?.find((item) => item.name === name);
      const size = Number((file?.metadata as { size?: number } | null)?.size ?? 0);
      if (size > 0) sizes.set(path, size);
    }

    return {
      ok: true,
      configured: !!getBunnyProjectsConfig(),
      movedCount: rows.length - onStorage.length,
      videos: onStorage.map((row) => {
        const path = String(row.video_storage_path);
        const size = sizes.get(path);
        return {
          projectId: row.id,
          projectTitle: row.project_title ?? "مشروع",
          path,
          sizeMb: size ? Math.round((size / 1048576) * 10) / 10 : null,
        };
      }),
    };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "تعذر تحميل الفيديوهات." };
  }
}

/** نقل فيديو مشروع واحد لـ Bunny (واحد في كل مرة علشان ما نعدّيش وقت الطلب). */
export async function moveProjectVideoToBunny(
  projectId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  let createdVideoId: string | null = null;
  const library = getBunnyProjectsConfig();
  try {
    await requireAdmin();
    if (!library) throw new Error("مكتبة مشاريع Bunny مش متظبطة على السيرفر.");

    const db = createAdminClient();
    const { data: project, error } = await db
      .from("student_projects")
      .select("id, project_title, video_storage_path")
      .eq("id", projectId)
      .maybeSingle();
    if (error) throw error;
    const path = String(project?.video_storage_path ?? "").trim();
    if (!project || !path || path.startsWith(BUNNY_PROJECT_VIDEO_PREFIX) || /^https?:\/\//.test(path)) {
      throw new Error("الفيديو ده مش على Supabase.");
    }

    const { data: file, error: downloadError } = await db.storage.from(PROJECT_BUCKET).download(path);
    if (downloadError || !file) throw new Error(downloadError?.message ?? "تعذر تنزيل الفيديو من Supabase.");

    const video = await createBunnyVideo(
      `مشروع طالب — ${project.project_title ?? ""}`.slice(0, 200),
      library,
    );
    createdVideoId = video.guid;
    await uploadBunnyVideoBody(video.guid, await file.arrayBuffer(), library);

    const { error: updateError } = await db
      .from("student_projects")
      .update({ video_storage_path: `${BUNNY_PROJECT_VIDEO_PREFIX}${video.guid}`, video_url: null })
      .eq("id", projectId)
      .eq("video_storage_path", path);
    if (updateError) throw updateError;

    return { ok: true };
  } catch (error) {
    if (createdVideoId && library) {
      await deleteBunnyVideo(createdVideoId, library).catch(() => undefined);
    }
    return { ok: false, error: error instanceof Error ? error.message : "تعذر نقل الفيديو." };
  }
}
