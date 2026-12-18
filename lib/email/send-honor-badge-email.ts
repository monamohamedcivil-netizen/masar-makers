import { resend } from "./resend";

/*
 * إيميل البادج البرونزي (من غير شهادة).
 * لو الطالب لسه ما عملش حساب: الزرار بيوديه للتسجيل بنفس الإيميل، والبادج والإشعار بيظهروا له بعد التسجيل.
 */
type Input = {
  studentName: string;
  email: string;
  hasAccount: boolean;
  subjectPrefix?: string;
};

const HTML_ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const esc = (v: string) => v.replace(/[&<>"']/g, (c) => HTML_ESCAPES[c] ?? c);

export async function sendHonorBadgeEmail({ studentName, email, hasAccount, subjectPrefix = "" }: Input) {
  const appUrl = process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "") || "https://masarmakers.com";
  const badgeUrl = `${appUrl}/images/badges/bronze-badge-email.png`;
  const buttonUrl = hasAccount ? `${appUrl}/dashboard?panel=certificates` : `${appUrl}/register`;
  const buttonText = hasAccount ? "افتح صفحتك" : "سجّل على المنصة";
  const note = hasAccount
    ? "البادج ظاهر دلوقتي في صفحتك على منصة Masar Makers."
    : `سجّل على المنصة بنفس الإيميل ده (${esc(email)}) وهتلاقي البادج في صفحتك.`;
  const hello = studentName ? `مبروك يا ${esc(studentName)}` : "مبروك";

  return resend.emails.send({
    from: "Masar Makers <certificates@masarmakers.com>",
    to: email,
    // البادج كمرفق يقدر الطالب يحمّله على جهازه.
    attachments: [{ filename: "Masar-Makers-Bronze-Badge.png", path: `${appUrl}/images/badges/bronze-badge-full.png` }],
    subject: `${subjectPrefix}مبروك! البادج البرونزي | Masar Makers 🎖️`,
    html: `
      <div dir="rtl" style="margin:0;padding:0;background:#f4f6f9;font-family:Arial,Tahoma,sans-serif;">
        <div style="max-width:600px;margin:0 auto;padding:35px 20px;">
          <div style="background:#07152E;border-radius:18px 18px 0 0;padding:28px;text-align:center;">
            <h1 style="margin:0;color:#ffffff;font-size:28px;">Masar <span style="color:#F7B548;">Makers</span></h1>
            <p style="margin:8px 0 0;color:#F7B548;font-size:14px;">لا تتعلم كورس فقط... ابنِ مسيرتك المهنية</p>
          </div>
          <div style="background:#ffffff;padding:38px 30px;text-align:center;border:1px solid #e6e9ee;border-top:none;">
            <img src="${badgeUrl}" alt="البادج البرونزي" width="140" style="display:block;margin:0 auto 18px;width:140px;height:auto;" />
            <h2 style="color:#07152E;margin:0 0 18px;font-size:24px;">${hello}</h2>
            <p style="color:#475569;font-size:16px;line-height:1.9;margin:0 0 12px;">
              تقديرًا لالتزامك ومواصلتك لرحلتك التعليمية معنا، أضفنا لك
            </p>
            <p style="color:#9A5A25;font-size:20px;font-weight:bold;line-height:1.8;margin:0 0 18px;">«البادج البرونزي» 🎖️</p>
            <p style="color:#475569;font-size:15px;line-height:1.9;margin:0 0 28px;">
              إنت قربت جدًا من إتمام رحلات مسار تصميم الطرق، ومستنيينك تكمّل الرحلة.
            </p>
            <a href="${buttonUrl}" style="display:inline-block;background:#F7B548;color:#07152E;text-decoration:none;font-size:16px;font-weight:bold;padding:14px 34px;border-radius:10px;">${buttonText}</a>
            <p style="color:#94a3b8;font-size:12px;line-height:1.7;margin:30px 0 0;">${note}<br />البادج مرفق في الإيميل ده، تقدر تحمّله على جهازك.</p>
          </div>
          <div style="text-align:center;padding:20px;color:#64748b;font-size:12px;">© Masar Makers<br />Professional Learning Journeys</div>
        </div>
      </div>
    `,
  });
}
