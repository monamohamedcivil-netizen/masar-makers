import { createAdminClient } from "@/lib/supabase/server";

/*
 * مصدر بيانات «جواز مسار».
 *
 * - liveSource: نفس الاستعلامات الأصلية لطالب واحد (صفحة الطالب).
 * - createBulkPassportSource(): يحمّل كل الجداول المطلوبة مرة واحدة (حوالي 11 طلب)
 *   ثم يرد على نفس الأسئلة من الذاكرة لأي عدد من الطلاب.
 *   يُستخدم في جدول الطلاب وتجهيز السحب الشهري بدل طلبات منفصلة لكل طالب.
 *
 * كل دالة ترجع نفس شكل نتيجة Supabase ({ data, error }) ونفس الفلاتر بالظبط،
 * فحساب الجواز نفسه لا يتغير.
 */

type DbError = { message: string } | null;
type ListResult<T> = { data: T[] | null; error: DbError };
type OneResult<T> = { data: T | null; error: DbError };
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;
type LessonProgressRow = { lesson_id: string; completed: boolean | null; progress_percent: number | string | null };

export const PASSPORT_ENROLLMENT_SELECT = `
      id,
      course_id,
      journey_type,
      action_key,
      status,
      progress_percent,
      imported_progress_percent,
      split_progress,
      imported_split_progress,
      courses (
  id,
  slug,
  title,
  title_ar,
  course_code,
  station_id,
  level
)
    `;

export interface PassportSource {
  enrollments(userId: string): Promise<ListResult<Row>>;
  stations(stationIds: string[]): Promise<ListResult<{ id: string; icon_url: string | null }>>;
  courseProgress(userId: string, courseIds: string[]): Promise<ListResult<Row>>;
  publishedLessons(courseIds: string[]): Promise<ListResult<{ id: string; course_id: string; course_part: string | null }>>;
  lessonProgress(userId: string, lessonIds: string[]): Promise<ListResult<LessonProgressRow>>;
  rewardProfile(userId: string): Promise<OneResult<Row>>;
  surveys(userId: string): Promise<ListResult<Row>>;
  projects(userId: string): Promise<ListResult<Row>>;
  bonusPoints(userId: string): Promise<ListResult<Row>>;
  registryIdForUser(userId: string): Promise<OneResult<{ id: string }>>;
  completedDraws(): Promise<ListResult<Row>>;
}

/* ---------------- المصدر الأصلي (طالب واحد) ---------------- */

export const liveSource: PassportSource = {
  async enrollments(userId) {
    return createAdminClient().from("enrollments").select(PASSPORT_ENROLLMENT_SELECT).eq("user_id", userId);
  },
  async stations(stationIds) {
    return createAdminClient().from("course_stations").select("id,icon_url").in("id", stationIds);
  },
  async courseProgress(userId, courseIds) {
    return createAdminClient()
      .from("student_course_progress")
      .select("course_id,progress_percent")
      .eq("user_id", userId)
      .in("course_id", courseIds);
  },
  async publishedLessons(courseIds) {
    return createAdminClient()
      .from("lessons")
      .select("id,course_id,course_part")
      .in("course_id", courseIds)
      .eq("status", "published");
  },
  async lessonProgress(userId, lessonIds) {
    return createAdminClient()
      .from("lesson_progress")
      .select("lesson_id,completed,progress_percent")
      .eq("user_id", userId)
      .in("lesson_id", lessonIds);
  },
  async rewardProfile(userId) {
    return createAdminClient()
      .from("profiles")
      .select(
        `
      redeemed_rewards,
      last_reward_course_id,
      last_reward_course_title,
      last_reward_redeemed_at
    `,
      )
      .eq("id", userId)
      .maybeSingle();
  },
  async surveys(userId) {
    return createAdminClient()
      .from("student_surveys")
      .select("id,course_id,submitted_at,detailed_survey_completed")
      .eq("user_id", userId)
      .not("submitted_at", "is", null)
      .eq("detailed_survey_completed", true);
  },
  async projects(userId) {
    return createAdminClient()
      .from("student_projects")
      .select(
        `
      id,
      enrollment_id,
      show_on_home,
      show_on_course
    `,
      )
      .eq("user_id", userId)
      .eq("status", "approved");
  },
  async bonusPoints(userId) {
    return createAdminClient()
      .from("student_bonus_points")
      .select("id,points,reason,point_type,created_at")
      .eq("user_id", userId)
      .order("created_at", { ascending: false });
  },
  async registryIdForUser(userId) {
    return createAdminClient().from("student_registry").select("id").eq("user_id", userId).maybeSingle();
  },
  async completedDraws() {
    return createAdminClient()
      .from("monthly_draws")
      .select("winner_user_id,winner_registry_id,reward_enrollment_id")
      .eq("status", "completed");
  },
};

/* ---------------- المصدر المجمّع (كل الطلاب مرة واحدة) ---------------- */

const PAGE = 1000;

/** يجيب كل الصفوف على صفحات (حد Supabase 1000 صف للطلب). */
async function fetchAll(
  build: (from: number, to: number) => PromiseLike<{ data: Row[] | null; error: DbError }>,
): Promise<{ rows: Row[]; error: DbError }> {
  const rows: Row[] = [];
  for (let from = 0; from < 200_000; from += PAGE) {
    const { data, error } = await build(from, from + PAGE - 1);
    if (error) return { rows, error };
    const batch = data ?? [];
    rows.push(...batch);
    if (batch.length < PAGE) break;
  }
  return { rows, error: null };
}

function groupBy(rows: Row[], key: string) {
  const map = new Map<string, Row[]>();
  for (const row of rows) {
    const k = String(row[key] ?? "");
    const list = map.get(k);
    if (list) list.push(row);
    else map.set(k, [row]);
  }
  return map;
}

/** نسخة من الصف من غير عمود التجميع (نفس شكل الاستعلام الأصلي). */
function omit(row: Row, key: string) {
  const copy = { ...row };
  delete copy[key];
  return copy;
}

export async function createBulkPassportSource(): Promise<PassportSource> {
  const admin = createAdminClient();

  const [
    enrollmentsRes,
    stationsRes,
    courseProgressRes,
    lessonsRes,
    lessonProgressRes,
    profilesRes,
    surveysRes,
    projectsRes,
    bonusRes,
    registryRes,
    drawsRes,
  ] = await Promise.all([
    fetchAll((a, b) =>
      admin.from("enrollments").select(`user_id,${PASSPORT_ENROLLMENT_SELECT}`).order("id").range(a, b),
    ),
    fetchAll((a, b) => admin.from("course_stations").select("id,icon_url").order("id").range(a, b)),
    fetchAll((a, b) =>
      admin.from("student_course_progress").select("user_id,course_id,progress_percent").order("user_id").order("course_id").range(a, b),
    ),
    fetchAll((a, b) =>
      admin.from("lessons").select("id,course_id,course_part").eq("status", "published").order("id").range(a, b),
    ),
    fetchAll((a, b) =>
      admin.from("lesson_progress").select("user_id,lesson_id,completed,progress_percent").order("id").range(a, b),
    ),
    fetchAll((a, b) =>
      admin
        .from("profiles")
        .select("id,redeemed_rewards,last_reward_course_id,last_reward_course_title,last_reward_redeemed_at")
        .order("id")
        .range(a, b),
    ),
    fetchAll((a, b) =>
      admin
        .from("student_surveys")
        .select("user_id,id,course_id,submitted_at,detailed_survey_completed")
        .not("submitted_at", "is", null)
        .eq("detailed_survey_completed", true)
        .order("id")
        .range(a, b),
    ),
    fetchAll((a, b) =>
      admin
        .from("student_projects")
        .select("user_id,id,enrollment_id,show_on_home,show_on_course")
        .eq("status", "approved")
        .order("id")
        .range(a, b),
    ),
    fetchAll((a, b) =>
      admin
        .from("student_bonus_points")
        .select("user_id,id,points,reason,point_type,created_at")
        .order("created_at", { ascending: false })
        .order("id")
        .range(a, b),
    ),
    fetchAll((a, b) =>
      admin.from("student_registry").select("id,user_id").not("user_id", "is", null).order("id").range(a, b),
    ),
    admin
      .from("monthly_draws")
      .select("winner_user_id,winner_registry_id,reward_enrollment_id")
      .eq("status", "completed"),
  ]);

  // أي فشل في التحميل المجمّع = نرجع للمصدر الأصلي (أبطأ لكن صحيح).
  const firstError = [
    enrollmentsRes,
    stationsRes,
    courseProgressRes,
    lessonsRes,
    lessonProgressRes,
    profilesRes,
    surveysRes,
    projectsRes,
    bonusRes,
    registryRes,
  ].find((r) => r.error)?.error ?? drawsRes.error;
  if (firstError) {
    console.error("BULK PASSPORT SOURCE ERROR, falling back to live:", firstError.message);
    return liveSource;
  }

  const enrollmentsByUser = groupBy(enrollmentsRes.rows, "user_id");
  const stationById = new Map(stationsRes.rows.map((s) => [String(s.id), s as { id: string; icon_url: string | null }]));
  const courseProgressByUser = groupBy(courseProgressRes.rows, "user_id");
  const lessons = lessonsRes.rows as Array<{ id: string; course_id: string; course_part: string | null }>;
  const lessonProgressByUser = groupBy(lessonProgressRes.rows, "user_id");
  const profileById = new Map(profilesRes.rows.map((p) => [String(p.id), p]));
  const surveysByUser = groupBy(surveysRes.rows, "user_id");
  const projectsByUser = groupBy(projectsRes.rows, "user_id");
  const bonusByUser = groupBy(bonusRes.rows, "user_id");
  const registryByUser = groupBy(registryRes.rows, "user_id");
  const draws = (drawsRes.data ?? []) as Row[];

  const ok = <T,>(data: T): { data: T; error: null } => ({ data, error: null });

  return {
    async enrollments(userId) {
      return ok((enrollmentsByUser.get(userId) ?? []).map((r) => omit(r, "user_id")));
    },
    async stations(stationIds) {
      return ok(stationIds.map((id) => stationById.get(id)).filter((s): s is { id: string; icon_url: string | null } => Boolean(s)));
    },
    async courseProgress(userId, courseIds) {
      const ids = new Set(courseIds);
      return ok(
        (courseProgressByUser.get(userId) ?? [])
          .filter((r) => ids.has(String(r.course_id)))
          .map((r) => omit(r, "user_id")),
      );
    },
    async publishedLessons(courseIds) {
      const ids = new Set(courseIds);
      return ok(lessons.filter((l) => ids.has(String(l.course_id))));
    },
    async lessonProgress(userId, lessonIds) {
      const ids = new Set(lessonIds);
      return ok(
        (lessonProgressByUser.get(userId) ?? [])
          .filter((r) => ids.has(String(r.lesson_id)))
          .map((r) => omit(r, "user_id") as LessonProgressRow),
      );
    },
    async rewardProfile(userId) {
      const p = profileById.get(userId);
      return ok(p ? omit(p, "id") : null);
    },
    async surveys(userId) {
      return ok((surveysByUser.get(userId) ?? []).map((r) => omit(r, "user_id")));
    },
    async projects(userId) {
      return ok((projectsByUser.get(userId) ?? []).map((r) => omit(r, "user_id")));
    },
    async bonusPoints(userId) {
      return ok((bonusByUser.get(userId) ?? []).map((r) => omit(r, "user_id")));
    },
    async registryIdForUser(userId) {
      const rows = registryByUser.get(userId) ?? [];
      // نفس سلوك maybeSingle: أكتر من صف = خطأ.
      if (rows.length > 1) return { data: null, error: { message: "multiple student_registry rows" } };
      return ok(rows[0] ? { id: String(rows[0].id) } : null);
    },
    async completedDraws() {
      return ok(draws);
    },
  };
}
