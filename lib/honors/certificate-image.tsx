import { ImageResponse } from "next/og";
import QRCode from "qrcode";

/*
 * صورة شهادة الامتنان (PNG) باسم الطالب — للإيميل (تظهر جوه الإيميل وكمرفق يتحمّل).
 * نفس أماكن الكتابة اللي في CertificateRenderer (GratitudeCertificate): الاسم، التاريخ، الـ QR، رقم الشهادة.
 * لو حصل أي خطأ بترجع null، والإيميل بيتبعت بزرار عرض الشهادة بس.
 */

const W = 1600;
const H = Math.round((W * 1550) / 2200);
/** أحجام الخطوط في صفحة الشهادة محسوبة على عرض ~1120px. */
const S = W / 1120;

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
    if (!fontRes.ok) return null;
    return await fontRes.arrayBuffer();
  } catch {
    return null;
  }
}

export async function renderGratitudeCertificatePng(input: {
  templateUrl: string;
  name: string;
  date: string;
  certificateNumber: string;
  qrValue: string;
}): Promise<Buffer | null> {
  try {
    const qr = await QRCode.toDataURL(input.qrValue, { margin: 0, width: 240, errorCorrectionLevel: "M" });
    const font = await loadFont(`${input.name}${input.date}${input.certificateNumber}`);

    const boxWidth = W * 0.48;
    const nameSize = Math.round(
      Math.min(40 * S, Math.max(16 * S, (boxWidth * 0.92) / (0.6 * Math.max(input.name.length, 1)))),
    );
    const qrBox = Math.round(78 * S);
    const qrPad = Math.round(3 * S);

    const response = new ImageResponse(
      (
        <div
          style={{
            width: W,
            height: H,
            display: "flex",
            position: "relative",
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
            style={{ position: "absolute", left: 0, top: 0, width: W, height: H }}
          />

          <div
            style={{
              position: "absolute",
              left: W * 0.27,
              top: H * 0.356,
              width: boxWidth,
              height: H * 0.096,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: nameSize,
              letterSpacing: 1,
            }}
          >
            {input.name}
          </div>

          {input.date ? (
            <div
              style={{
                position: "absolute",
                left: W * 0.202,
                top: H * 0.734,
                width: W * 0.14,
                height: H * 0.056,
                display: "flex",
                alignItems: "flex-end",
                justifyContent: "center",
                fontSize: Math.round(23 * S),
                letterSpacing: 0.5,
                lineHeight: 1,
              }}
            >
              {input.date}
            </div>
          ) : null}

          <div
            style={{
              position: "absolute",
              top: H * 0.07,
              right: W * 0.056,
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
              left: W * 0.16,
              top: H * 0.862,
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
  } catch (err) {
    console.error("GRATITUDE CERTIFICATE IMAGE ERROR:", err instanceof Error ? err.message : err);
    return null;
  }
}
