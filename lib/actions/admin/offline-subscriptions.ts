"use server";

import { revalidatePath } from "next/cache";

import { requireAdmin } from "@/lib/auth/require-admin";
import { DEFAULT_RATES, normalizeCurrency, toEgp, type FinanceRates } from "@/lib/finance/shared";
import { sendOfflineActivationMessage } from "@/lib/offline/messages";
import { createAdminClient } from "@/lib/supabase/server";

/*
 * اشتراكات المشاهدة دون اتصال — لوحة التحكم (منى 31/12/2026).
 * صف واحد لكل طالب عنده اشتراك مفعّل في كورسات مدفوعة:
 * نوع التفعيل (كورس كامل = مستوى واحد / 10 محاضرات من كورسات متنوعة)، الجهاز (موبايل / كمبيوتر)،
 * قيمة الدفع وتاريخه، وتفعيل / تجديد (30 يوم) / إيقاف. كل تفعيل أو تجديد بيتسجل «دخل منفصل» في المالية.
 */
const PAID_JOURNEYS = new Set(["fundamental", "advanced", "integrated", "professional", "career_path"]);
const PART_LABEL: Record<string, string> = { fundamentals: "الأساسيات", advanced: "المتقدم" };
const DAY = 24 * 60 * 60 * 1000;
const OFFLINE_INCOME_LABEL = "اشتراك المشاهدة دون اتصال";

export type OfflineCourseOption = { value: string; label: string; courseId: string; part: string };
export type OfflineLessonOption = { id: string; courseKey: string; label: string };
export type OfflineAdminRow = {
  userId: string;
  name: string;
  email: string;
  options: OfflineCourseOption[];
  lessons: OfflineLessonOption[];
  subscription: {
    mode: "course" | "lectures" | null;
    courseKey: string | null;
    lessonIds: string[];
    deviceKind: "mobile" | "desktop" | null;
    status: "inactive" | "active" | "stopped" | "expired";
    expiresAt: string | null;
    amount: number | null;
    currency: string | null;
    paidOn: string | null;
  } | null;
  device: { label: string | null; kind: string | null } | null;
  /** طلب تفعيل من الطالب لسه ما اتفعلش ولا اتجاهل. */
  request: { at: string } | null;
  isTeam: boolean;
};

function pendingRequest(sub: Record<string, unknown> | undefined, status: string): { at: string } | null {
  if (!sub?.requested_at || status === "active") return null;
  const at = String(sub.requested_at);
  const dismissed = sub.request_dismissed_at ? String(sub.request_dismissed_at) : null;
  if (dismissed && new Date(dismissed).getTime() >= new Date(at).getTime()) return null;
  return { at };
}

type Result<T = undefined> = { success: true; data?: T } | { success: false; message: string };

function fail(error: unknown): { success: false; message: string } {
  const message = error instanceof Error ? error.message : "حدث خطأ";
  return { success: false, message };
}

export async function getOfflineAdminRows(): Promise<OfflineAdminRow[]> {
  await requireAdmin();
  const admin = createAdminClient();

  const { data: enrollments } = await admin
    .from("enrollments")
    .select("user_id,course_id,journey_type,status")
    .eq("status", "active");
  const paid = ((enrollments ?? []) as Array<{ user_id: string; course_id: string; journey_type: string | null }>).filter(
    (e) => e.user_id && e.course_id && PAID_JOURNEYS.has(String(e.journey_type ?? "").toLowerCase()),
  );
  // كل الحسابات اللي ليها اشتراك مدفوع، + حسابات الأدمن والفريق و MM Team (منى 1/1/2027)،
  // + أي حد ضغط «طلب تفعيل المحاضرات أوفلاين».
  const [{ data: teamRows }, { data: subRows }] = await Promise.all([
    admin.from("profiles").select("id").or("is_internal.eq.true,is_mm_team.eq.true,role.in.(admin,super_admin)"),
    admin.from("offline_subscriptions").select("user_id"),
  ]);
  const teamIds = new Set(((teamRows ?? []) as Array<{ id: string }>).map((row) => row.id));
  const userIds = [
    ...new Set([
      ...paid.map((e) => e.user_id),
      ...teamIds,
      ...((subRows ?? []) as Array<{ user_id: string }>).map((row) => row.user_id),
    ]),
  ];
  if (userIds.length === 0) return [];

  // حسابات الفريق من غير اشتراكات: كل الكورسات متاحة لهم.
  const { data: allCourses } = await admin.from("courses").select("id,title");
  const allCourseIds = ((allCourses ?? []) as Array<{ id: string }>).map((c) => c.id);

  const [{ data: profiles }, { data: courses }, { data: lessons }, { data: subs }, { data: devices }] = await Promise.all([
    admin.from("profiles").select("id,full_name,email,role,is_internal,is_mm_team").in("id", userIds),
    Promise.resolve({ data: allCourses }),
    admin
      .from("lessons")
      .select("id,title,title_ar,course_id,course_part,sort_order")
      .in("course_id", allCourseIds)
      .eq("status", "published")
      .order("sort_order", { ascending: true }),
    admin.from("offline_subscriptions").select("*").in("user_id", userIds),
    admin.from("offline_devices").select("user_id,device_label,device_kind").in("user_id", userIds),
  ]);

  const courseTitle = new Map(((courses ?? []) as Array<{ id: string; title: string }>).map((c) => [c.id, c.title]));
  type LessonRow = { id: string; title: string | null; title_ar: string | null; course_id: string; course_part: string | null };
  const lessonsByCourse = new Map<string, LessonRow[]>();
  for (const lesson of (lessons ?? []) as LessonRow[]) {
    const list = lessonsByCourse.get(lesson.course_id) ?? [];
    list.push(lesson);
    lessonsByCourse.set(lesson.course_id, list);
  }
  const subByUser = new Map(((subs ?? []) as Array<Record<string, unknown>>).map((s) => [String(s.user_id), s]));
  const deviceByUser = new Map(((devices ?? []) as Array<Record<string, unknown>>).map((d) => [String(d.user_id), d]));

  const rows: OfflineAdminRow[] = [];
  for (const profile of (profiles ?? []) as Array<{ id: string; full_name: string | null; email: string | null; role: string | null; is_internal: boolean | null; is_mm_team: boolean | null }>) {
    const isTeam = teamIds.has(profile.id);

    // الكورسات المتاحة: كل مستوى الطالب مشترك فيه = اختيار.
    const options: OfflineCourseOption[] = [];
    const lessonOptions: OfflineLessonOption[] = [];
    const ownEnrollments = paid.filter((e) => e.user_id === profile.id);
    // حسابات الفريق من غير اشتراكات: كل الكورسات كأنها «متكاملة».
    const enrollmentsForOptions =
      ownEnrollments.length || !isTeam ? ownEnrollments : allCourseIds.map((courseId) => ({ user_id: profile.id, course_id: courseId, journey_type: "integrated" }));
    for (const enrollment of enrollmentsForOptions) {
      const title = courseTitle.get(enrollment.course_id) ?? "كورس";
      const courseLessons = lessonsByCourse.get(enrollment.course_id) ?? [];
      const hasParts = courseLessons.some((l) => l.course_part === "fundamentals" || l.course_part === "advanced");
      const journey = String(enrollment.journey_type ?? "").toLowerCase();
      const parts = !hasParts
        ? ["all"]
        : journey === "fundamental"
          ? ["fundamentals"]
          : journey === "advanced"
            ? ["advanced"]
            : ["fundamentals", "advanced"];
      for (const part of parts) {
        const value = `${enrollment.course_id}:${part}`;
        if (options.some((o) => o.value === value)) continue;
        options.push({ value, label: part === "all" ? title : `${title} — ${PART_LABEL[part]}`, courseId: enrollment.course_id, part });
        const partLessons = courseLessons.filter((l) => part === "all" || l.course_part === part);
        partLessons.forEach((lesson, index) => {
          lessonOptions.push({ id: lesson.id, courseKey: value, label: `${index + 1}. ${String(lesson.title_ar || lesson.title || "محاضرة")}` });
        });
      }
    }
    const sub = subByUser.get(profile.id);
    if (options.length === 0 && !sub) continue;
    const device = deviceByUser.get(profile.id);
    const expiresAt = sub?.expires_at ? String(sub.expires_at) : null;
    type Status = NonNullable<OfflineAdminRow["subscription"]>["status"];
    let status: Status = (sub?.status as Status | undefined) ?? "inactive";
    if (status === "active" && expiresAt && new Date(expiresAt).getTime() <= Date.now()) status = "expired";

    rows.push({
      userId: profile.id,
      name: String(profile.full_name ?? "").trim() || String(profile.email ?? ""),
      email: String(profile.email ?? ""),
      options,
      lessons: lessonOptions,
      subscription: sub
        ? {
            mode: (sub.mode as "course" | "lectures" | null) ?? null,
            courseKey: sub.course_id ? `${sub.course_id}:${sub.course_part ?? "all"}` : null,
            lessonIds: ((sub.lesson_ids as string[] | null) ?? []).map(String),
            deviceKind: (sub.device_kind as "mobile" | "desktop" | null) ?? null,
            status,
            expiresAt,
            amount: sub.amount == null ? null : Number(sub.amount),
            currency: sub.currency ? String(sub.currency) : null,
            paidOn: sub.paid_on ? String(sub.paid_on).slice(0, 10) : null,
          }
        : null,
      device: device ? { label: device.device_label ? String(device.device_label) : null, kind: device.device_kind ? String(device.device_kind) : null } : null,
      request: pendingRequest(sub, status),
      isTeam,
    });
  }
  // الطلبات الجديدة الأول (الأحدث فوق)، وبعدها المفعّل، وبعدها الباقي بالاسم.
  const rank = (row: OfflineAdminRow) => (row.request ? 0 : row.subscription?.status === "active" ? 1 : 2);
  return rows.sort(
    (a, b) =>
      rank(a) - rank(b) ||
      (a.request && b.request ? b.request.at.localeCompare(a.request.at) : 0) ||
      a.name.localeCompare(b.name, "ar"),
  );
}

export type OfflineSubscriptionInput = {
  mode: "course" | "lectures";
  courseKey: string | null;
  lessonIds: string[];
  deviceKind: "mobile" | "desktop";
  amount: number | null;
  currency: string;
  paidOn: string | null;
};

function cleanInput(input: OfflineSubscriptionInput) {
  const mode = input.mode === "lectures" ? "lectures" : "course";
  const [courseId, part] = String(input.courseKey ?? "").split(":");
  const lessonIds = [...new Set((input.lessonIds ?? []).filter((id) => /^[0-9a-f-]{36}$/i.test(id)))];
  if (mode === "course" && !/^[0-9a-f-]{36}$/i.test(courseId ?? "")) throw new Error("اختر الكورس.");
  if (mode === "lectures" && lessonIds.length === 0) throw new Error("اختر المحاضرات.");
  if (lessonIds.length > 10) throw new Error("الحد الأقصى 10 محاضرات.");
  const paidOn = /^\d{4}-\d{2}-\d{2}$/.test(String(input.paidOn ?? "")) ? String(input.paidOn) : null;
  return {
    mode,
    course_id: mode === "course" ? courseId : courseId && /^[0-9a-f-]{36}$/i.test(courseId) ? courseId : null,
    course_part: mode === "course" ? (["fundamentals", "advanced", "single", "all"].includes(part ?? "") ? part : "all") : null,
    lesson_ids: mode === "lectures" ? lessonIds : [],
    device_kind: input.deviceKind === "mobile" ? "mobile" : "desktop",
    amount: input.amount == null || Number.isNaN(Number(input.amount)) ? null : Number(input.amount),
    currency: normalizeCurrency(input.currency || "SAR"),
    paid_on: paidOn,
  };
}

/** حفظ الاختيارات من غير تغيير تواريخ الاشتراك (تعديل الكورس أو المحاضرات أو الجهاز). */
export async function saveOfflineSubscription(userId: string, input: OfflineSubscriptionInput): Promise<Result> {
  try {
    await requireAdmin();
    const patch = cleanInput(input);
    const { error } = await createAdminClient()
      .from("offline_subscriptions")
      .upsert({ user_id: userId, ...patch, updated_at: new Date().toISOString() });
    if (error) throw new Error(error.message);
    revalidatePath("/admin/students/enrollment-requests/offline");
    return { success: true };
  } catch (error) {
    return fail(error);
  }
}

async function loadRates(admin: ReturnType<typeof createAdminClient>): Promise<FinanceRates> {
  const rates: FinanceRates = { ...DEFAULT_RATES };
  const { data } = await admin.from("finance_exchange_rates").select("*");
  for (const row of data ?? []) {
    const rate = Number(row.rate_to_egp);
    if (rate > 0) rates[String(row.currency)] = rate;
  }
  return rates;
}

/**
 * تفعيل أو تجديد: 30 يوم من يوم التفعيل (التجديد قبل الانتهاء بيكمّل من تاريخ الانتهاء).
 * بيسجّل الدفعة كـ «دخل منفصل» في المالية، ويبعت للطالب إشعار وإيميل التفعيل.
 */
export async function activateOfflineSubscription(userId: string, input: OfflineSubscriptionInput, kind: "activate" | "renew"): Promise<Result> {
  try {
    const { user } = await requireAdmin();
    const admin = createAdminClient();
    const patch = cleanInput(input);
    if (patch.amount == null || patch.amount < 0) throw new Error("اكتب قيمة الدفع.");
    if (!patch.paid_on) throw new Error("اختر تاريخ الدفع.");

    const { data: current } = await admin.from("offline_subscriptions").select("status,expires_at").eq("user_id", userId).maybeSingle();
    const now = Date.now();
    const currentEnd = current?.status === "active" && current.expires_at ? new Date(String(current.expires_at)).getTime() : 0;
    const startsAt = kind === "renew" && currentEnd > now ? new Date(currentEnd) : new Date(now);
    const expiresAt = new Date(startsAt.getTime() + 30 * DAY);

    const { data: profile } = await admin.from("profiles").select("full_name,email").eq("id", userId).maybeSingle();
    const rates = await loadRates(admin);
    const { data: income } = await admin
      .from("finance_other_income")
      .insert({
        received_from: String(profile?.full_name ?? profile?.email ?? "طالب"),
        for_what: OFFLINE_INCOME_LABEL,
        month: patch.paid_on,
        currency: patch.currency,
        amount: patch.amount,
        my_percent: patch.amount,
        extra_profit: 0,
        total_egp: Math.round(toEgp(patch.amount, patch.currency, rates) * 100) / 100,
        notes: kind === "renew" ? "تجديد" : "تفعيل",
      })
      .select("id")
      .single();

    const { error } = await admin.from("offline_subscriptions").upsert({
      user_id: userId,
      ...patch,
      status: "active",
      starts_at: startsAt.toISOString(),
      expires_at: expiresAt.toISOString(),
      renewal_reminded_at: null,
      request_dismissed_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });
    if (error) throw new Error(error.message);

    await admin.from("offline_subscription_payments").insert({
      user_id: userId,
      kind,
      amount: patch.amount,
      currency: patch.currency,
      paid_on: patch.paid_on,
      starts_at: startsAt.toISOString(),
      expires_at: expiresAt.toISOString(),
      mode: patch.mode,
      course_id: patch.course_id,
      course_part: patch.course_part,
      lesson_ids: patch.lesson_ids,
      device_kind: patch.device_kind,
      other_income_id: income?.id ?? null,
      created_by: user.id,
    });

    await sendOfflineActivationMessage(admin, {
      userId,
      fullName: profile?.full_name ?? null,
      email: profile?.email ?? null,
    });

    revalidatePath("/admin/students/enrollment-requests/offline");
    revalidatePath("/admin/finance/payments");
    return { success: true };
  } catch (error) {
    return fail(error);
  }
}

/** إيقاف الاشتراك: التنزيلات بتتقفل عند الطالب في أول تحقق (وبتفضل على جهازه). */
export async function stopOfflineSubscription(userId: string): Promise<Result> {
  try {
    await requireAdmin();
    const { error } = await createAdminClient()
      .from("offline_subscriptions")
      .update({ status: "stopped", updated_at: new Date().toISOString() })
      .eq("user_id", userId);
    if (error) throw new Error(error.message);
    revalidatePath("/admin/students/enrollment-requests/offline");
    return { success: true };
  } catch (error) {
    return fail(error);
  }
}

/** إلغاء ربط جهاز التنزيل (لو الطالب غيّر جهازه): أول جهاز ينزّل بعد كده بيتربط. */
export async function unbindOfflineDevice(userId: string): Promise<Result> {
  try {
    await requireAdmin();
    const { error } = await createAdminClient().from("offline_devices").delete().eq("user_id", userId);
    if (error) throw new Error(error.message);
    revalidatePath("/admin/students/enrollment-requests/offline");
    return { success: true };
  } catch (error) {
    return fail(error);
  }
}

/** تجاهل طلب التفعيل (الطالب ما اتفقش على الاشتراك): الطلب بيختفي من أول القائمة. */
export async function dismissOfflineRequest(userId: string): Promise<Result> {
  try {
    await requireAdmin();
    const { error } = await createAdminClient()
      .from("offline_subscriptions")
      .update({ request_dismissed_at: new Date().toISOString(), updated_at: new Date().toISOString() })
      .eq("user_id", userId);
    if (error) throw new Error(error.message);
    revalidatePath("/admin/students/enrollment-requests/offline");
    return { success: true };
  } catch (error) {
    return fail(error);
  }
}
