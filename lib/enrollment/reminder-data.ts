import "server-only";

import { createAdminClient } from "@/lib/supabase/server";

import type { InterestCourse } from "./whatsapp-message";

type DB = ReturnType<typeof createAdminClient>;

/*
 * «اهتمامات» الطالب (منى 25/12/2026): كل كورس ضغط فيه «طلب اشتراك» (الطلب لسه مستني أو اترفض/اتلغى)
 * وما عندوش فيه اشتراك مفعّل أو موقوف أو مكتمل. الرحلات المجانية مش داخلة.
 */
export const FREE_TYPES = new Set(["free", "free_session", "free-session", "free_journey", "free-journey"]);

export type InterestRow = {
  id: string;
  user_id: string;
  course_id: string;
  status: string;
  journey_type: string | null;
  course_title: string | null;
  station_title: string | null;
  pending_since: string | null;
  pending_reminders_sent: number | null;
  created_at: string | null;
};

export type StudentInterest = {
  userId: string;
  /** كل الكورسات اللي طلبها (مستني + مرفوض/ملغي): للتذكير لمرة واحدة بس. */
  courses: InterestCourse[];
  /** الكورسات اللي طلبها لسه «قيد المراجعة»: التذكيرات العادية. */
  pendingCourses: InterestCourse[];
  pendingRows: InterestRow[];
};

export async function loadStudentInterests(db: DB, userIds?: string[]): Promise<Map<string, StudentInterest>> {
  let query = db
    .from("enrollments")
    .select("id,user_id,course_id,status,journey_type,course_title,station_title,pending_since,pending_reminders_sent,created_at")
    .not("user_id", "is", null)
    .in("status", ["pending", "rejected", "cancelled", "active", "completed", "suspended"]);
  if (userIds?.length) query = query.in("user_id", userIds);
  const { data, error } = await query.limit(5000);
  if (error) throw new Error(error.message);

  const rows = ((data ?? []) as InterestRow[]).filter(
    (row) => !FREE_TYPES.has(String(row.journey_type ?? "").toLowerCase()),
  );

  const owned = new Set(
    rows
      .filter((row) => ["active", "completed", "suspended"].includes(row.status))
      .map((row) => `${row.user_id}:${row.course_id}`),
  );

  const byUser = new Map<string, StudentInterest>();
  const sorted = rows
    .filter((row) => ["pending", "rejected", "cancelled"].includes(row.status))
    .filter((row) => !owned.has(`${row.user_id}:${row.course_id}`))
    .sort((a, b) => Date.parse(String(b.created_at)) - Date.parse(String(a.created_at)));

  for (const row of sorted) {
    const entry = byUser.get(row.user_id) ?? { userId: row.user_id, courses: [], pendingCourses: [], pendingRows: [] };
    const course = {
      courseId: row.course_id,
      title: String(row.station_title || row.course_title || "الكورس").trim(),
      journeyType: row.journey_type,
    };
    if (!entry.courses.some((c) => c.courseId === row.course_id)) entry.courses.push(course);
    if (row.status === "pending") {
      entry.pendingRows.push(row);
      if (!entry.pendingCourses.some((c) => c.courseId === row.course_id)) entry.pendingCourses.push(course);
    }
    byUser.set(row.user_id, entry);
  }

  return byUser;
}

export type ReminderProfile = {
  id: string;
  full_name: string | null;
  email: string | null;
  country: string | null;
  role: string | null;
  is_internal: boolean | null;
  is_active: boolean | null;
};

export async function loadReminderProfiles(db: DB, userIds: string[]) {
  const map = new Map<string, ReminderProfile>();
  if (userIds.length === 0) return map;
  const { data } = await db
    .from("profiles")
    .select("id,full_name,email,country,role,is_internal,is_active")
    .in("id", userIds);
  for (const profile of (data ?? []) as ReminderProfile[]) map.set(profile.id, profile);
  return map;
}

/** حسابات الفريق والأدمن والموقوفة ما بيوصلهاش تذكيرات. */
export function canReceiveReminders(profile: ReminderProfile | undefined) {
  return !!profile && profile.is_internal !== true && profile.is_active !== false && !["admin", "super_admin"].includes(String(profile.role ?? ""));
}
