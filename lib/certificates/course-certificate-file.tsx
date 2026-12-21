import { ImageResponse } from "next/og";
import { jsPDF } from "jspdf";
import QRCode from "qrcode";

import type { EmailAttachment } from "@/lib/email/send-certificate-email";
import { getCertificateByVerificationCode } from "@/lib/certificates/get-certificate";
import { createAdminClient } from "@/lib/supabase/server";

/*
 * إيميل شهادة الكورس (قرار منى 21/12/2026):
 *  - زرار «عرض الشهادة» يفتح صفحة التحقق العامة (/verify/…) — بتفتح على أي موبايل من غير تسجيل دخول.
 *  - الشهادة PDF مرفقة (نفس شكل الشهادة على المنصة: القالب + الاسم + الـ QR + رقم الشهادة).
 * الـ PDF بيتعمل ساعة الإرسال بس ومش بيتخزن. لو حصل أي خطأ: الإيميل بيتبعت بالزرار بس.
 */

const W = 1600;
const H = Math.round(W / 1.414);
/** أحجام صفحة الشهادة محسوبة على عرض ~1120px. */
const S = W / 1120;

function appUrl() {
  return process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "") || "https://masarmakers.com";
}

/** القوالب الثابتة webp ← نسخة JPEG للرسم (/certificates/templates/<code>/<A|F>-email.jpg). */
function emailTemplateUrl(templateImage: string) {
  const path = templateImage.trim();
  const twin = path.match(/^(\/certificates\/templates\/[a-z0-9_-]+\/[AF])\.webp$/i);
  const finalPath = twin ? `${twin[1]}-email.jpg` : path;
  return /^https?:\/\//i.test(finalPath) ? finalPath : `${appUrl()}${finalPath}`;
}

async function loadFont(text: string): Promise<ArrayBuffer | null> {
  try {
    const cssRes = await fetch(
      `https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@700&text=${encodeURIComponent(text)}`,
    );
    if (!cssRes.ok) return null;
    const css = await cssRes.text();
    const url = css.match(/src: url\((.+?)\) format\('(opentype|truetype)'\)/)?.[1];
    if (!url) return null;
    const fontRes = await fetch(url);
    return fontRes.ok ? await fontRes.arrayBuffer() : null;
  } catch {
    return null;
  }
}

async function renderCoursePng(input: {
  templateUrl: string;
  name: string;
  certificateNumber: string;
  qrValue: string;
}): Promise<Buffer | null> {
  const qr = await QRCode.toDataURL(input.qrValue, { margin: 0, width: 260, errorCorrectionLevel: "M" });
  const font = await loadFont(`${input.name}${input.certificateNumber}`);

  const boxWidth = W * 0.54;
  const nameSize = Math.round(
    Math.min(44 * S, Math.max(16 * S, (boxWidth * 0.92) / (0.6 * Math.max(input.name.length, 1)))),
  );
  const qrBox = Math.round(90 * S);
  const qrPad = Math.round(3 * S);

  const response = new ImageResponse(
    (
      <div
        style={{
          width: W,
          height: H,
          display: "flex",
          position: "relative",
          background: "#FFFFFF",
          fontFamily: font ? "Plex" : undefined,
          fontWeight: 700,
          color: "#07152E",
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={input.templateUrl}
          alt=""
          width={W}
          height={H}
          style={{ position: "absolute", left: 0, top: 0, width: W, height: H, objectFit: "contain" }}
        />

        <div
          style={{
            position: "absolute",
            left: (W - boxWidth) / 2 + 20 * S,
            top: H * 0.348,
            width: boxWidth,
            height: 82 * S,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: nameSize,
            letterSpacing: 1,
          }}
        >
          {input.name}
        </div>

        <div
          style={{
            position: "absolute",
            top: H * 0.06,
            right: W * 0.05,
            width: qrBox,
            height: qrBox,
            padding: qrPad,
            background: "#FFFFFF",
            display: "flex",
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={qr} alt="" width={qrBox - 2 * qrPad} height={qrBox - 2 * qrPad} />
        </div>

        <div
          style={{
            position: "absolute",
            left: W * 0.035,
            bottom: H * 0.03,
            display: "flex",
            fontSize: Math.round(12 * S),
            letterSpacing: 0.5,
          }}
        >
          {input.certificateNumber}
        </div>
      </div>
    ),
    {
      width: W,
      height: H,
      fonts: font ? [{ name: "Plex", data: font, weight: 700, style: "normal" }] : undefined,
    },
  );

  const buffer = Buffer.from(await response.arrayBuffer());
  return buffer.length > 1000 ? buffer : null;
}

function pngToPdf(png: Buffer): Buffer {
  // A4 بالعرض (297×210 ≈ 1.414) نفس نسبة الشهادة.
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4", compress: true });
  doc.addImage(`data:image/png;base64,${png.toString("base64")}`, "PNG", 0, 0, 297, 210, undefined, "FAST");
  return Buffer.from(doc.output("arraybuffer"));
}

/**
 * زرار صفحة التحقق + الشهادة PDF مرفقة لإيميل شهادة الكورس.
 * بيرجع على الأقل رابط صفحة التحقق، والمرفق لو اترسم من غير مشاكل.
 */
export async function courseCertificateEmailExtras(
  certificateId: string,
): Promise<{ viewUrl?: string; attachments?: EmailAttachment[] }> {
  try {
    const { data } = await createAdminClient()
      .from("certificates")
      .select("verification_code,certificate_number")
      .eq("id", certificateId)
      .maybeSingle();
    const code = String(data?.verification_code ?? "").trim();
    if (!code) return {};
    const viewUrl = `${appUrl()}/verify/${code}`;

    try {
      const certificate = await getCertificateByVerificationCode(code);
      if (!certificate?.templateImage) return { viewUrl };
      const png = await renderCoursePng({
        templateUrl: emailTemplateUrl(certificate.templateImage),
        name: certificate.studentName,
        certificateNumber: certificate.certificateNumber || String(data?.certificate_number ?? ""),
        qrValue: certificate.qrValue || viewUrl,
      });
      if (!png) return { viewUrl };
      const pdf = pngToPdf(png);
      const number = (certificate.certificateNumber || "certificate").replace(/[^A-Za-z0-9_-]/g, "-");
      return { viewUrl, attachments: [{ filename: `Masar-Makers-Certificate-${number}.pdf`, content: pdf }] };
    } catch (error) {
      console.error("COURSE CERTIFICATE PDF ERROR:", error instanceof Error ? error.message : error);
      return { viewUrl };
    }
  } catch {
    return {};
  }
}
