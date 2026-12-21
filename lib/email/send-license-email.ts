import { resend } from "./resend";
import { LICENSE_CC, OWNER_EMAIL, appUrl, escapeHtml, fromHeader } from "./senders";

/*
 * إيميل رخصة Civil Site Design التعليمية (بالإنجليزي) (رمز تفعيل لكل طالب، صالح 90 يوم).
 * تصميم خاص: هيدر كحلي غامق بعنوان البرنامج، الرمز في مربع ذهبي كبير، المدة، وشروحات البرنامج.
 * بيتبعت من licenses@ وفي النسخة: منى + Present Trade + فريق Civil Survey Applications.
 */

export const CSD_LINKS = {
  /** فيديو طريقة تفعيل البرنامج. */
  activation: "https://youtu.be/47Hj0SRBewk",
  /** شروحات البرنامج. */
  tutorials: "https://youtube.com/playlist?list=PLPNXZcRmqDY6RM2LjcskFPMmnInweleUq&feature=shared",
};

type Input = {
  studentName: string;
  email: string;
  activationKey: string;
  startsOn: string;
  expiresOn: string;
  /** تجربة: بيروح لإيميل الأدمن بس، من غير نسخة، و«[تجربة]» في العنوان. */
  test?: boolean;
};

export function buildLicenseEmailHtml({ studentName, activationKey, startsOn, expiresOn }: Omit<Input, "email" | "test">) {
  const base = appUrl();
  const name = studentName.trim();
  const keys = activationKey
    .split(/\s*(?:&|\n)\s*/)
    .map((k) => k.trim())
    .filter(Boolean);
  const keyBoxes = keys
    .map(
      (key) =>
        `<div style="background:#F7B548;color:#07152E;border-radius:12px;padding:16px 12px;margin:0 0 10px;font-family:'Courier New',Consolas,monospace;font-size:20px;font-weight:bold;letter-spacing:1px;text-align:center;word-break:break-all;">${escapeHtml(key)}</div>`,
    )
    .join("");

  return `<!DOCTYPE html>
<html lang="en" dir="ltr">
<head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" /><title>Civil Site Design Educational License</title></head>
<body style="margin:0;padding:0;background:#eef1f5;">
<div dir="ltr" style="margin:0;padding:0;background:#eef1f5;font-family:Arial,Helvetica,sans-serif;text-align:left;">
  <div style="max-width:600px;margin:0 auto;padding:30px 16px;">

    <div style="background:#050d1d;border-radius:18px 18px 0 0;padding:30px 26px;text-align:center;border-bottom:4px solid #F7B548;">
      <img src="${base}/images/branding/masar-makers-email-logo.png" alt="Masar Makers" width="64" style="display:block;margin:0 auto 14px;width:64px;height:auto;border:0;" />
      <p style="margin:0 0 6px;color:#F7B548;font-size:13px;letter-spacing:2px;">EDUCATIONAL LICENSE</p>
      <h1 style="margin:0;color:#ffffff;font-size:26px;">Civil Site Design</h1>
      <p style="margin:10px 0 0;color:#cbd5e1;font-size:14px;">Your free educational copy with your Masar Makers CSD course</p>
    </div>

    <div style="background:#ffffff;padding:34px 28px;border:1px solid #e2e8f0;border-top:none;">
      <p style="margin:0 0 6px;color:#64748b;font-size:15px;">Dear ${name ? escapeHtml(name) : "Engineer"},</p>
      <h2 style="margin:0 0 16px;color:#07152E;font-size:22px;line-height:1.5;">Your Civil Site Design license key has arrived 🔑</h2>
      <p style="margin:0 0 24px;color:#475569;font-size:15px;line-height:1.8;">
        As part of your Civil Site Design course with Masar Makers, we are happy to provide you with an educational license of the software, so you can apply everything you learn to your project step by step.
      </p>

      <p style="margin:0 0 10px;color:#07152E;font-size:15px;font-weight:bold;">Your Educational License Key</p>
      ${keyBoxes}

      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:18px 0 26px;border-collapse:separate;border-spacing:0 8px;">
        <tr>
          <td style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:12px 14px;color:#475569;font-size:14px;">License period</td>
          <td style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:12px 14px;color:#07152E;font-size:14px;font-weight:bold;">90 days</td>
        </tr>
        <tr>
          <td style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:12px 14px;color:#475569;font-size:14px;">Start date</td>
          <td style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:12px 14px;color:#07152E;font-size:14px;font-weight:bold;">${escapeHtml(startsOn)}</td>
        </tr>
        <tr>
          <td style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:12px 14px;color:#475569;font-size:14px;">Valid until</td>
          <td style="background:#fff7e6;border:1px solid #F7B548;border-radius:10px;padding:12px 14px;color:#07152E;font-size:14px;font-weight:bold;">${escapeHtml(expiresOn)}</td>
        </tr>
      </table>

      <div style="background:#07152E;border-radius:14px;padding:22px 18px;text-align:center;margin:0 0 22px;">
        <p style="margin:0 0 6px;color:#ffffff;font-size:17px;font-weight:bold;">Ready to start with Civil Site Design?</p>
        <p style="margin:0 0 16px;color:#cbd5e1;font-size:13px;line-height:1.7;">Watch how to activate the software with your key, then get up and running with our tutorials.</p>
        <a href="${CSD_LINKS.activation}" style="display:inline-block;margin:4px;background:#F7B548;color:#07152E;text-decoration:none;font-size:14px;font-weight:bold;padding:12px 18px;border-radius:10px;">▶ How to Activate the Software</a>
        <a href="${CSD_LINKS.tutorials}" style="display:inline-block;margin:4px;background:#ffffff;color:#07152E;text-decoration:none;font-size:14px;font-weight:bold;padding:12px 18px;border-radius:10px;">Civil Site Design Tutorials</a>
      </div>

      <p style="margin:0 0 8px;color:#64748b;font-size:13px;line-height:1.7;">
        Please make sure this license is used strictly within the terms of the Educational License Agreement (for learning and training only, not for commercial projects).
      </p>
      <p style="margin:0;color:#64748b;font-size:13px;line-height:1.7;">
        If you face any issue activating the software, simply reply to this email and we will be happy to help ❤️
      </p>
    </div>

    <div style="background:#050d1d;border-radius:0 0 18px 18px;padding:18px;text-align:center;color:#94a3b8;font-size:12px;line-height:1.8;">
      Masar Makers × Present Trade × Civil Survey Applications<br />
      <a href="${base}" style="color:#F7B548;text-decoration:none;">masarmakers.com</a>
    </div>

  </div>
</div>
</body>
</html>`;
}

export async function sendLicenseEmail(input: Input) {
  return resend.emails.send({
    from: fromHeader("licenses"),
    to: input.email,
    ...(input.test ? {} : { cc: LICENSE_CC }),
    replyTo: OWNER_EMAIL,
    subject: `${input.test ? "[TEST] " : ""}Your Educational Civil Site Design License Has Arrived! 🔑 | Masar Makers`,
    html: buildLicenseEmailHtml(input),
  });
}
