import "server-only";

import { resend } from "@/lib/email/resend";
import { OWNER_EMAIL } from "@/lib/email/senders";
import type { createAdminClient } from "@/lib/supabase/server";

/*
 * إشعار وإيميل تفعيل خدمة المشاهدة دون اتصال (النص اللي وافقت عليه منى 31/12/2026، بالعربية الفصحى).
 * بيتبعت مع كل تفعيل أو تجديد من لوحة التحكم، والزرار بيفتح /offline.
 */
type DB = ReturnType<typeof createAdminClient>;

const HTML_ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const esc = (v: string) => v.replace(/[&<>"']/g, (c) => HTML_ESCAPES[c] ?? c);

const TITLE = "تم تفعيل خدمة المشاهدة دون اتصال بالإنترنت ✅";
const INTRO = "تم تفعيل اشتراكك في خدمة المشاهدة دون اتصال بالإنترنت، ويمكنك الآن تنزيل محاضرات دوراتك ومشاهدتها في أي وقت دون الحاجة إلى الإنترنت.";
const RULES_LEAD = "قبل أن تبدأ، نرجو مراعاة ما يلي:";
const RULES = [
  "يتاح التنزيل على جهاز واحد فقط (هاتف أو حاسوب)، فاختر الجهاز الذي تذاكر عليه غالبًا. أما المشاهدة عبر الإنترنت فتظل متاحة لك من أي جهاز.",
  "يمكنك كل شهر تنزيل دورة كاملة (مستوى واحد) أو عشر محاضرات من دورات مختلفة.",
  "يُرجى فتح التطبيق مع الاتصال بالإنترنت مرة كل 7 أيام على الأقل للتحقق من صلاحية اشتراكك.",
  "عند انتهاء الاشتراك تُقفل المحاضرات المنزّلة، وتعود للعمل فور التجديد دون الحاجة إلى تنزيلها مرة أخرى.",
  "المحاضرات مخصصة للاستخدام الشخصي فقط، وهي محمية بأنظمة مرتبطة بحسابك تساعدنا على تحديد مصدر أي تسريب، ويُوقف نهائيًا أي حساب يثبت تسريب المحتوى من خلاله وفقًا للشروط والأحكام.",
];
const CLOSING = "نثق في حرصك على مجهودنا ومجهودك 🤝 ونتمنى لك مذاكرة ممتعة.";

function firstNameOf(fullName: string | null | undefined) {
  return String(fullName ?? "").replace(/\s+/g, " ").trim().split(" ")[0] || "";
}

export function buildOfflineActivationEmailHtml(firstName: string, buttonUrl: string) {
  return `
      <div dir="rtl" style="margin:0;padding:0;background:#f4f6f9;font-family:Arial,Tahoma,sans-serif;">
        <div style="max-width:600px;margin:0 auto;padding:35px 20px;">
          <div style="background:#07152E;border-radius:18px 18px 0 0;padding:28px;text-align:center;" bgcolor="#07152E">
            <h1 style="margin:0;color:#ffffff;font-size:28px;">Masar <span style="color:#F7B548;">Makers</span></h1>
            <p style="margin:8px 0 0;color:#F7B548;font-size:14px;">لا تتعلم كورس فقط... ابنِ مسيرتك المهنية</p>
          </div>
          <div style="background:#ffffff;padding:36px 30px;border:1px solid #e6e9ee;border-top:none;">
            <h2 style="color:#07152E;margin:0 0 14px;font-size:22px;text-align:center;">${esc(TITLE)}</h2>
            <p style="color:#07152E;font-size:16px;line-height:1.9;margin:0 0 10px;">مرحبًا${firstName ? ` ${esc(firstName)}` : ""}،</p>
            <p style="color:#475569;font-size:16px;line-height:1.9;margin:0 0 14px;">${esc(INTRO)}</p>
            <p style="color:#07152E;font-size:16px;font-weight:bold;line-height:1.9;margin:0 0 6px;">${esc(RULES_LEAD)}</p>
            <ul style="color:#475569;font-size:15px;line-height:1.9;margin:0 0 14px;padding-right:20px;">
              ${RULES.map((rule) => `<li style="margin-bottom:6px;">${esc(rule)}</li>`).join("")}
            </ul>
            <p style="color:#475569;font-size:16px;line-height:1.9;margin:0 0 6px;">${esc(CLOSING)}</p>
            <div style="text-align:center;">
              <a href="${buttonUrl}" style="display:inline-block;margin-top:16px;background:#F7B548;color:#07152E;text-decoration:none;font-size:16px;font-weight:bold;padding:14px 34px;border-radius:10px;">ابدأ التنزيل</a>
            </div>
          </div>
          <div style="text-align:center;padding:20px;color:#64748b;font-size:12px;">© Masar Makers<br />Professional Learning Journeys</div>
        </div>
      </div>
    `;
}

export async function sendOfflineActivationMessage(db: DB, student: { userId: string; fullName: string | null; email: string | null }) {
  const firstName = firstNameOf(student.fullName);
  try {
    const { data: note, error } = await db
      .from("notifications")
      .insert({
        title: TITLE,
        body: [`مرحبًا${firstName ? ` ${firstName}` : ""}،`, INTRO, RULES_LEAD, ...RULES.map((rule) => `• ${rule}`), CLOSING].join("\n"),
        type: "announcement",
        action_url: "/offline",
      })
      .select("id")
      .single();
    if (error || !note) throw error ?? new Error("NOTIFICATION_NOT_CREATED");
    await db.from("notification_recipients").insert({ notification_id: note.id, user_id: student.userId });
  } catch (error) {
    console.error("OFFLINE ACTIVATION NOTIFICATION FAILED", student.userId, error);
  }

  if (!student.email) return;
  try {
    const appUrl = process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "") || "https://masarmakers.com";
    const { error } = await resend.emails.send({
      from: "Masar Makers Team <team@masarmakers.com>",
      to: student.email,
      replyTo: OWNER_EMAIL,
      subject: `${TITLE} | Masar Makers`,
      html: buildOfflineActivationEmailHtml(firstName, `${appUrl}/offline`),
    });
    if (error) throw error;
  } catch (error) {
    console.error("OFFLINE ACTIVATION EMAIL FAILED", student.userId, error);
  }
}
