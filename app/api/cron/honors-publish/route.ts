import { NextResponse } from "next/server";

import { sendCertificateEmail } from "@/lib/email/send-certificate-email";
import { createAdminClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/*
 * إيميلات «تم إصدار شهادة الامتنان» للقائمة الذهبية.
 * تستدعيه جدولة Supabase (honors_publish_tick) يوم النشر بعد ما تصدر الشهادات وتبعت الإشعارات.
 *
 * لا يحتاج سرًّا ولا يقبل مدخلات: بيبعت بس للشهادات الصادرة اللي لسه ما اتبعتلهاش إيميل،
 * وكل صف بيتحجز قبل الإرسال (emailed_at) فمفيش إيميل بيتكرر.
 */
async function run() {
  const db = createAdminClient();

  const { data: rows, error } = await db
    .from("student_honors")
    .select("id,user_id")
    .eq("has_certificate", true)
    .not("issued_at", "is", null)
    .is("emailed_at", null)
    .lte("publish_at", new Date().toISOString())
    .limit(50);

  if (error) {
    console.error("HONORS EMAILS LOAD ERROR:", error.message);
    return NextResponse.json({ ok: false }, { status: 500 });
  }

  let sent = 0;
  let failed = 0;

  for (const row of rows ?? []) {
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
      const { data: profile } = await db
        .from("profiles")
        .select("full_name,email")
        .eq("id", row.user_id)
        .maybeSingle();

      let email = String(profile?.email ?? "").trim();
      if (!email) {
        const { data: authUser } = await db.auth.admin.getUserById(row.user_id);
        email = String(authUser?.user?.email ?? "").trim();
      }
      if (!email) throw new Error("مفيش إيميل للطالب");

      const name = String(profile?.full_name ?? "").replace(/\s+/g, " ").trim().split(" ")[0] || "";

      const result = await sendCertificateEmail({
        studentName: name,
        email,
        certificateId: row.id,
        courseTitle: "شهادة الامتنان 🏅",
        subject: "تم إصدار شهادة الامتنان | Masar Makers 🏅",
        intro: "تقديرًا لالتزامك وجهودك المخلصة في رحلتك التعليمية، أضفنا «بادج الامتنان» لصفحتك وأصدرنا لك",
        icon: "🏅",
      });

      if (result && "error" in result && result.error) {
        throw new Error(String(result.error.message ?? result.error));
      }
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
