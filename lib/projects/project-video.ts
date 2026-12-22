import "server-only";

import {
  deleteBunnyVideo,
  getBunnyProjectsConfig,
  getBunnyVideo,
} from "@/lib/bunny/stream";

/*
 * فيديوهات مشاريع الطلاب على Bunny Stream (منى 22/12/2026).
 *
 * الفيديو اللي على Bunny بيتسجل في student_projects.video_storage_path بالشكل
 * "bunny:<videoId>"، والقديم اللي على Supabase بيفضل مسار عادي جوه bucket student-projects.
 * العرض كله بيعدي على /api/project-video، فالمشغّلات نفسها ما اتغيرتش.
 */
export const BUNNY_PROJECT_VIDEO_PREFIX = "bunny:";

/* أعلى دقة بنعرضها لفيديو المشروع: كفاية لقراءة شاشة البرنامج، وأخف بكتير من الأصل. */
const MAX_PROJECT_VIDEO_HEIGHT = 720;

export function isBunnyProjectVideo(path: string | null | undefined): boolean {
  return typeof path === "string" && path.startsWith(BUNNY_PROJECT_VIDEO_PREFIX);
}

export function bunnyVideoIdFromPath(path: string): string | null {
  if (!isBunnyProjectVideo(path)) return null;
  const id = path.slice(BUNNY_PROJECT_VIDEO_PREFIX.length).trim();
  return /^[0-9a-f-]{36}$/i.test(id) ? id : null;
}

/**
 * رابط ملف MP4 المضغوط على Bunny (لحد 720p).
 * - "processing": Bunny لسه بيجهّز الفيديو (بياخد دقايق بعد الرفع).
 * - null: الفيديو مش موجود أو المكتبة مش متظبطة.
 */
export async function resolveBunnyProjectVideoUrl(
  path: string,
): Promise<string | "processing" | null> {
  const library = getBunnyProjectsConfig();
  const videoId = bunnyVideoIdFromPath(path);
  if (!library || !videoId) return null;

  let video;
  try {
    video = await getBunnyVideo(videoId, library);
  } catch {
    return null;
  }

  const heights = String(video?.availableResolutions ?? "")
    .split(",")
    .map((value) => Number.parseInt(value, 10))
    .filter((value) => Number.isFinite(value) && value > 0 && value <= MAX_PROJECT_VIDEO_HEIGHT)
    .sort((a, b) => b - a);

  const ready = video?.status === 3 || video?.status === 4;
  if (!ready || heights.length === 0) {
    return video?.status === 5 || video?.status === 8 ? null : "processing";
  }

  return `https://${library.cdnHostname}/${videoId}/play_${heights[0]}p.mp4`;
}

/** حذف فيديو مشروع من Bunny (لما الطالب يغيّره أو يمسحه). */
export async function deleteBunnyProjectVideo(path: string) {
  const library = getBunnyProjectsConfig();
  const videoId = bunnyVideoIdFromPath(path);
  if (!library || !videoId) return;
  try {
    await deleteBunnyVideo(videoId, library);
  } catch (error) {
    console.error("BUNNY PROJECT VIDEO DELETE FAILED", error);
  }
}
