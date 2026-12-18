"use server";

import { revalidatePath } from "next/cache";

import { requireAdmin } from "@/lib/auth/require-admin";
import { TEMPLATE_BUCKET, type CourseCertificateKind } from "@/lib/certificates/template-images";
import { sendCertificateEmail } from "@/lib/email/send-certificate-email";
import { createAdminClient } from "@/lib/supabase/server";

/*
 * تبويبات «صور الشهادات» و«شهادات الامتنان» في صفحة الشهادات.
 * الصور بتوصل WebP جاهزة من المتصفح (بيحوّلها قبل الرفع)، والسيرفر بيرفض أي حاجة مش صورة.
 */

type Result = { success: boolean; message?: string };

const MISSING = "شغّلي ملف 20261213_certificate_images.sql في Supabase أولًا.";
const MAX_BYTES = 15 * 1024 * 1024;
const IMAGE_TYPES: Record<string, string> = { "image/webp": "webp", "image/png": "png", "image/jpeg": "jpg" };

function fail(error: unknown): Result {
  const message = error instanceof Error ? error.message : "حدث خطأ غير متوقع";
  return {
    success: false,
    message: /course_certificate_images|gratitude_certificate_templates|template_id|reason/.test(message) ? MISSING : message,
  };
}

function refresh() {
  revalidatePath("/admin/students/certificates");
}

function readImage(formData: FormData) {
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) throw new Error("اختاري صورة الشهادة.");
  const ext = IMAGE_TYPES[file.type];
  if (!ext) throw new Error("الصورة لازم تكون WebP أو PNG أو JPG.");
  if (file.size > MAX_BYTES) throw new Error("الصورة أكبر من 15 ميجا.");
  return { file, ext };
}

/* ======================= صور شهادات الكورسات ======================= */

export type CourseImageRow = {
  id: string;
  title: string;
  courseCode: string;
  split: boolean;
  uploaded: Partial<Record<CourseCertificateKind, string>>;
};

/** قائمة الكورسات ومين له صورة مرفوعة (من غير تحميل أي صورة). */
export async function getCourseCertificateImages(): Promise<{ courses: CourseImageRow[]; missing: boolean }> {
  await requireAdmin();
  const db = createAdminClient();
  const [{ data: courses }, overrides] = await Promise.all([
    db.from("courses").select("id,title,course_code,slug,level").order("title"),
    db.from("course_certificate_images").select("course_id,kind,updated_at"),
  ]);

  const map = new Map<string, Partial<Record<CourseCertificateKind, string>>>();
  for (const row of (overrides.data ?? []) as Array<{ course_id: string; kind: CourseCertificateKind; updated_at: string }>) {
    map.set(row.course_id, { ...(map.get(row.course_id) ?? {}), [row.kind]: row.updated_at });
  }

  return {
    missing: !!overrides.error,
    courses: ((courses ?? []) as Array<Record<string, unknown>>).map((c) => ({
      id: String(c.id),
      title: String(c.title ?? ""),
      courseCode: String(c.course_code ?? c.slug ?? "").trim().toLowerCase(),
      split: c.level === "split",
      uploaded: map.get(String(c.id)) ?? {},
    })),
  };
}

export async function uploadCourseCertificateImage(formData: FormData): Promise<Result> {
  try {
    const { user } = await requireAdmin();
    const courseId = String(formData.get("courseId") ?? "");
    const kind = String(formData.get("kind") ?? "") as CourseCertificateKind;
    if (!/^[0-9a-f-]{36}$/i.test(courseId) || !["F", "A"].includes(kind)) throw new Error("بيانات غير صحيحة.");
    const { file, ext } = readImage(formData);

    const db = createAdminClient();
    const path = `course/${courseId}/${kind}-${Date.now()}.${ext}`;
    const { error: upErr } = await db.storage
      .from(TEMPLATE_BUCKET)
      .upload(path, file, { contentType: file.type, upsert: false });
    if (upErr) throw new Error(upErr.message);

    const { error } = await db.from("course_certificate_images").upsert({
      course_id: courseId,
      kind,
      storage_path: path,
      mime_type: file.type,
      updated_by: user.id,
      updated_at: new Date().toISOString(),
    });
    if (error) throw new Error(error.message);
    refresh();
    return { success: true };
  } catch (error) {
    return fail(error);
  }
}

/* ======================= شهادات الامتنان ======================= */

export type GratitudeIssuedRow = {
  id: string;
  name: string;
  email: string;
  tier: "gold" | "bronze";
  certificateNumber: string | null;
  status: "issued" | "scheduled" | "held";
  date: string | null;
  reason: string | null;
  templateName: string | null;
};

export type GratitudeTemplateRow = { id: string; name: string; isActive: boolean; createdAt: string; previewUrl: string };

export async function getGratitudeAdminData(): Promise<{
  rows: GratitudeIssuedRow[];
  templates: GratitudeTemplateRow[];
  missing: boolean;
}> {
  await requireAdmin();
  const db = createAdminClient();
  const [honors, templates] = await Promise.all([
    db
      .from("student_honors")
      .select("id,user_id,tier,certificate_number,publish_at,issued_at,reason,template_id")
      .eq("has_certificate", true)
      .order("certificate_number"),
    db.from("gratitude_certificate_templates").select("id,name,image_path,is_active,created_at").order("created_at", { ascending: false }),
  ]);
  if (honors.error || templates.error) return { rows: [], templates: [], missing: true };

  const list = (honors.data ?? []) as Array<Record<string, unknown>>;
  const ids = [...new Set(list.map((h) => String(h.user_id)))];
  const { data: profiles } = ids.length
    ? await db.from("profiles").select("id,full_name,email").in("id", ids)
    : { data: [] };
  const people = new Map(((profiles ?? []) as Array<Record<string, unknown>>).map((p) => [String(p.id), p]));
  const tpl = new Map(((templates.data ?? []) as Array<Record<string, unknown>>).map((t) => [String(t.id), String(t.name)]));
  const now = Date.now();

  return {
    missing: false,
    rows: list.map((h) => {
      const p = people.get(String(h.user_id));
      const publishAt = new Date(String(h.publish_at)).getTime();
      const status: GratitudeIssuedRow["status"] = h.issued_at
        ? "issued"
        : new Date(String(h.publish_at)).getUTCFullYear() >= 2090
          ? "held"
          : publishAt > now
            ? "scheduled"
            : "issued";
      return {
        id: String(h.id),
        name: String(p?.full_name ?? "—"),
        email: String(p?.email ?? ""),
        tier: h.tier === "bronze" ? "bronze" : "gold",
        certificateNumber: (h.certificate_number as string | null) ?? null,
        status,
        date: (h.issued_at as string | null) ?? (status === "held" ? null : String(h.publish_at)),
        reason: (h.reason as string | null) ?? null,
        templateName: h.template_id ? tpl.get(String(h.template_id)) ?? null : null,
      };
    }),
    templates: ((templates.data ?? []) as Array<Record<string, unknown>>).map((t) => {
      const path = String(t.image_path ?? "");
      return {
        id: String(t.id),
        name: String(t.name),
        isActive: t.is_active === true,
        createdAt: String(t.created_at),
        previewUrl: path.startsWith("/") ? path : `/api/certificates/gratitude-template/${t.id}`,
      };
    }),
  };
}

/** رفع صورة شهادة امتنان جديدة (فاضية من الاسم والتاريخ) وتبقى هي المستخدمة في الإصدارات الجديدة. */
export async function uploadGratitudeTemplate(formData: FormData): Promise<Result> {
  try {
    const { user } = await requireAdmin();
    const name = String(formData.get("name") ?? "").trim().slice(0, 80) || "قالب شهادة الامتنان";
    const { file, ext } = readImage(formData);

    const db = createAdminClient();
    const path = `gratitude/${crypto.randomUUID()}.${ext}`;
    const { error: upErr } = await db.storage
      .from(TEMPLATE_BUCKET)
      .upload(path, file, { contentType: file.type, upsert: false });
    if (upErr) throw new Error(upErr.message);

    const { error: offErr } = await db.from("gratitude_certificate_templates").update({ is_active: false }).eq("is_active", true);
    if (offErr) throw new Error(offErr.message);
    const { error } = await db.from("gratitude_certificate_templates").insert({
      name,
      image_path: path,
      mime_type: file.type,
      is_active: true,
      created_by: user.id,
    });
    if (error) throw new Error(error.message);
    refresh();
    return { success: true };
  } catch (error) {
    return fail(error);
  }
}

export async function setActiveGratitudeTemplate(id: string): Promise<Result> {
  try {
    await requireAdmin();
    const db = createAdminClient();
    const { error: offErr } = await db.from("gratitude_certificate_templates").update({ is_active: false }).eq("is_active", true);
    if (offErr) throw new Error(offErr.message);
    const { error } = await db.from("gratitude_certificate_templates").update({ is_active: true }).eq("id", id);
    if (error) throw new Error(error.message);
    refresh();
    return { success: true };
  } catch (error) {
    return fail(error);
  }
}

export async function updateGratitudeReason(id: string, reason: string): Promise<Result> {
  try {
    await requireAdmin();
    const { error } = await createAdminClient()
      .from("student_honors")
      .update({ reason: reason.trim().slice(0, 300) || null })
      .eq("id", id);
    if (error) throw new Error(error.message);
    refresh();
    return { success: true };
  } catch (error) {
    return fail(error);
  }
}

/**
 * إصدار شهادات امتنان جديدة الآن: الشهادة (بالقالب الحالي) + البادج الذهبي + إشعار + إيميل.
 * emails: إيميل في كل سطر.
 */
export async function issueGratitudeCertificates(input: {
  emails: string;
  reason: string;
}): Promise<Result & { issued?: string[]; skipped?: string[] }> {
  try {
    await requireAdmin();
    const reason = input.reason.trim().slice(0, 300);
    if (!reason) throw new Error("اكتبي سبب الإصدار.");
    const emails = [...new Set(input.emails.split(/[\s,;]+/).map((e) => e.trim().toLowerCase()).filter(Boolean))];
    if (!emails.length) throw new Error("اكتبي إيميل طالب واحد على الأقل.");

    const db = createAdminClient();
    const { data: template } = await db.from("gratitude_certificate_templates").select("id").eq("is_active", true).maybeSingle();
    if (!template) throw new Error("ارفعي صورة الشهادة الأول.");

    const year = new Intl.DateTimeFormat("en", { year: "numeric", timeZone: "Asia/Riyadh" }).format(new Date());
    const prefix = `MM-GRT-${year}-`;
    const { data: last } = await db
      .from("student_honors")
      .select("certificate_number")
      .like("certificate_number", `${prefix}%`)
      .order("certificate_number", { ascending: false })
      .limit(1)
      .maybeSingle();
    let seq = Number(String(last?.certificate_number ?? "").slice(prefix.length)) || 0;

    const issued: string[] = [];
    const skipped: string[] = [];
    const now = new Date().toISOString();

    for (const email of emails) {
      const { data: profile } = await db.from("profiles").select("id,full_name,email").ilike("email", email).maybeSingle();
      if (!profile) {
        skipped.push(`${email} (مفيش حساب)`);
        continue;
      }
      seq += 1;
      const number = `${prefix}${String(seq).padStart(5, "0")}`;
      const { data: row, error } = await db
        .from("student_honors")
        .insert({
          user_id: profile.id,
          season: `${year}-${Date.now()}-${seq}`,
          tier: "gold",
          has_certificate: true,
          certificate_number: number,
          publish_at: now,
          issued_at: now,
          notified_at: now,
          template_id: template.id,
          reason,
        })
        .select("id")
        .single();
      if (error || !row) {
        skipped.push(`${email} (${error?.message ?? "تعذر الإصدار"})`);
        continue;
      }

      const firstName = String(profile.full_name ?? "").replace(/\s+/g, " ").trim().split(" ")[0] || "بطل";
      const { data: note } = await db
        .from("notifications")
        .insert({
          title: "🏅 مبروك! شهادة الامتنان",
          body: `مبروك يا ${firstName}! ${reason}. أصدرنا لك «شهادة الامتنان» وأضفنا «البادج الذهبي» لصفحتك. اضغط لعرض شهادتك وتحميلها.`,
          type: "announcement",
          action_url: "/dashboard?panel=certificates",
        })
        .select("id")
        .single();
      if (note) await db.from("notification_recipients").insert({ notification_id: note.id, user_id: profile.id });

      try {
        await sendCertificateEmail({
          studentName: firstName,
          email: String(profile.email ?? email),
          certificateId: row.id,
          courseTitle: "شهادة الامتنان 🏅",
          subject: "تم إصدار شهادة الامتنان | Masar Makers 🏅",
          intro: `${reason}، وأصدرنا لك`,
          icon: "🏅",
        });
        await db.from("student_honors").update({ emailed_at: new Date().toISOString() }).eq("id", row.id);
      } catch (err) {
        await db
          .from("student_honors")
          .update({ email_error: (err instanceof Error ? err.message : String(err)).slice(0, 300) })
          .eq("id", row.id);
      }
      issued.push(`${profile.full_name ?? email} — ${number}`);
    }

    refresh();
    return { success: true, issued, skipped };
  } catch (error) {
    return fail(error);
  }
}
