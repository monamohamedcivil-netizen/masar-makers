import { resend } from "./resend";
import { OWNER_EMAIL } from "./senders";

/*
 * إيميل الترحيب لما الأدمن يحوّل حساب لـ «MM Team» (منى 24/12/2026).
 * البادج جوه الإيميل، ومرفق كمان علشان العضو يقدر يحمّله.
 */
const HTML_ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const esc = (v: string) => v.replace(/[&<>"']/g, (c) => HTML_ESCAPES[c] ?? c);

export async function sendMmTeamWelcomeEmail({ name, email }: { name: string; email: string }) {
  const appUrl = process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "") || "https://masarmakers.com";
  const buttonUrl = `${appUrl}/dashboard?badge=mm-team`;
  const hello = name ? `أهلًا بيك يا ${esc(name)} 💛` : "أهلًا بيك 💛";

  return resend.emails.send({
    from: "Masar Makers Team <team@masarmakers.com>",
    to: email,
    replyTo: OWNER_EMAIL,
    attachments: [
      // البادج جوه الإيميل كصورة مدمجة (cid): بتظهر حتى لو Outlook/Hotmail قافل تحميل الصور الخارجية (منى 24/12/2026).
      { filename: "mm-team-badge.png", path: `${appUrl}/images/badges/mm-team-email.png`, contentId: "mm-team-badge" },
      { filename: "MM-Team-Badge.png", path: `${appUrl}/images/badges/mm-team-full.png` },
    ],
    subject: "أهلًا بيك في MM Team 💛 | Masar Makers",
    html: `
      <div dir="rtl" style="margin:0;padding:0;background:#f4f6f9;font-family:Arial,Tahoma,sans-serif;">
        <div style="max-width:600px;margin:0 auto;padding:35px 20px;">
          <div style="background:#07152E;border-radius:18px 18px 0 0;padding:28px;text-align:center;">
            <h1 style="margin:0;color:#ffffff;font-size:28px;">Masar <span style="color:#F7B548;">Makers</span></h1>
            <p style="margin:8px 0 0;color:#F7B548;font-size:14px;">لا تتعلم كورس فقط... ابنِ مسيرتك المهنية</p>
          </div>
          <div style="background:#ffffff;padding:38px 30px;text-align:center;border:1px solid #e6e9ee;border-top:none;">
            <img src="cid:mm-team-badge" alt="MM Team" width="220" style="display:block;margin:0 auto 20px;width:220px;height:auto;" />
            <h2 style="color:#07152E;margin:0 0 16px;font-size:24px;">${hello}</h2>
            <p style="color:#475569;font-size:16px;line-height:1.9;margin:0 0 12px;">
              من النهارده إنت رسميًا عضو في
            </p>
            <p style="color:#A86A12;font-size:22px;font-weight:bold;line-height:1.6;margin:0 0 16px;">MM Team — فريق صناع المسار</p>
            <p style="color:#475569;font-size:15px;line-height:1.9;margin:0 0 12px;">
              بقيت فرد من عائلة Masar Makers، وده تقدير لدورك ووجودك معانا في الرحلة.
            </p>
            <p style="color:#475569;font-size:15px;line-height:1.9;margin:0 0 28px;">
              بادج <b>MM Team</b> ظاهر دلوقتي في صفحتك على المنصة، ومتاح لك خصم فريق Masar Makers عند اشتراكك في رحلاتنا التعليمية.
            </p>
            <a href="${buttonUrl}" style="display:inline-block;background:#F7B548;color:#07152E;text-decoration:none;font-size:16px;font-weight:bold;padding:14px 34px;border-radius:10px;">شوف البادج في صفحتك</a>
            <p style="color:#94a3b8;font-size:12px;line-height:1.7;margin:30px 0 0;">البادج مرفق في الإيميل ده، تقدر تحمّله على جهازك.<br />لو عندك أي سؤال، رد على الإيميل ده.</p>
          </div>
          <div style="text-align:center;padding:20px;color:#64748b;font-size:12px;">© Masar Makers<br />Professional Learning Journeys</div>
        </div>
      </div>
    `,
  });
}
