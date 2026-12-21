import { resend } from "./resend";
import { CAREERS_CC, OWNER_EMAIL, PRESENT_TRADE_EMAIL, appUrl, escapeHtml, fromHeader } from "./senders";

/*
 * إيميل التوظيف (انضمام مدرب/موظف جديد) — خطاب رسمي بالإنجليزي بهوية صناع المسار.
 * العقد PDF مرفق، ومطلوب التوقيع والرد. منى و Present Trade دايمًا في النسخة، والرد بيروح للاتنين.
 */

export type HireEmailKind = "hire" | "annex";

type Input = {
  /** hire = خطاب انضمام، annex = ملحق عقد كورس. */
  kind?: HireEmailKind;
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

function row(label: string, value: string | null | undefined) {
  if (!value) return "";
  return `<tr>
    <td style="padding:11px 14px;border-bottom:1px solid #eef1f5;color:#64748b;font-size:14px;width:38%;">${label}</td>
    <td style="padding:11px 14px;border-bottom:1px solid #eef1f5;color:#07152E;font-size:14px;font-weight:bold;">${escapeHtml(value)}</td>
  </tr>`;
}

export function buildHireEmailHtml(input: Omit<Input, "email" | "contract" | "test" | "testTo"> & { hasContract: boolean }) {
  const base = appUrl();
  const name = (input.nameEn || input.nameAr).trim();
  const annex = input.kind === "annex";

  return `<!DOCTYPE html>
<html lang="en" dir="ltr">
<head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" /><title>Masar Makers</title></head>
<body style="margin:0;padding:0;background:#f5f3ee;">
<div dir="ltr" style="margin:0;padding:0;background:#f5f3ee;font-family:Georgia,'Times New Roman',serif;text-align:left;">
  <div style="max-width:620px;margin:0 auto;padding:30px 16px;">

    <div style="background:#ffffff;border-top:6px solid #07152E;border-radius:6px;box-shadow:0 1px 3px rgba(7,21,46,0.08);">
      <div style="padding:28px 34px 20px;border-bottom:1px solid #eadfc6;">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr>
          <td style="vertical-align:middle;">
            <p style="margin:0;color:#07152E;font-size:21px;font-weight:bold;">Masar Makers</p>
            <p style="margin:2px 0 0;color:#A86A12;font-size:12px;letter-spacing:2px;font-family:Arial,Helvetica,sans-serif;">CAREERS · PROFESSIONAL LEARNING JOURNEYS</p>
          </td>
          <td style="vertical-align:middle;text-align:right;width:64px;">
            <img src="${base}/images/branding/masar-makers-email-logo.png" alt="Masar Makers" width="56" style="display:block;width:56px;height:auto;border:0;" />
          </td>
        </tr></table>
      </div>

      <div style="padding:30px 34px 10px;">
        <p style="margin:0 0 18px;color:#07152E;font-size:16px;">Dear ${escapeHtml(name)},</p>
        ${
          annex
            ? `<p style="margin:0 0 14px;color:#334155;font-size:15px;line-height:1.8;">
          Thank you for your continued partnership with <strong>Masar Makers</strong>. Further to your agreement with us, we are pleased to share the contract annex for the following course.
        </p>
        <p style="margin:0 0 20px;color:#334155;font-size:15px;line-height:1.8;">
          Please find below the details of the annex${input.hasContract ? ". The annex document is attached to this email" : ""}:
        </p>`
            : `<p style="margin:0 0 14px;color:#334155;font-size:15px;line-height:1.8;">
          On behalf of the entire team at <strong>Masar Makers</strong>, we are delighted to welcome you to our family. We are confident that your experience will add great value to our students and their professional journeys in road design and infrastructure engineering.
        </p>
        <p style="margin:0 0 20px;color:#334155;font-size:15px;line-height:1.8;">
          Please find below the details of your engagement${input.hasContract ? ". Your employment contract is attached to this email" : ""}:
        </p>`
        }

        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border:1px solid #eadfc6;border-radius:8px;border-collapse:separate;overflow:hidden;margin:0 0 24px;font-family:Arial,Helvetica,sans-serif;">
          ${row(annex ? "Course" : "Position", input.jobTitle)}
          ${row(annex ? "Annex details" : "Area / Courses", input.specialty)}
          ${row(annex ? "Annex start date" : "Contract start date", input.contractStart)}
          ${row(annex ? "Annex end date" : "Contract end date", input.contractEnd)}
        </table>

        ${
          input.hasContract
            ? `<div style="background:#fbf6ea;border-left:4px solid #F7B548;border-radius:6px;padding:16px 18px;margin:0 0 24px;">
          <p style="margin:0 0 6px;color:#07152E;font-size:15px;font-weight:bold;">📎 Next step</p>
          <p style="margin:0;color:#475569;font-size:14px;line-height:1.8;">
            Kindly review the attached ${annex ? "annex" : "contract"}, sign it, and send it back by replying to this email. Should you have any questions or comments regarding its terms, please do not hesitate to contact us.
          </p>
        </div>`
            : ""
        }

        <p style="margin:0 0 6px;color:#334155;font-size:15px;line-height:1.8;">We look forward to working with you.</p>
        <p style="margin:0 0 6px;color:#334155;font-size:15px;line-height:1.8;">Best regards,</p>
        <p style="margin:0 0 2px;color:#07152E;font-size:15px;font-weight:bold;">Mona Mohamed</p>
        <p style="margin:0 0 28px;color:#64748b;font-size:13px;">Masar Makers Team</p>
      </div>

      <div style="padding:16px 34px;background:#07152E;border-radius:0 0 6px 6px;color:#cbd5e1;font-size:12px;line-height:1.8;font-family:Arial,Helvetica,sans-serif;">
        Masar Makers · <a href="${base}" style="color:#F7B548;text-decoration:none;">masarmakers.com</a><br />
        Replies to this email reach ${OWNER_EMAIL} and ${PRESENT_TRADE_EMAIL}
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
    subject:
      input.kind === "annex"
        ? `${input.test ? "[TEST] " : ""}Course Contract Annex — ${input.jobTitle} | Masar Makers`
        : `${input.test ? "[TEST] " : ""}Welcome to Masar Makers — ${input.jobTitle}`,
    html: buildHireEmailHtml({ ...input, hasContract: Boolean(input.contract) }),
    ...(input.contract
      ? { attachments: [{ filename: input.contract.filename, content: input.contract.content }] }
      : {}),
  });
}
