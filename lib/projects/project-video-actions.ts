"use server";

import { createClient } from "@/lib/supabase/server";
import {
  createBunnyTusCredentials,
  createBunnyVideo,
  getBunnyProjectsConfig,
  getBunnyVideo,
} from "@/lib/bunny/stream";

import {
  ALLOWED_PROJECT_VIDEO_TYPES,
  MAX_PROJECT_VIDEO_SIZE,
  PROJECT_BUCKET,
} from "./constants";
import {
  BUNNY_PROJECT_VIDEO_PREFIX,
  deleteBunnyProjectVideo,
  isBunnyProjectVideo,
} from "./project-video";

/*
 * رفع فيديو مشروع الطالب على Bunny بدل Supabase (منى 22/12/2026).
 * المتصفح بيرفع الملف مباشرة لـ Bunny (TUS) بتصريح بيتعمل هنا،
 * وبعدها attachProjectBunnyVideo بيربط الفيديو بالمشروع ويمسح القديم.
 */

type StartResult =
  | { mode: "storage" }
  | {
      mode: "bunny";
      videoId: string;
      libraryId: string;
      expirationTime: number;
      signature: string;
      endpoint: string;
    }
  | { mode: "error"; message: string };

async function ownProject(projectId: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: project } = await supabase
    .from("student_projects")
    .select("id,user_id,project_title,video_storage_path")
    .eq("id", projectId)
    .eq("user_id", user.id)
    .maybeSingle();

  return project ? { supabase, user, project } : null;
}

export async function startProjectVideoUpload(input: {
  projectId: string;
  fileName: string;
  fileType: string;
  fileSize: number;
}): Promise<StartResult> {
  const library = getBunnyProjectsConfig();
  if (!library) return { mode: "storage" };

  if (!(ALLOWED_PROJECT_VIDEO_TYPES as readonly string[]).includes(input.fileType)) {
    return { mode: "error", message: "VIDEO_TYPE_NOT_ALLOWED" };
  }
  if (!(input.fileSize > 0) || input.fileSize > MAX_PROJECT_VIDEO_SIZE) {
    return { mode: "error", message: "VIDEO_TOO_LARGE" };
  }

  const owned = await ownProject(input.projectId);
  if (!owned) return { mode: "error", message: "PROJECT_NOT_FOUND" };

  try {
    const title = `مشروع طالب — ${owned.project.project_title ?? ""} — ${input.fileName}`.slice(0, 200);
    const video = await createBunnyVideo(title, library);
    return { mode: "bunny", ...createBunnyTusCredentials(video.guid, library) };
  } catch (error) {
    console.error("BUNNY PROJECT UPLOAD SESSION FAILED", error);
    return { mode: "error", message: "VIDEO_UPLOAD_SESSION_FAILED" };
  }
}

export async function attachProjectBunnyVideo(input: {
  projectId: string;
  videoId: string;
}): Promise<{ success: boolean; message?: string }> {
  const library = getBunnyProjectsConfig();
  if (!library || !/^[0-9a-f-]{36}$/i.test(input.videoId)) {
    return { success: false, message: "VIDEO_NOT_FOUND" };
  }

  const owned = await ownProject(input.projectId);
  if (!owned) return { success: false, message: "PROJECT_NOT_FOUND" };

  // نتأكد إن الفيديو فعلًا اترفع على مكتبة المشاريع.
  try {
    await getBunnyVideo(input.videoId, library);
  } catch {
    return { success: false, message: "VIDEO_NOT_FOUND" };
  }

  const previousPath = owned.project.video_storage_path as string | null;
  const nextPath = `${BUNNY_PROJECT_VIDEO_PREFIX}${input.videoId}`;

  const { error } = await owned.supabase
    .from("student_projects")
    .update({ video_storage_path: nextPath, video_url: null, updated_at: new Date().toISOString() })
    .eq("id", input.projectId)
    .eq("user_id", owned.user.id);
  if (error) return { success: false, message: error.message };

  if (previousPath && previousPath !== nextPath) {
    if (isBunnyProjectVideo(previousPath)) {
      await deleteBunnyProjectVideo(previousPath);
    } else if (!/^https?:\/\//.test(previousPath)) {
      await owned.supabase.storage.from(PROJECT_BUCKET).remove([previousPath]);
    }
  }

  return { success: true };
}
