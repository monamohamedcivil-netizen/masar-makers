"use server";

import { revalidatePath } from "next/cache";

import { getInternalAccounts } from "@/lib/admin/internal-accounts";
import { requireAdmin } from "@/lib/auth/require-admin";
import { sendLicenseEmail } from "@/lib/email/send-license-email";
import { EMAIL_PATTERN, firstEmail, formatDay } from "@/lib/email/senders";
import { createAdminClient } from "@/lib/supabase/server";
import {
  LICENSE_DAYS,
  addDays,
  licenseStatus,
  todayRiyadh,
  type LicenseRow,
  type LicenseStatus,
} from "@/lib/admin/emails/license-shared";

/*
 * تاب «رخص CSD» في تبويب الإيميلات.
 * أي طالب مشترك في كورس CSD (أساسيات أو متقدم أو متكامل) بيظهر في الجدول لوحده —
 * من الاشتراكات على المنصة ومن جدول المدفوعات (الطلاب القدام المستوردين من الإكسيل).
 * حسابات الفريق مستبعدة.
 */

const PROGRAM = "CSD";
const KINDS = ["fundamental", "advanced", "integrated"];
const MISSING = "شغّلي ملف 20261221_emails_center.sql في Supabase أولًا.";

type Result = { success: boolean; message: string };

type Student = {
  key: string;
  userId: string | null;
  email: string;
  name: string;
  phone: string;
  country: string;
  kinds: Set<string>;
  /** حالات اشتراكات CSD على المنصة (علشان نعلّم الموقوف). */
  statuses: Set<string>;
  /**
   * تاريخ تفعيل الكورس = يوم قبول الاشتراك على المنصة (إشعار «تم قبول اشتراكك» في محطة CSD).
   * الطلاب القدام المستوردين من الإكسيل مالهمش قبول على المنصة → تاريخهم في الإكسيل.
   */
  enrolledOn: string;
  approvedOn: string;
  paidOn: string;
  activatedOn: string;
};

function kindLabel(kinds: Set<string>) {
  if (kinds.has("integrated")) return "متكامل";
  if (kinds.has("fundamental") && kinds.has("advanced")) return "أساسيات + متقدم";
  if (kinds.has("advanced")) return "متقدم فقط";
  if (kinds.has("fundamental")) return "أساسيات فقط";
  return "—";
}

function fail(error: unknown): Result {
  const message = error instanceof Error ? error.message : "حدث خطأ غير متوقع";
  if (message === "FORBIDDEN" || message === "UNAUTHENTICATED") return { success: false, message: "ليس لديك صلاحية." };
  return { success: false, message: /software_licenses/.test(message) ? MISSING : message };
}

async function loadStudents(db: ReturnType<typeof createAdminClient>) {
  const internal = await getInternalAccounts();
  const internalIds = new Set(internal.ids);
  const internalEmails = new Set(internal.emails.map((e) => e.toLowerCase()));

  const { data: courses } = await db.from("courses").select("id").ilike("course_code", PROGRAM);
  const courseIds = ((courses ?? []) as Array<{ id: string }>).map((c) => c.id);

  const [{ data: enrollments }, { data: payments }] = await Promise.all([
    courseIds.length
      ? db
          .from("enrollments")
          .select("user_id,student_email,student_name,journey_type,status,enrolled_at,created_at")
          .in("course_id", courseIds)
          .in("journey_type", KINDS)
          .in("status", ["active", "suspended", "completed"])
      : Promise.resolve({ data: [] }),
    db
      .from("finance_payments")
      .select("user_id,email,student_name,journey_kind,paid_at,created_at,phone,country")
      .ilike("course_code", PROGRAM),
  ]);

  const enrollmentRows = (enrollments ?? []) as Array<Record<string, unknown>>;
  const paymentRows = (payments ?? []) as Array<Record<string, unknown>>;

  // الأسماء والإيميلات من الحسابات + ربط إيميلات المدفوعات بالحسابات.
  const userIds = new Set<string>();
  const looseEmails = new Set<string>();
  for (const row of [...enrollmentRows, ...paymentRows]) {
    if (row.user_id) userIds.add(String(row.user_id));
    const email = firstEmail(row.student_email ?? row.email);
    if (!row.user_id && email) looseEmails.add(email);
  }

  const profiles = new Map<string, { name: string; email: string; phone: string; country: string }>();
  const text = (v: unknown) => String(v ?? "").replace(/\s+/g, " ").trim();
  const byEmail = new Map<string, string>();
  const ids = [...userIds];
  for (let i = 0; i < ids.length; i += 200) {
    const { data } = await db.from("profiles").select("id,full_name,email,phone,country").in("id", ids.slice(i, i + 200));
    for (const p of (data ?? []) as Array<Record<string, unknown>>) {
      profiles.set(String(p.id), {
        name: text(p.full_name),
        email: firstEmail(p.email),
        phone: text(p.phone),
        country: text(p.country),
      });
    }
  }
  const emails = [...looseEmails];
  for (let i = 0; i < emails.length; i += 100) {
    const { data } = await db.from("profiles").select("id,full_name,email,phone,country").in("email", emails.slice(i, i + 100));
    for (const p of (data ?? []) as Array<Record<string, unknown>>) {
      const email = firstEmail(p.email);
      byEmail.set(email, String(p.id));
      profiles.set(String(p.id), { name: text(p.full_name), email, phone: text(p.phone), country: text(p.country) });
    }
  }

  const students = new Map<string, Student>();
  const add = (
    userIdRaw: unknown,
    emailRaw: unknown,
    nameRaw: unknown,
    kind: unknown,
    date: unknown,
    phoneRaw?: unknown,
    countryRaw?: unknown,
    source: "payment" | "enrollment" = "enrollment",
    status?: unknown,
  ) => {
    const email = firstEmail(emailRaw);
    const userId = userIdRaw ? String(userIdRaw) : email ? byEmail.get(email) ?? null : null;
    const key = userId ?? email;
    if (!key) return;
    if ((userId && internalIds.has(userId)) || (email && internalEmails.has(email))) return;
    const profile = userId ? profiles.get(userId) : undefined;
    const day = formatDay(String(date ?? "")) || "";
    const current = students.get(key) ?? {
      key,
      userId,
      email: profile?.email || email,
      name: profile?.name || String(nameRaw ?? "").trim(),
      phone: profile?.phone || "",
      country: profile?.country || "",
      kinds: new Set<string>(),
      statuses: new Set<string>(),
      enrolledOn: "",
      approvedOn: "",
      paidOn: "",
      activatedOn: "",
    };
    if (kind && KINDS.includes(String(kind))) current.kinds.add(String(kind));
    if (status) current.statuses.add(String(status));
    if (day) {
      if (source === "payment" && (!current.paidOn || day < current.paidOn)) current.paidOn = day;
      if (source === "enrollment" && (!current.activatedOn || day < current.activatedOn)) current.activatedOn = day;
    }

    if (!current.name) current.name = String(nameRaw ?? "").trim();
    if (!current.email) current.email = email;
    // الحساب أولًا، ولو ناقص نكمّل من جدول المدفوعات.
    if (!current.phone) current.phone = text(phoneRaw);
    if (!current.country) current.country = text(countryRaw);
    students.set(key, current);
  };

  for (const row of enrollmentRows) {
    add(
      row.user_id,
      row.student_email,
      row.student_name,
      row.journey_type,
      row.enrolled_at ?? row.created_at,
      undefined,
      undefined,
      "enrollment",
      row.status,
    );
  }
  for (const row of paymentRows) {
    // الدفعات بتاريخ دفع بس (من غير تاريخ تسجيلها) علشان تاريخ التفعيل يبقى يوم الدفع الحقيقي.
    add(row.user_id, row.email, row.student_name, row.journey_kind, row.paid_at, row.phone, row.country, "payment");
  }

  // يوم قبول الاشتراك في CSD على المنصة.
  const { data: approvals } = await db
    .from("notifications")
    .select("id,created_at")
    .eq("title", "تم قبول اشتراكك")
    .ilike("body", "%Civil Site Design%");
  const approvalDay = new Map<string, string>();
  for (const n of (approvals ?? []) as Array<Record<string, unknown>>) {
    approvalDay.set(String(n.id), formatDay(String(n.created_at ?? "")));
  }
  const approvalIds = [...approvalDay.keys()];
  for (let i = 0; i < approvalIds.length; i += 200) {
    const { data } = await db
      .from("notification_recipients")
      .select("notification_id,user_id")
      .in("notification_id", approvalIds.slice(i, i + 200));
    for (const r of (data ?? []) as Array<Record<string, unknown>>) {
      const student = students.get(String(r.user_id));
      const day = approvalDay.get(String(r.notification_id)) ?? "";
      if (student && day && (!student.approvedOn || day < student.approvedOn)) student.approvedOn = day;
    }
  }

  for (const student of students.values()) {
    student.enrolledOn = student.approvedOn || student.paidOn || student.activatedOn;
  }

  return students;
}

export async function getLicenseRows(): Promise<{ rows: LicenseRow[]; missing: boolean }> {
  await requireAdmin();
  const db = createAdminClient();

  const existing = await db.from("software_licenses").select("*").eq("program", PROGRAM);
  if (existing.error) return { rows: [], missing: true };

  const students = await loadStudents(db);
  const licenses = (existing.data ?? []) as Array<Record<string, unknown>>;
  const licenseKey = (l: Record<string, unknown>) => (l.user_id ? String(l.user_id) : firstEmail(l.student_email));
  const known = new Set(licenses.map(licenseKey));

  // أي طالب CSD جديد مالوش صف → نضيفه (من غير رمز).
  const toInsert = [...students.values()]
    .filter((s) => !known.has(s.key))
    .map((s) => ({
      program: PROGRAM,
      user_id: s.userId,
      student_email: s.userId ? null : s.email || null,
      student_name: s.name || null,
      source: "platform",
    }))
    .filter((r) => r.user_id || r.student_email);
  if (toInsert.length) {
    const { data: inserted } = await db.from("software_licenses").insert(toInsert).select("*");
    licenses.push(...((inserted ?? []) as Array<Record<string, unknown>>));
  }

  const today = todayRiyadh();
  const rows: LicenseRow[] = licenses.map((l) => {
    const student = students.get(licenseKey(l));
    const sentDay = formatDay(l.email_sent_at as string | null);
    const startsOn = (l.starts_on as string | null) ?? null;
    const expiresOn = (l.expires_on as string | null) ?? null;
    const effectiveStart = startsOn || sentDay || null;
    const effectiveEnd = expiresOn || (effectiveStart ? addDays(effectiveStart, LICENSE_DAYS) : null);
    const status: LicenseStatus = licenseStatus({
      override: (l.status_override as string | null) ?? null,
      key: (l.activation_key as string | null) ?? null,
      sent: Boolean(l.email_sent_at),
      end: effectiveEnd,
      today,
    });
    return {
      id: String(l.id),
      name: student?.name || String(l.student_name ?? "").trim() || "—",
      email: student?.email || firstEmail(l.student_email),
      hasAccount: Boolean(l.user_id),
      // موقوف: اشتراكه في CSD متوقف ومالوش اشتراك CSD تاني شغال.
      suspended: Boolean(student?.statuses.has("suspended") && !student.statuses.has("active")),
      phone: student?.phone || "",
      country: student?.country || "",
      subscription: student ? kindLabel(student.kinds) : "—",
      enrolledOn: student?.enrolledOn || "",
      activationKey: String(l.activation_key ?? ""),
      startsOn,
      expiresOn,
      effectiveStart,
      effectiveEnd,
      autoEnd: !expiresOn,
      sentAt: sentDay,
      status,
      statusOverride: (l.status_override as string | null) ?? null,
      notes: String(l.notes ?? ""),
    };
  });

  rows.sort((a, b) => (b.enrolledOn || "").localeCompare(a.enrolledOn || "") || a.name.localeCompare(b.name, "ar"));
  return { rows, missing: false };
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export async function updateLicense(
  id: string,
  patch: {
    activationKey?: string;
    startsOn?: string | null;
    expiresOn?: string | null;
    notNeeded?: boolean;
    notes?: string;
  },
): Promise<Result> {
  try {
    await requireAdmin();
    if (!/^[0-9a-f-]{36}$/i.test(id)) throw new Error("بيانات غير صحيحة.");
    const update: Record<string, unknown> = { updated_at: new Date().toISOString() };

    if (patch.activationKey !== undefined) {
      update.activation_key = patch.activationKey.replace(/\u00a0/g, " ").trim().slice(0, 300) || null;
    }
    if (patch.startsOn !== undefined) {
      if (patch.startsOn && !DATE_RE.test(patch.startsOn)) throw new Error("تاريخ البداية غير صحيح.");
      update.starts_on = patch.startsOn || null;
      // تغيير البداية بيرجّع النهاية للحساب التلقائي (بداية + 90 يوم)، إلا لو النهاية اتبعتت مع نفس التعديل.
      if (patch.expiresOn === undefined) update.expires_on = null;
    }
    if (patch.expiresOn !== undefined) {
      if (patch.expiresOn && !DATE_RE.test(patch.expiresOn)) throw new Error("تاريخ الانتهاء غير صحيح.");
      update.expires_on = patch.expiresOn || null;
    }
    if (patch.notNeeded !== undefined) update.status_override = patch.notNeeded ? "not_needed" : null;
    if (patch.notes !== undefined) update.notes = patch.notes.trim().slice(0, 1000) || null;

    const { error } = await createAdminClient().from("software_licenses").update(update).eq("id", id);
    if (error) throw new Error(error.message);
    revalidatePath("/admin/emails");
    return { success: true, message: "اتحفظ." };
  } catch (error) {
    return fail(error);
  }
}

export async function sendLicense(id: string, options: { test?: boolean } = {}): Promise<Result> {
  try {
    const { user } = await requireAdmin();
    if (!/^[0-9a-f-]{36}$/i.test(id)) throw new Error("بيانات غير صحيحة.");
    const db = createAdminClient();

    const { data: license, error } = await db.from("software_licenses").select("*").eq("id", id).maybeSingle();
    if (error) throw new Error(error.message);
    if (!license) throw new Error("الصف مش موجود.");

    const key = String(license.activation_key ?? "").trim();
    if (!key) throw new Error("اكتبي رمز التفعيل الأول.");

    let email = firstEmail(license.student_email);
    let name = String(license.student_name ?? "").trim();
    if (license.user_id) {
      const { data: profile } = await db
        .from("profiles")
        .select("full_name,full_name_en,email")
        .eq("id", license.user_id)
        .maybeSingle();
      email = firstEmail(profile?.email) || email;
      // الإيميل بالإنجليزي: الاسم الإنجليزي أولًا لو موجود.
      name = String(profile?.full_name_en ?? "").replace(/\s+/g, " ").trim() || String(profile?.full_name ?? "").trim() || name;
      if (!email) {
        const { data: authUser } = await db.auth.admin.getUserById(String(license.user_id));
        email = firstEmail(authUser?.user?.email);
      }
    }

    const to = options.test ? firstEmail(user.email) : email;
    if (!EMAIL_PATTERN.test(to)) throw new Error(options.test ? "تعذر معرفة إيميلك." : "مفيش إيميل صالح للطالب.");

    const today = todayRiyadh();
    const startsOn = (license.starts_on as string | null) || today;
    const expiresOn = (license.expires_on as string | null) || addDays(startsOn, LICENSE_DAYS);

    const result = await sendLicenseEmail({
      studentName: name.split(" ")[0] || name,
      email: to,
      activationKey: key,
      startsOn,
      expiresOn,
      test: options.test,
    });
    const sendError = (result as { error?: { message?: string } | null }).error;
    if (sendError) throw new Error(sendError.message || "تعذر إرسال الإيميل.");

    if (options.test) return { success: true, message: `اتبعتت التجربة على ${to}.` };

    await db
      .from("software_licenses")
      .update({
        email_sent_at: new Date().toISOString(),
        starts_on: startsOn,
        updated_at: new Date().toISOString(),
      })
      .eq("id", id);

    if (license.user_id) {
      const { data: notification } = await db
        .from("notifications")
        .insert({
          title: "🔑 رمز تفعيل Civil Site Design وصل",
          body: `بعتنالك رمز تفعيل النسخة التعليمية من برنامج Civil Site Design على إيميلك (${email}). الرخصة صالحة لحد ${expiresOn}.`,
          type: "announcement",
          action_url: null,
        })
        .select("id")
        .single();
      if (notification) {
        await db.from("notification_recipients").insert({ notification_id: notification.id, user_id: license.user_id });
      }
    }

    revalidatePath("/admin/emails");
    return { success: true, message: `اتبعت الإيميل لـ ${email}${license.user_id ? " ومعاه إشعار على المنصة" : ""}.` };
  } catch (error) {
    return fail(error);
  }
}
