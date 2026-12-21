import { resend } from "./resend";

type Input = {
  studentName: string;
  email: string;
  certificateId: string;
  courseTitle: string;
  /** اختياري (شهادة الامتنان): عنوان الإيميل والجملة اللي قبل اسم الشهادة والأيقونة. */
  subject?: string;
  intro?: string;
  icon?: string;
  /** تكريمات: صورة البادج فوق بدل الأيقونة. */
  badgeUrl?: string;
  /** تكريمات: صورة الشهادة جوه الإيميل (cid لمرفق بنفس contentId). */
  certificateImageCid?: string;
  /** مرفقات (صورة الشهادة/البادج) يقدر الطالب يحمّلها على جهازه. */
  attachments?: EmailAttachment[];
  /** رابط زرار «عرض الشهادة» (صفحة التحقق العامة) بدل صفحة الشهادة في حساب الطالب. */
  viewUrl?: string;
  /** جملة المرفقات تحت الزرار. */
  attachmentsNote?: string;
};

export type EmailAttachment = {
  filename: string;
  content?: Buffer;
  path?: string;
  contentId?: string;
};

export async function sendCertificateEmail({
  studentName,
  email,
  certificateId,
  courseTitle,
  subject,
  intro,
  icon,
  badgeUrl,
  certificateImageCid,
  attachments,
  viewUrl,
  attachmentsNote,
}: Input) {
  const appUrl =
    process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "") ||
    "https://masarmakers.com";

  // صفحة التحقق العامة بتفتح على أي موبايل من غير تسجيل دخول (منى 21/12/2026).
  const previewUrl =
    viewUrl || `${appUrl}/certificates/${certificateId}`;

  return resend.emails.send({
    from: "Masar Makers <certificates@masarmakers.com>",

    to: email,

    subject:
      subject ?? "تم إصدار شهادتك | Masar Makers 🎓",

    ...(attachments?.length
      ? { attachments: attachments as NonNullable<Parameters<typeof resend.emails.send>[0]["attachments"]> }
      : {}),

    html: `
      <div
        style="
          margin:0;
          padding:0;
          background:#f4f6f9;
          font-family:Arial,Tahoma,sans-serif;
        "
      >
        <div
          style="
            max-width:600px;
            margin:0 auto;
            padding:35px 20px;
          "
        >

          <div
            style="
              background:#07152E;
              border-radius:18px 18px 0 0;
              padding:28px;
              text-align:center;
            "
          >
            <h1
              style="
                margin:0;
                color:#ffffff;
                font-size:28px;
              "
            >
              Masar
              <span style="color:#F7B548;">
                Makers
              </span>
            </h1>

            <p
              style="
                margin:8px 0 0;
                color:#F7B548;
                font-size:14px;
              "
            >
              لا تتعلم كورس فقط... ابنِ مسيرتك المهنية
            </p>
          </div>

          <div
            style="
              background:#ffffff;
              padding:38px 30px;
              text-align:center;
              border:1px solid #e6e9ee;
              border-top:none;
            "
          >

            <div
              style="
                font-size:42px;
                margin-bottom:14px;
              "
            >
              ${
                badgeUrl
                  ? `<img src="${badgeUrl}" alt="" width="140" style="display:block;margin:0 auto;width:140px;height:auto;" />`
                  : icon ?? "🎓"
              }
            </div>

            <h2
              style="
                color:#07152E;
                margin:0 0 18px;
                font-size:24px;
              "
            >
              مبروك ${studentName}
            </h2>

            <p
              style="
                color:#475569;
                font-size:16px;
                line-height:1.9;
                margin:0 0 12px;
              "
            >
              ${intro ?? "تم إصدار شهادتك بنجاح في"}
            </p>

            <p
              style="
                color:#07152E;
                font-size:18px;
                font-weight:bold;
                line-height:1.8;
                margin:0 0 28px;
              "
            >
              ${courseTitle}
            </p>

            ${
              certificateImageCid
                ? `<img src="cid:${certificateImageCid}" alt="${courseTitle}" width="540" style="display:block;margin:0 auto 28px;width:100%;max-width:540px;height:auto;border-radius:8px;border:1px solid #e6e9ee;" />`
                : ""
            }

            <p
              style="
                color:#475569;
                font-size:15px;
                line-height:1.9;
                margin:0 0 28px;
              "
            >
              يمكنك الآن عرض شهادتك وتحميلها من منصة
              <strong style="color:#07152E;">
                Masar Makers
              </strong>
            </p>

            <a
              href="${previewUrl}"
              style="
                display:inline-block;
                background:#F7B548;
                color:#07152E;
                text-decoration:none;
                font-size:16px;
                font-weight:bold;
                padding:14px 34px;
                border-radius:10px;
              "
            >
              عرض الشهادة
            </a>

            <p
              style="
                color:#94a3b8;
                font-size:12px;
                line-height:1.7;
                margin:30px 0 0;
              "
            >
              ${
                attachmentsNote
                  ? attachmentsNote
                  : attachments?.length
                    ? "الشهادة والبادج مرفقين في الإيميل ده، تقدر تحمّلهم على جهازك. ومن صفحة الشهادة تقدر كمان تحمّل نسخة PDF."
                    : "من صفحة الشهادة يمكنك عرضها وتحميل نسخة PDF."
              }
            </p>

          </div>

          <div
            style="
              text-align:center;
              padding:20px;
              color:#64748b;
              font-size:12px;
            "
          >
            © Masar Makers
            <br />
            Professional Learning Journeys
          </div>

        </div>
      </div>
    `,
  });
}