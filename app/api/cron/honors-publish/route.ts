import { NextResponse } from "next/server";

import { sendCertificateEmail, type EmailAttachment } from "@/lib/email/send-certificate-email";
import { sendHonorBadgeEmail } from "@/lib/email/send-honor-badge-email";
import { renderGratitudeCertificatePng } from "@/lib/honors/certificate-image";
import { formatGratitudeDate, GRATITUDE_DEFAULT_TEMPLATE } from "@/lib/honors/honors";
import { createAdminClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/*
 * إيميلات التكريم يوم النشر. تستدعيه جدولة Supabase (honors_publish_tick) بعد ما تصدر الشهادات وتبعت الإشعارات:
 * - الذهبي: «تم إصدار شهادة الامتنان» + صورة البادج الذهبي + صورة الشهادة باسم الطالب جوه الإيميل،
 *   والشهادة والبادج مرفقين يتحمّلوا.
 * - الوفاء: «شهادة الوفاء والامتنان» + الصورة جوه الإيميل وكمرفق.
 * - البرونزي: إيميل «البادج البرونزي» + البادج مرفق — حتى لو الطالب لسه ما عملش حساب.
 * - تجارب (honor_email_tests): نفس الإيميل بالظبط بيروح لإيميل الأدمن المكتوب في الصف، و«[تجربة]» في العنوان.
 *
 * لا يحتاج سرًّا ولا يقبل مدخلات: بيبعت بس الصفوف المستنية في قاعدة البيانات،
 * وكل صف بيتحجز قبل الإرسال فمفيش إيميل بيتكرر.
 */
type DB = ReturnType<typeof createAdminClient>;

type HonorRow = {
  id: string;
  user_id: string | null;
  email?: string | null;
  tier: string;
  kind?: string | null;
  has_certificate: boolean;
  certificate_number?: string | null;
  verification_code?: string | null;
  issued_at?: string | null;
  publish_at?: string | null;
  template_id?: string | null;
  image_path?: string | null;
};

const HONOR_COLUMNS =
  "id,user_id,email,tier,kind,has_certificate,certificate_number,verification_code,issued_at,publish_at,template_id,image_path";

/** في كل نداء عدد قليل علشان ما نعدّيش الوقت المسموح؛ الجدولة بتنادي تاني بعد 10 دقايق للباقي. */
const BATCH = 8;

const appUrl = () => process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "") || "https://masarmakers.com";
const clean = (v: unknown) => String(v ?? "").replace(/\s+/g, " ").trim();
const ARABIC_RE = /[؀-ۿ]/;

async function loadRows(db: DB) {
  // في Supabase لازم select تيجي الأول وبعدها الفلاتر.
  const now = new Date().toISOString();
  const full = await db
    .from("student_honors")
    .select(HONOR_COLUMNS)
    .is("emailed_at", null)
    .lte("publish_at", now)
    .or("issued_at.not.is.null,has_certificate.eq.false")
    .order("publish_at")
    .limit(BATCH);
  if (!full.error) return { data: (full.data ?? []) as unknown as HonorRow[], error: null };

  // لو أعمدة الوفاء/الإيميل لسه ما اتضافتش.
  const basic = await db
    .from("student_honors")
    .select("id,user_id,tier,has_certificate")
    .is("emailed_at", null)
    .lte("publish_at", now)
    .or("issued_at.not.is.null,has_certificate.eq.false")
    .order("publish_at")
    .limit(BATCH);
  return { data: (basic.data ?? []) as unknown as HonorRow[], error: basic.error };
}

async function studentFor(db: DB, row: HonorRow) {
  if (row.user_id) {
    const { data: profile } = await db
      .from("profiles")
      .select("full_name,full_name_en,email")
      .eq("id", row.user_id)
      .maybeSingle();
    let email = clean(profile?.email);
    if (!email) {
      const { data: authUser } = await db.auth.admin.getUserById(row.user_id);
      email = clean(authUser?.user?.email);
    }
    const full = clean(profile?.full_name);
    const en = clean(profile?.full_name_en);
    return {
      email,
      firstName: full.split(" ")[0] || "",
      certificateName: en && !ARABIC_RE.test(en) ? en : full || "Student",
    };
  }
  const email = clean(row.email);
  const { data: enrollment } = email
    ? await db.from("enrollments").select("student_name").ilike("student_email", email).limit(1).maybeSingle()
    : { data: null };
  const full = clean(enrollment?.student_name);
  return { email, firstName: full.split(" ")[0] || "", certificateName: full || "Student" };
}

/** رابط صورة القالب اللي تنفع لرسم الشهادة (JPEG للقالب الافتراضي). */
async function templateUrlFor(db: DB, row: HonorRow) {
  let path = GRATITUDE_DEFAULT_TEMPLATE;
  if (row.template_id) {
    const { data } = await db
      .from("gratitude_certificate_templates")
      .select("image_path")
      .eq("id", row.template_id)
      .maybeSingle();
    const stored = clean(data?.image_path);
    if (stored && !stored.startsWith("/")) return `${appUrl()}/api/certificates/gratitude-template/${row.template_id}`;
    if (stored) path = stored;
  }
  if (path === GRATITUDE_DEFAULT_TEMPLATE) path = "/certificates/templates/gratitude/gratitude-blank-email.jpg";
  return `${appUrl()}${path}`;
}

async function sendHonorEmail(db: DB, row: HonorRow, options: { to?: string; subjectPrefix?: string } = {}) {
  const student = await studentFor(db, row);
  const email = options.to || student.email;
  if (!email) throw new Error("مفيش إيميل للطالب");
  const prefix = options.subjectPrefix ?? "";
  const base = appUrl();

  if (row.kind === "loyalty") {
    const imageUrl = row.image_path ? `${base}${row.image_path.replace(/\.webp$/i, ".jpg")}` : "";
    const attachments: EmailAttachment[] = imageUrl
      ? [
          { filename: "Loyalty-Certificate.jpg", path: imageUrl, contentId: "certificate" },
          { filename: "Masar-Makers-Loyalty-Certificate.jpg", path: imageUrl },
        ]
      : [];
    return sendCertificateEmail({
      studentName: student.firstName,
      email,
      certificateId: row.id,
      // صفحة التحقق العامة: بتفتح على أي موبايل من غير تسجيل دخول.
      ...(row.verification_code ? { viewUrl: `${base}/verify/${row.verification_code}` } : {}),
      courseTitle: "شهادة الوفاء والامتنان 💛",
      subject: `${prefix}تم إصدار شهادة الوفاء والامتنان | Masar Makers 💛`,
      intro: "شكرًا لك على رحلتك المتميزة مع صناع المسار، ونقدّر التزامك ودعمك المستمر لنجاحنا معًا. أصدرنا لك",
      icon: "💛",
      certificateImageCid: imageUrl ? "certificate" : undefined,
      attachments,
    });
  }

  if (row.has_certificate) {
    const png =
      row.certificate_number && row.verification_code
        ? await renderGratitudeCertificatePng({
            templateUrl: await templateUrlFor(db, row),
            name: student.certificateName,
            date: formatGratitudeDate(row.issued_at ?? row.publish_at ?? null),
            certificateNumber: row.certificate_number,
            qrValue: `${base}/verify/${row.verification_code}`,
          })
        : null;
    const attachments: EmailAttachment[] = [];
    if (png) {
      attachments.push({ filename: "Gratitude-Certificate.png", content: png, contentId: "certificate" });
      attachments.push({ filename: "Masar-Makers-Gratitude-Certificate.png", content: png });
    }
    attachments.push({ filename: "Masar-Makers-Gold-Badge.png", path: `${base}/images/badges/gold-badge-full.png` });
    return sendCertificateEmail({
      studentName: student.firstName,
      email,
      certificateId: row.id,
      // صفحة التحقق العامة: بتفتح على أي موبايل من غير تسجيل دخول.
      ...(row.verification_code ? { viewUrl: `${base}/verify/${row.verification_code}` } : {}),
      courseTitle: "شهادة الامتنان 🏅",
      subject: `${prefix}تم إصدار شهادة الامتنان | Masar Makers 🏅`,
      intro: "تقديرًا لالتزامك وجهودك المخلصة في رحلتك التعليمية، أضفنا «البادج الذهبي» لصفحتك وأصدرنا لك",
      icon: "🏅",
      badgeUrl: `${base}/images/badges/gold-badge-email.png`,
      certificateImageCid: png ? "certificate" : undefined,
      attachments,
    });
  }

  return sendHonorBadgeEmail({
    studentName: student.firstName,
    email,
    hasAccount: Boolean(row.user_id),
    subjectPrefix: prefix,
  });
}

function resultError(result: unknown) {
  const sendError = (result as { error?: { message?: string } | null } | null)?.error;
  return sendError ? String(sendError.message ?? sendError) : null;
}

/** إيميلات التجربة اللي الأدمن طلبها (لإيميله هو بس). */
async function runTests(db: DB) {
  const { data: tests, error } = await db
    .from("honor_email_tests")
    .select("id,honor_id,to_email")
    .is("sent_at", null)
    .order("created_at")
    .limit(4);
  if (error || !tests?.length) return 0;

  let sent = 0;
  for (const test of tests as { id: string; honor_id: string; to_email: string }[]) {
    const { data: claimed } = await db
      .from("honor_email_tests")
      .update({ sent_at: new Date().toISOString() })
      .eq("id", test.id)
      .is("sent_at", null)
      .select("id")
      .maybeSingle();
    if (!claimed) continue;
    try {
      const { data: honor } = await db.from("student_honors").select(HONOR_COLUMNS).eq("id", test.honor_id).maybeSingle();
      if (!honor) throw new Error("التكريم مش موجود");
      const result = await sendHonorEmail(db, honor as unknown as HonorRow, {
        to: clean(test.to_email),
        subjectPrefix: "[تجربة] ",
      });
      const message = resultError(result);
      if (message) throw new Error(message);
      sent += 1;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error("HONORS TEST EMAIL ERROR:", test.id, message);
      await db.from("honor_email_tests").update({ error: message.slice(0, 300) }).eq("id", test.id);
    }
  }
  return sent;
}

async function run() {
  const db = createAdminClient();
  const tests = await runTests(db);

  const { data: rows, error } = await loadRows(db);
  if (error) {
    console.error("HONORS EMAILS LOAD ERROR:", error.message);
    return NextResponse.json({ ok: false, tests }, { status: 500 });
  }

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
      const message = resultError(await sendHonorEmail(db, row));
      if (message) throw new Error(message);
      sent += 1;
    } catch (err) {
      failed += 1;
      const message = err instanceof Error ? err.message : String(err);
      console.error("HONORS EMAIL ERROR:", row.id, message);
      // نرجّع الصف علشان الجدولة تحاول تاني بعد 10 دقايق.
      await db.from("student_honors").update({ emailed_at: null, email_error: message.slice(0, 300) }).eq("id", row.id);
    }
  }

  return NextResponse.json({ ok: true, tests, sent, failed });
}

export async function POST() {
  return run();
}
