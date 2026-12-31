import "server-only";

import { createAdminClient, createClient } from "@/lib/supabase/server";

/*
 * تجربة المشاهدة دون اتصال (منى 31/12/2026):
 * - على مكتبة Bunny التجريبية «Masar Test» (العلامة مطبوعة جوه الفيديو)، ولحسابات الأدمن بس.
 * - متغيرات DigitalOcean: BUNNY_TEST_LIBRARY_ID و BUNNY_TEST_API_KEY و BUNNY_TEST_CDN_HOSTNAME.
 */
export type OfflineLibrary = { libraryId: string; apiKey: string; cdnHostname: string };

export function getOfflineTestLibrary(): OfflineLibrary | null {
  const libraryId = process.env.BUNNY_TEST_LIBRARY_ID?.trim();
  const apiKey = process.env.BUNNY_TEST_API_KEY?.trim();
  const cdnHostname = process.env.BUNNY_TEST_CDN_HOSTNAME?.trim().replace(/^https?:\/\//, "").replace(/\/$/, "");
  if (!libraryId || !apiKey || !cdnHostname) return null;
  return { libraryId, apiKey, cdnHostname };
}

export type OfflineViewer = {
  userId: string;
  fullName: string;
  email: string;
  masarId: number | null;
};

/** المستخدم الحالي لو مسموح له بالتجربة (أدمن نشط)، وإلا null. */
export async function getOfflineTrialViewer(): Promise<OfflineViewer | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const admin = createAdminClient();
  const [{ data: profile }, { data: registry }] = await Promise.all([
    admin.from("profiles").select("full_name,email,role,is_active").eq("id", user.id).maybeSingle(),
    admin.from("student_registry").select("masar_id").eq("user_id", user.id).maybeSingle(),
  ]);
  if (!profile || profile.is_active === false || !["admin", "super_admin"].includes(String(profile.role))) {
    return null;
  }
  return {
    userId: user.id,
    fullName: String(profile.full_name ?? "").trim(),
    email: String(profile.email ?? user.email ?? "").trim(),
    masarId: registry?.masar_id ? Number(registry.masar_id) : null,
  };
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

/** الجهاز المسموح له بالتنزيل. بيرجع "ok" أو "other_device". */
export async function checkOfflineDevice(userId: string, deviceId: string, deviceLabel: string | null, bind: boolean) {
  const admin = createAdminClient();
  const { data: row } = await admin.from("offline_devices").select("device_id").eq("user_id", userId).maybeSingle();
  if (!row) {
    if (!bind) return "ok" as const;
    await admin.from("offline_devices").insert({ user_id: userId, device_id: deviceId, device_label: deviceLabel });
    return "ok" as const;
  }
  if (row.device_id !== deviceId) return "other_device" as const;
  await admin.from("offline_devices").update({ last_seen_at: new Date().toISOString() }).eq("user_id", userId);
  return "ok" as const;
}
