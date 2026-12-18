import { NextResponse } from "next/server";

import { sendCertificateEmail } from "@/lib/email/send-certificate-email";
import { sendHonorBadgeEmail } from "@/lib/email/send-honor-badge-email";
import { createAdminClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/*
 * إيميلات التكريم يوم النشر. تستدعيه جدولة Supabase (honors_publish_tick) بعد ما تصدر الشهادات وتبعت الإشعارات:
 * - الذهبي: «تم إصدار شهادة الامتنان» (+ البادج الذهبي).
 * - الوفاء: «تم إصدار شهادة الوفاء والامتنان».
 * - البرونزي: إيميل «البادج البرونزي» — حتى لو الطالب لسه ما عملش حساب (بيتبعت على الإيميل المسجل في التكريم).
 *
 * لا يحتاج سرًّا ولا يقبل مدخلات: بيبعت بس للتكريمات المنشورة اللي لسه ما اتبعتلهاش إيميل،
 * وكل صف بيتحجز قبل الإرسال (emailed_at) فمفيش إيميل بيتكرر.
 */
type HonorRow = {
  id: string;
  user_id: string | null;
  email?: string | null;
  tier: string;
  kind?: string | null;
  has_certificate: boolean;
};

async function loadRows(db: ReturnType<typeof createAdminClient>) {
  // في Supabase لازم select تيجي الأول وبعدها الفلاتر.
  const now = new Date().toISOString();
  const full = await db
    .from("student_honors")
    .select("id,user_id,email,tier,kind,has_certificate")
    .is("emailed_at", null)
    .lte("publish_at", now)
    .or("issued_at.not.is.null,has_certificate.eq.false")
    .order("publish_at")
    .limit(50);
  if (!full.error) return { data: (full.data ?? []) as unknown as HonorRow[], error: null };

  // لو أعمدة الوفاء/الإيميل لسه ما اتضافتش.
  const basic = await db
    .from("student_honors")
    .select("id,user_id,tier,has_certificate")
    .is("emailed_at", null)
    .lte("publish_at", now)
    .or("issued_at.not.is.null,has_certificate.eq.false")
    .order("publish_at")
    .limit(50);
  return { data: (basic.data ?? []) as unknown as HonorRow[], error: basic.error };
}

async function firstNameFor(db: ReturnType<typeof createAdminClient>, row: HonorRow) {
  const clean = (v: unknown) => String(v ?? "").replace(/\s+/g, " ").trim();
  if (row.user_id) {
    const { data: profile } = await db.from("profiles").select("full_name,email").eq("id", row.user_id).maybeSingle();
    let email = clean(profile?.email);
    if (!email) {
      const { data: authUser } = await db.auth.admin.getUserById(row.user_id);
      email = clean(authUser?.user?.email);
    }
    return { email, name: clean(profile?.full_name).split(" ")[0] || "" };
  }
  const email = clean(row.email);
  const { data: enrollment } = email
    ? await db.from("enrollments").select("student_name").ilike("student_email", email).limit(1).maybeSingle()
    : { data: null };
  return { email, name: clean(enrollment?.student_name).split(" ")[0] || "" };
}

async function run() {
  const db = createAdminClient();

  const { data, error } = await loadRows(db);
  if (error) {
    console.error("HONORS EMAILS LOAD ERROR:", error.message);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
  const rows = data;

  let sent = 0;
  let failed = 0;

  for (const row of rows) {
    // حجز الصف علشان لو نداءين حصلوا مع بعض ما يتبعتش إيميلين.
    const { data: claimed } = await db
      .from("student_honors")
      .update({ emailed_at: new Date().toISOString(), email_error: null })
      .eq("id", row.id)
      .is("emailed_at", null)
      .select("id")
      .maybeSingle();
    if (!claimed) continue;

    try {
      const { email, name } = await firstNameFor(db, row);
      if (!email) throw new Error("مفيش إيميل للطالب");

      let result: unknown;
      if (row.kind === "loyalty") {
        result = await sendCertificateEmail({
          studentName: name,
          email,
          certificateId: row.id,
          courseTitle: "شهادة الوفاء والامتنان 💛",
          subject: "تم إصدار شهادة الوفاء والامتنان | Masar Makers 💛",
          intro: "شكرًا لك على رحلتك المتميزة مع صناع المسار، ونقدّر التزامك ودعمك المستمر لنجاحنا معًا. أصدرنا لك",
          icon: "💛",
        });
      } else if (row.has_certificate) {
        result = await sendCertificateEmail({
          studentName: name,
          email,
          certificateId: row.id,
          courseTitle: "شهادة الامتنان 🏅",
          subject: "تم إصدار شهادة الامتنان | Masar Makers 🏅",
          intro: "تقديرًا لالتزامك وجهودك المخلصة في رحلتك التعليمية، أضفنا «البادج الذهبي» لصفحتك وأصدرنا لك",
          icon: "🏅",
        });
      } else {
        result = await sendHonorBadgeEmail({ studentName: name, email, hasAccount: Boolean(row.user_id) });
      }

      const sendError = (result as { error?: { message?: string } | null } | null)?.error;
      if (sendError) throw new Error(String(sendError.message ?? sendError));
      sent += 1;
    } catch (err) {
      failed += 1;
      const message = err instanceof Error ? err.message : String(err);
      console.error("HONORS EMAIL ERROR:", row.id, message);
      // نرجّع الصف علشان الجدولة تحاول تاني بعد 10 دقايق.
      await db.from("student_honors").update({ emailed_at: null, email_error: message.slice(0, 300) }).eq("id", row.id);
    }
  }

  return NextResponse.json({ ok: true, sent, failed });
}

export async function POST() {
  return run();
}
