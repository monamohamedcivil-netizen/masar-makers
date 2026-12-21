import { resend } from "./resend";
import { CAREERS_CC, OWNER_EMAIL, PRESENT_TRADE_EMAIL, appUrl, escapeHtml, fromHeader } from "./senders";

/*
 * إيميل التوظيف (انضمام مدرب/موظف جديد) — خطاب رسمي بهوية صناع المسار.
 * العقد PDF مرفق، ومطلوب التوقيع والرد. منى و Present Trade دايمًا في النسخة، والرد بيروح للاتنين.
 */

type Input = {
  nameAr: string;
  nameEn?: string | null;
  email: string;
  jobTitle: string;
  specialty?: string | null;
  contractStart?: string | null;
  contractEnd?: string | null;
  contract?: { filename: string; content: Buffer } | null;
  /** تجربة: بيروح للأدمن بس، من غير نسخة، و«[تجربة]» في العنوان. */
  test?: boolean;
  testTo?: string;
};

function row(label: string, value: string | null | undefined, ltr = false) {
  if (!value) return "";
  return `<tr>
    <td style="padding:11px 14px;border-bottom:1px solid #eef1f5;color:#64748b;font-size:14px;width:38%;">${label}</td>
    <td ${ltr ? 'dir="ltr" ' : ""}style="padding:11px 14px;border-bottom:1px solid #eef1f5;color:#07152E;font-size:14px;font-weight:bold;${ltr ? "text-align:right;" : ""}">${escapeHtml(value)}</td>
  </tr>`;
}

export function buildHireEmailHtml(input: Omit<Input, "email" | "contract" | "test" | "testTo"> & { hasContract: boolean }) {
  const base = appUrl();
  const name = input.nameAr.trim();

  return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" /><title>Masar Makers Careers</title></head>
<body style="margin:0;padding:0;background:#f5f3ee;">
<div dir="rtl" style="margin:0;padding:0;background:#f5f3ee;font-family:Arial,Tahoma,sans-serif;">
  <div style="max-width:620px;margin:0 auto;padding:30px 16px;">

    <div style="background:#ffffff;border-top:6px solid #07152E;border-radius:6px;box-shadow:0 1px 3px rgba(7,21,46,0.08);">
      <div style="padding:28px 34px 20px;border-bottom:1px solid #eadfc6;">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr>
          <td style="vertical-align:middle;">
            <p style="margin:0;color:#07152E;font-size:20px;font-weight:bold;">صناع المسار</p>
            <p dir="ltr" style="margin:2px 0 0;color:#A86A12;font-size:12px;letter-spacing:2px;text-align:right;">MASAR MAKERS · CAREERS</p>
          </td>
          <td style="vertical-align:middle;text-align:left;width:64px;">
            <img src="${base}/images/branding/masar-makers-email-logo.png" alt="Masar Makers" width="56" style="display:block;width:56px;height:auto;border:0;" />
          </td>
        </tr></table>
      </div>

      <div style="padding:30px 34px 10px;">
        <p style="margin:0 0 18px;color:#07152E;font-size:16px;">الأستاذ/ة ${escapeHtml(name)}${input.nameEn ? ` <span dir="ltr" style="color:#64748b;font-size:13px;">(${escapeHtml(input.nameEn)})</span>` : ""}،</p>
        <p style="margin:0 0 14px;color:#334155;font-size:15px;line-height:2;">
          تحية طيبة وبعد،
        </p>
        <p style="margin:0 0 14px;color:#334155;font-size:15px;line-height:2;">
          يسعدنا في <strong>صناع المسار Masar Makers</strong> أن نرحّب بانضمامك إلى عائلتنا، ونثق أن خبرتك ستضيف الكثير لطلابنا ورحلاتهم المهنية في مجال تصميم الطرق والبنية التحتية.
        </p>
        <p style="margin:0 0 20px;color:#334155;font-size:15px;line-height:2;">
          نرفق لك فيما يلي تفاصيل الانضمام${input.hasContract ? "، وعقد العمل مرفق بهذا الإيميل" : ""}:
        </p>

        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border:1px solid #eadfc6;border-radius:8px;border-collapse:separate;overflow:hidden;margin:0 0 24px;">
          ${row("المسمى الوظيفي", input.jobTitle)}
          ${row("المجال / الكورسات", input.specialty)}
          ${row("تاريخ بداية العقد", input.contractStart, true)}
          ${row("تاريخ نهاية العقد", input.contractEnd, true)}
        </table>

        ${
          input.hasContract
            ? `<div style="background:#fbf6ea;border-right:4px solid #F7B548;border-radius:6px;padding:16px 18px;margin:0 0 24px;">
          <p style="margin:0 0 6px;color:#07152E;font-size:15px;font-weight:bold;">📎 الخطوة التالية</p>
          <p style="margin:0;color:#475569;font-size:14px;line-height:1.9;">
            برجاء مراجعة العقد المرفق، ثم توقيعه وإعادة إرساله بالرد على هذا الإيميل. وفي حال وجود أي استفسار أو ملاحظة على البنود، يسعدنا التواصل معك.
          </p>
        </div>`
            : ""
        }

        <p style="margin:0 0 6px;color:#334155;font-size:15px;line-height:2;">مع خالص التحية والتقدير،</p>
        <p style="margin:0 0 2px;color:#07152E;font-size:15px;font-weight:bold;">منى محمد</p>
        <p style="margin:0 0 28px;color:#64748b;font-size:13px;">فريق صناع المسار — Masar Makers</p>
      </div>

      <div style="padding:16px 34px;background:#07152E;border-radius:0 0 6px 6px;color:#cbd5e1;font-size:12px;line-height:1.8;">
        <span dir="ltr">Masar Makers · <a href="${base}" style="color:#F7B548;text-decoration:none;">masarmakers.com</a></span><br />
        الرد على هذا الإيميل يصل إلى <span dir="ltr">${OWNER_EMAIL}</span> و <span dir="ltr">${PRESENT_TRADE_EMAIL}</span>
      </div>
    </div>

  </div>
</div>
</body>
</html>`;
}

export async function sendHireEmail(input: Input) {
  const to = input.test ? input.testTo || OWNER_EMAIL : input.email;
  return resend.emails.send({
    from: fromHeader("careers"),
    to,
    ...(input.test ? {} : { cc: CAREERS_CC }),
    replyTo: [OWNER_EMAIL, PRESENT_TRADE_EMAIL],
    subject: `${input.test ? "[تجربة] " : ""}مرحبًا بك في فريق صناع المسار — ${input.jobTitle} | Masar Makers`,
    html: buildHireEmailHtml({ ...input, hasContract: Boolean(input.contract) }),
    ...(input.contract
      ? { attachments: [{ filename: input.contract.filename, content: input.contract.content }] }
      : {}),
  });
}
