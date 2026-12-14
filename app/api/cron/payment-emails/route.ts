import { NextResponse } from "next/server";

import { buildAnnouncementEmailHtml } from "@/lib/email/announcement-email";
import { resend } from "@/lib/email/resend";
import { createAdminClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/*
 * إيميلات الدفع: تذكيرات الأقساط (قبل الموعد بـ 5 أيام / يوم القسط) وإشعارات التأخير.
 * تستدعيه جدولة Supabase (installments_tick) كل ساعة لما يكون فيه إيميلات مستنية في
 * finance_payment_emails. نفس نص الإشعار اللي وصل للطالب على المنصة.
 *
 * لا يحتاج سرًّا ولا يقبل مدخلات: بيبعت بس الصفوف المستنية، وكل صف بيتحجز قبل الإرسال
 * فمفيش إيميل بيتكرر. لو الإرسال فشل بيتحاول تاني (لحد 3 مرات).
 */
async function run() {
  const db = createAdminClient();

  const { data: rows, error } = await db
    .from("finance_payment_emails")
    .select("id,user_id,title,body,attempts")
    .is("sent_at", null)
    .lt("attempts", 3)
    .order("created_at", { ascending: true })
    .limit(40);

  if (error) {
    console.error("PAYMENT EMAILS LOAD ERROR:", error.message);
    return NextResponse.json({ ok: false }, { status: 500 });
  }

  let sent = 0;
  let failed = 0;

  for (const row of rows ?? []) {
    const claimedAt = new Date().toISOString();
    const { data: claimed } = await db
      .from("finance_payment_emails")
      .update({ sent_at: claimedAt, attempts: Number(row.attempts ?? 0) + 1, error: null })
      .eq("id", row.id)
      .is("sent_at", null)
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
      const title = String(row.title ?? "");

      const result = await resend.emails.send({
        from: "Masar Makers <notifications@masarmakers.com>",
        to: email,
        subject: `${title} | Masar Makers`,
        html: buildAnnouncementEmailHtml(
          {
            type: "alert",
            title,
            description: String(row.body ?? ""),
            buttonText: "افتح المنصة",
            href: "/dashboard",
          },
          name,
        ),
      });

      if (result && "error" in result && result.error) {
        throw new Error(String(result.error.message ?? result.error));
      }
      sent += 1;
    } catch (err) {
      failed += 1;
      const message = err instanceof Error ? err.message : String(err);
      console.error("PAYMENT EMAIL ERROR:", row.id, message);
      // نرجّع الصف علشان الجدولة تحاول تاني الساعة الجاية.
      await db
        .from("finance_payment_emails")
        .update({ sent_at: null, error: message.slice(0, 300) })
        .eq("id", row.id);
    }
  }

  return NextResponse.json({ ok: true, sent, failed });
}

export async function POST() {
  return run();
}
