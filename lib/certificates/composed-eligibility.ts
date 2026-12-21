import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { CERTIFICATE_ELIGIBLE_PERCENT } from "@/lib/certificates/threshold";

/*
 * شهادة من «اليوم الواحد + المجاني»:
 * الطالب بدون اشتراك احترافي يستحق الشهادة إذا كانت محاضرات رحلات اليوم الواحد
 * والرحلات المجانية التي اشترك فيها (اشتراك فعّال) تغطي كل محاضرات الرحلة الاحترافية
 * المتكاملة للكورس، وأكمل مشاهدتها كلها (100%).
 * - كورس بمرحلتين: شهادة الأساسيات إذا غطّى كل محاضرات الأساسيات، والمتقدم كذلك.
 * - كورس بمستوى واحد: شهادة Advanced إذا غطّى كل محاضرات الكورس الاحترافية.
 * - نسبة الإنجاز خاصة بالكورس نفسه (متوسط تقدم محاضرات الرحلة المتكاملة، غير المشترك فيها = 0).
 * - يُعتبر «مستحقًا» (وتصل الإدارة إشعارًا) من 80% نسبة إنجاز؛ الإصدار دائمًا يدوي.
 * لو الرحلة المتكاملة فيها محاضرات غير معروضة له كيوم واحد أو مجاني (أو لم يكملها) → «تغطية جزئية».
 *
 * قرار منى (21/12/2026):
 *  - الصف بيظهر في جدول الشهادات بس لو الطالب عنده اشتراك «يوم واحد» مفعّل في الكورس (المجاني لوحده ما يظهرش).
 *  - زرار الإصدار بيتفعّل بس لو الطالب مشترك (يوم واحد + مجاني) في 80% على الأقل من محاضرات الرحلة المتكاملة.
 *  - الاشتراك الموقوف بيظهر بس الإصدار متوقف.
 */

type AnyRow = Record<string, any>;
export type ComposedCertificateType = "fundamental" | "advanced";

export type ComposedTypeCoverage = {
  type: ComposedCertificateType;
  /** Professional lessons of this certificate the student watched (100%) through one-day / free journeys. */
  covered: number;
  total: number;
  /** covered === total. */
  complete: boolean;
  /**
   * نسبة الإنجاز في هذا الكورس فقط: متوسط تقدّم محاضرات الرحلة المتكاملة (من 100) لهذا الشهادة،
   * المحاضرة المكتملة = 100، المحاضرة اللي اشترك فيها وعنده فيها تقدم = نسبة تقدمها، وغير المشترك فيها = 0.
   */
  percent: number;
  /** percent ≥ 80 → «مستحق» (admin is notified). Below → manual issue only. */
  eligible: boolean;
  /** محاضرات الرحلة المتكاملة اللي الطالب مشترك فيها (يوم واحد + مجاني)، شاهدها أو لأ. */
  subscribed: number;
  /** subscribed ÷ total × 100. */
  subscribedPercent: number;
  /** subscribedPercent ≥ 80 → زرار الإصدار مفعّل. */
  canIssue: boolean;
};

export type ComposedEligibility = {
  userId: string;
  /** اشتراك «يوم واحد» اللي الشهادة بتتسجل عليه (اللي عليه شهادة قبل كده، وإلا الأحدث). */
  anchorEnrollmentId: string;
  /** اشتراك اليوم الواحد ده موقوف. */
  anchorSuspended: boolean;
  coverage: ComposedTypeCoverage[];
};

const NON_PRO = ["free", "free_session", "free_journey", "workshop", "one_day", "one_day_workshop"];
const PRO_TYPES = ["fundamental", "fundamentals", "advanced", "integrated", "professional", "career_path", "career"];
const norm = (v: unknown) => String(v ?? "").trim().toLowerCase().replaceAll("-", "_");
const part = (v: unknown) => {
  const p = norm(v);
  if (p === "fundamental" || p === "fundamentals") return "fundamental";
  if (p === "advanced") return "advanced";
  return "single";
};

function lessonIdOf(actionKey: unknown) {
  return String(actionKey ?? "").match(/^(?:workshop|free):lesson:([0-9a-f-]{36})/i)?.[1]?.toLowerCase() ?? null;
}

/** Professional (integrated) lessons of a course, by part — same rule as refresh_enrollment_progress. */
async function professionalLessons(db: SupabaseClient, courseId: string) {
  const [{ data: lessons }, { data: journeys }] = await Promise.all([
    db.from("lessons").select("id,course_part,status").eq("course_id", courseId).eq("status", "published"),
    db.from("journeys").select("id,journey_type,is_active").eq("course_id", courseId).eq("is_active", true),
  ]);
  const list = (lessons ?? []) as AnyRow[];
  const proJourneyIds = ((journeys ?? []) as AnyRow[])
    .filter((j) => !NON_PRO.includes(norm(j.journey_type)))
    .map((j) => String(j.id));
  let proLinked = new Set<string>();
  if (proJourneyIds.length && list.length) {
    const { data: links } = await db.from("lesson_journeys").select("lesson_id,journey_id").in("journey_id", proJourneyIds);
    proLinked = new Set(((links ?? []) as AnyRow[]).map((l) => String(l.lesson_id).toLowerCase()));
  }
  const isSplit = list.some((l) => part(l.course_part) !== "single");
  const out: Record<"fundamental" | "advanced" | "single", string[]> = { fundamental: [], advanced: [], single: [] };
  for (const l of list) {
    const id = String(l.id).toLowerCase();
    const p = part(l.course_part);
    if (p !== "single") out[p].push(id);
    else if (!isSplit && (proLinked.size === 0 || proLinked.has(id))) out.single.push(id);
  }
  return { isSplit, lessons: out };
}

/**
 * Students of a course who earned a certificate through one-day + free journeys.
 * Students with an active professional enrollment in the course are left out
 * (their certificate comes from that enrollment as usual).
 */
export async function getComposedCertificateEligibility(
  db: SupabaseClient,
  courseId: string,
  onlyUserId?: string,
): Promise<ComposedEligibility[]> {
  let query = db
    .from("enrollments")
    .select("id,user_id,journey_type,action_key,status,created_at")
    .eq("course_id", courseId)
    .in("status", ["active", "suspended"]);
  if (onlyUserId) query = query.eq("user_id", onlyUserId);
  const { data: enrollments } = await query;
  const rows = (enrollments ?? []) as AnyRow[];

  const ONE_DAY = ["workshop", "one_day", "one_day_workshop"];
  const byUser = new Map<string, { pro: boolean; lessons: Set<string>; oneDay: AnyRow[]; anchor: AnyRow | null }>();
  for (const e of rows) {
    const userId = String(e.user_id ?? "");
    if (!userId) continue;
    const entry = byUser.get(userId) ?? { pro: false, lessons: new Set<string>(), oneDay: [], anchor: null };
    const kind = norm(e.journey_type);
    // اشتراك احترافي مفعّل (أو موقوف) → شهادته من اشتراكه العادي.
    if (PRO_TYPES.includes(kind)) entry.pro = true;
    else if (NON_PRO.includes(kind)) {
      const lessonId = lessonIdOf(e.action_key);
      if (lessonId) entry.lessons.add(lessonId);
      if (ONE_DAY.includes(kind)) entry.oneDay.push(e);
    }
    byUser.set(userId, entry);
  }
  // لازم اشتراك «يوم واحد» واحد على الأقل (المجاني لوحده ما يطلعش في جدول الشهادات).
  const withOneDay = [...byUser.entries()].filter(([, v]) => !v.pro && v.oneDay.length > 0 && v.lessons.size > 0);
  if (!withOneDay.length) return [];

  // الشهادة بتتسجل على اشتراك يوم واحد عليه شهادة قبل كده، وإلا الأحدث (المفعّل قبل الموقوف).
  const oneDayIds = withOneDay.flatMap(([, v]) => v.oneDay.map((e) => String(e.id)));
  const { data: issuedOn } = await db.from("certificates").select("enrollment_id").in("enrollment_id", oneDayIds);
  const withCertificate = new Set(((issuedOn ?? []) as AnyRow[]).map((c) => String(c.enrollment_id)));
  for (const [, v] of withOneDay) {
    const sorted = [...v.oneDay].sort(
      (a, b) =>
        Number(withCertificate.has(String(b.id))) - Number(withCertificate.has(String(a.id))) ||
        Number(b.status === "active") - Number(a.status === "active") ||
        String(b.created_at).localeCompare(String(a.created_at)),
    );
    v.anchor = sorted[0] ?? null;
  }
  const candidates = withOneDay.filter(([, v]) => v.anchor);

  const { isSplit, lessons } = await professionalLessons(db, courseId);
  const groups: Array<[ComposedCertificateType, string[]]> = isSplit
    ? [["fundamental", lessons.fundamental], ["advanced", lessons.advanced]]
    : [["advanced", lessons.single]];
  const allPro = groups.flatMap(([, ids]) => ids);
  if (!allPro.length) return [];

  const { data: progress } = await db
    .from("lesson_progress")
    .select("user_id,lesson_id,completed,progress_percent")
    .in("user_id", candidates.map(([userId]) => userId))
    .in("lesson_id", allPro);
  const done = new Set<string>();
  const pct = new Map<string, number>();
  for (const p of (progress ?? []) as AnyRow[]) {
    const key = `${p.user_id}:${String(p.lesson_id).toLowerCase()}`;
    const value = p.completed === true ? 100 : Math.max(0, Math.min(100, Number(p.progress_percent) || 0));
    if (value >= 100) done.add(key);
    pct.set(key, Math.max(pct.get(key) ?? 0, value));
  }

  const out: ComposedEligibility[] = [];
  for (const [userId, v] of candidates) {
    const coverage: ComposedTypeCoverage[] = [];
    for (const [type, ids] of groups) {
      if (!ids.length) continue;
      const covered = ids.filter((id) => v.lessons.has(id) && done.has(`${userId}:${id}`)).length;
      // نسبة الإنجاز: تقدم المحاضرات المشترك فيها فقط (غير المشترك = 0) ÷ كل محاضرات الكورس
      const sum = ids.reduce((acc, id) => (v.lessons.has(id) ? acc + (pct.get(`${userId}:${id}`) ?? 0) : acc), 0);
      const percent = Math.round(sum / ids.length);
      const subscribed = ids.filter((id) => v.lessons.has(id)).length;
      const subscribedPercent = Math.round((subscribed / ids.length) * 100);
      // يظهر لو مشترك في محاضرة واحدة على الأقل من الشهادة دي.
      if (subscribed > 0) {
        coverage.push({
          type,
          covered,
          total: ids.length,
          complete: covered === ids.length,
          percent,
          eligible: percent >= CERTIFICATE_ELIGIBLE_PERCENT,
          subscribed,
          subscribedPercent,
          canIssue: subscribedPercent >= CERTIFICATE_ELIGIBLE_PERCENT,
        });
      }
    }
    if (coverage.length) {
      out.push({
        userId,
        anchorEnrollmentId: String(v.anchor!.id),
        anchorSuspended: v.anchor!.status === "suspended",
        coverage,
      });
    }
  }
  return out;
}
