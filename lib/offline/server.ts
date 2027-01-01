import "server-only";

import { createAdminClient, createClient } from "@/lib/supabase/server";

/*
 * المشاهدة دون اتصال (منى 31/12/2026).
 * - التجربة: مكتبة Bunny «Masar Test» لحسابات الأدمن (BUNNY_TEST_*).
 * - الطلاب: محاضراتهم من مكتبة الأوفلاين اللي العلامة مطبوعة في فيديوهاتها (BUNNY_OFFLINE_*)،
 *   والمحاضرة لازم يكون ليها lessons.offline_video_id، وحسب اشتراكه في offline_subscriptions.
 */
export type OfflineLibrary = { libraryId: string; apiKey: string; cdnHostname: string };

function libraryFromEnv(prefix: string): OfflineLibrary | null {
  const libraryId = process.env[`${prefix}_LIBRARY_ID`]?.trim();
  const apiKey = process.env[`${prefix}_API_KEY`]?.trim();
  const cdnHostname = process.env[`${prefix}_CDN_HOSTNAME`]?.trim().replace(/^https?:\/\//, "").replace(/\/$/, "");
  if (!libraryId || !apiKey || !cdnHostname) return null;
  return { libraryId, apiKey, cdnHostname };
}

export function getOfflineTestLibrary(): OfflineLibrary | null {
  return libraryFromEnv("BUNNY_TEST");
}

export function getOfflineLessonsLibrary(): OfflineLibrary | null {
  return libraryFromEnv("BUNNY_OFFLINE");
}

export type OfflineViewer = {
  userId: string;
  fullName: string;
  email: string;
  masarId: number | null;
  isAdmin: boolean;
  /** الأدمن أو حسابات الفريق (is_internal). خدمة الأوفلاين ظاهرة ليهم بس لحد ما تتفتح للطلاب (منى 1/1/2027). */
  isTeam: boolean;
};

/** خدمة المشاهدة دون اتصال ظاهرة للحساب ده؟ مخفية عن الطلاب مؤقتًا لحد ما النظام يتظبط (منى 1/1/2027). */
export function offlineFeatureEnabledFor(viewer: OfflineViewer | null) {
  return Boolean(viewer?.isTeam);
}

export type DeviceKind = "mobile" | "desktop";

export type OfflineSubscriptionRow = {
  user_id: string;
  mode: "course" | "lectures" | null;
  course_id: string | null;
  course_part: string | null;
  lesson_ids: string[] | null;
  device_kind: DeviceKind | null;
  status: "inactive" | "active" | "stopped";
  starts_at: string | null;
  expires_at: string | null;
};

/** المستخدم الحالي (أي حساب نشط مسجّل دخوله). */
export async function getOfflineViewer(): Promise<OfflineViewer | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const admin = createAdminClient();
  const [{ data: profile }, { data: registry }] = await Promise.all([
    admin.from("profiles").select("full_name,email,role,is_active,is_internal").eq("id", user.id).maybeSingle(),
    admin.from("student_registry").select("masar_id").eq("user_id", user.id).maybeSingle(),
  ]);
  if (!profile || profile.is_active === false) return null;
  return {
    userId: user.id,
    fullName: String(profile.full_name ?? "").trim(),
    email: String(profile.email ?? user.email ?? "").trim(),
    masarId: registry?.masar_id ? Number(registry.masar_id) : null,
    isAdmin: ["admin", "super_admin"].includes(String(profile.role)),
    isTeam: ["admin", "super_admin"].includes(String(profile.role)) || profile.is_internal === true,
  };
}

/**
 * عرض الأدمن لصفحة طالب: لو الطلب فيه ?userId= والمستخدم الحالي أدمن، بنرجّع بيانات الطالب ده
 * (من غير صلاحيات الأدمن) علشان الأدمن يشوف الصفحة بالظبط زي الطالب. غير كده: المستخدم الحالي.
 */
export async function getOfflineViewerForRequest(request: Request): Promise<OfflineViewer | null> {
  const viewer = await getOfflineViewer();
  const previewId = new URL(request.url).searchParams.get("userId")?.trim() ?? "";
  if (!viewer || !viewer.isAdmin || !/^[0-9a-f-]{36}$/i.test(previewId) || previewId === viewer.userId) return viewer;

  const admin = createAdminClient();
  const [{ data: profile }, { data: registry }] = await Promise.all([
    admin.from("profiles").select("full_name,email,is_internal").eq("id", previewId).maybeSingle(),
    admin.from("student_registry").select("masar_id").eq("user_id", previewId).maybeSingle(),
  ]);
  if (!profile) return null;
  return {
    userId: previewId,
    fullName: String(profile.full_name ?? "").trim(),
    email: String(profile.email ?? "").trim(),
    masarId: registry?.masar_id ? Number(registry.masar_id) : null,
    isAdmin: false,
    // عرض الأدمن لصفحة الطالب: بيشوف اللي الطالب بيشوفه بالظبط.
    isTeam: profile.is_internal === true,
  };
}

/** للتجربة: المستخدم الحالي لو أدمن نشط، وإلا null. */
export async function getOfflineTrialViewer(): Promise<OfflineViewer | null> {
  const viewer = await getOfflineViewer();
  return viewer?.isAdmin ? viewer : null;
}

/** كود الطالب: MM + سنة وشهر آخر تحقق (بتوقيت السعودية) + رقم الطالب من 4 خانات. */
export function studentCodeFor(viewer: OfflineViewer, at = new Date()) {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Riyadh", year: "2-digit", month: "2-digit" }).formatToParts(at);
  const yy = parts.find((part) => part.type === "year")?.value ?? "00";
  const mm = parts.find((part) => part.type === "month")?.value ?? "00";
  const number = viewer.masarId ? String(viewer.masarId).padStart(4, "0") : viewer.userId.replace(/-/g, "").slice(0, 4).toUpperCase();
  return `MM-${yy}${mm}${number}`;
}

/** مدة صلاحية التنزيلات من آخر اتصال بالإنترنت. */
export const OFFLINE_CHECK_DAYS = 7;

export async function bunnyLibraryFetch(library: OfflineLibrary, path: string) {
  const response = await fetch(`https://video.bunnycdn.com/library/${library.libraryId}${path}`, {
    headers: { Accept: "application/json", AccessKey: library.apiKey },
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`BUNNY_${response.status}`);
  return response.json();
}

export function normalizeDeviceKind(value: unknown): DeviceKind {
  return value === "mobile" ? "mobile" : "desktop";
}

/**
 * الجهاز المسموح له بالتنزيل: أول جهاز (من النوع المسموح) بيتربط لوحده.
 * بيرجّع "ok" أو "other_device" أو "wrong_kind".
 */
export async function checkOfflineDevice(
  userId: string,
  deviceId: string,
  deviceLabel: string | null,
  bind: boolean,
  kind: DeviceKind,
  requiredKind: DeviceKind | null,
) {
  if (requiredKind && requiredKind !== kind) return "wrong_kind" as const;
  const admin = createAdminClient();
  const { data: row } = await admin.from("offline_devices").select("device_id").eq("user_id", userId).maybeSingle();
  if (!row) {
    if (!bind) return "ok" as const;
    await admin.from("offline_devices").insert({ user_id: userId, device_id: deviceId, device_label: deviceLabel, device_kind: kind });
    return "ok" as const;
  }
  if (row.device_id !== deviceId) return "other_device" as const;
  await admin.from("offline_devices").update({ last_seen_at: new Date().toISOString() }).eq("user_id", userId);
  return "ok" as const;
}

export async function loadOfflineSubscription(userId: string): Promise<OfflineSubscriptionRow | null> {
  const { data } = await createAdminClient()
    .from("offline_subscriptions")
    .select("user_id,mode,course_id,course_part,lesson_ids,device_kind,status,starts_at,expires_at")
    .eq("user_id", userId)
    .maybeSingle();
  return (data as OfflineSubscriptionRow | null) ?? null;
}

export function subscriptionIsActive(sub: OfflineSubscriptionRow | null) {
  return !!sub && sub.status === "active" && !!sub.expires_at && new Date(sub.expires_at).getTime() > Date.now();
}

export type EntitledLesson = { id: string; title: string; courseTitle: string; number: number; videoId: string | null };

/** المحاضرات المسموح بتنزيلها حسب الاشتراك (كورس كامل = مستوى واحد، أو المحاضرات المختارة). */
export async function entitledLessons(sub: OfflineSubscriptionRow): Promise<EntitledLesson[]> {
  const admin = createAdminClient();
  let query = admin
    .from("lessons")
    .select("id,title,title_ar,course_id,course_part,sort_order,offline_video_id,courses(title)")
    .eq("status", "published")
    .order("sort_order", { ascending: true });
  if (sub.mode === "course" && sub.course_id) {
    query = query.eq("course_id", sub.course_id);
    if (sub.course_part && sub.course_part !== "all") query = query.eq("course_part", sub.course_part);
  } else if (sub.mode === "lectures" && (sub.lesson_ids ?? []).length) {
    query = query.in("id", sub.lesson_ids ?? []);
  } else {
    return [];
  }
  const { data } = await query;
  return ((data ?? []) as Array<Record<string, unknown>>).map((row, index) => ({
    id: String(row.id),
    title: String(row.title_ar || row.title || "محاضرة"),
    courseTitle: String((row.courses as { title?: string } | null)?.title ?? ""),
    number: index + 1,
    videoId: row.offline_video_id ? String(row.offline_video_id) : null,
  }));
}
