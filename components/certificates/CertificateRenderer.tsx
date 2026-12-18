import type { CertificateViewModel } from "@/lib/certificates";

import AutoFitText from "./AutoFitText";
import CertificateQRCode from "@/components/certificates/CertificateQRCode";

type Props = {
  certificate: CertificateViewModel;
};

export default function CertificateRenderer({
  certificate,
}: Props) {
  const template = certificate.templateImage;

  if (certificate.layout === "gratitude") {
    return <GratitudeCertificate certificate={certificate} />;
  }

  if (certificate.layout === "loyalty") {
    return <LoyaltyCertificate certificate={certificate} />;
  }

  return (
    <div className="overflow-hidden rounded-xl shadow-2xl">
      <div
        id="certificate-pdf-content"
        className="relative mx-auto aspect-[1.414/1] w-full max-w-[1400px] overflow-hidden bg-white"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={template}
          alt=""
          className="absolute inset-0 h-full w-full object-contain"
        />

   {/* Student Name */}
<div
  className="absolute left-1/2 flex items-center justify-center"
  style={{
    top: "34.8%",
    width: "54%",
    height: "82px",
    transform: "translateX(calc(-50% + 20px))",
  }}
>
<AutoFitText
  text={certificate.studentName}
  maxFontSize={44}
minFontSize={16}
  className="w-full text-center font-black leading-none tracking-wide text-[#07152E] drop-shadow-[0_1px_1px_rgba(0,0,0,0.15)]"
/>
</div>

        {/* QR Code */}
        <div
          className="absolute"
          style={{
            top: "6%",
            right: "5%",
          }}
        >
          <CertificateQRCode
           value={certificate.qrValue}
            size={90}
          />
        </div>

       {/* Certificate Number */}
<div
  className="absolute"
  style={{
    left: "3.5%",
    bottom: "3%",
  }}
>
  <p
    className="font-black tracking-wide text-[#07152E]"
    style={{
      fontSize: "12px",
      letterSpacing: "0.5px",
    }}
  >
    {certificate.certificateNumber}
  </p>
</div>



</div>
</div>
);
}

/* شهادة الوفاء والامتنان: صورة جاهزة بالاسم، بتتعرض وتتحمّل زي ما هي. */
function LoyaltyCertificate({ certificate }: Props) {
  return (
    <div className="overflow-hidden rounded-xl shadow-2xl">
      <div
        id="certificate-pdf-content"
        className="relative mx-auto aspect-[1330/714] w-full max-w-[1400px] overflow-hidden bg-white"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={certificate.templateImage} alt="" className="absolute inset-0 h-full w-full object-contain" />
      </div>
    </div>
  );
}

/*
 * شهادة الامتنان: الاسم الإنجليزي داخل المربع الفاضي، والـ QR فوق يمين،
 * ورقم الشهادة تحت التاريخ — بنفس آلية شهادات الكورسات (id="certificate-pdf-content").
 */
function GratitudeCertificate({ certificate }: Props) {
  return (
    <div className="overflow-hidden rounded-xl shadow-2xl">
      <div
        id="certificate-pdf-content"
        className="relative mx-auto aspect-[1.4193/1] w-full max-w-[1400px] overflow-hidden bg-white"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={certificate.templateImage} alt="" className="absolute inset-0 h-full w-full object-contain" />

        {/* اسم الطالب */}
        <div
          className="absolute flex items-center justify-center"
          style={{ top: "35.6%", left: "27%", width: "48%", height: "9.6%" }}
        >
          <AutoFitText
            text={certificate.studentName}
            maxFontSize={40}
            minFontSize={16}
            className="w-full text-center font-black leading-none tracking-wide text-[#07152E] drop-shadow-[0_1px_1px_rgba(0,0,0,0.15)]"
          />
        </div>

        {/* التاريخ فوق خط Date (بيتكتب أوتوماتيك من تاريخ الإصدار) */}
        {typeof certificate.metadata?.dateOnCertificate === "string" && certificate.metadata.dateOnCertificate ? (
          <div
            className="absolute flex items-end justify-center"
            style={{ left: "20.2%", width: "14%", top: "73.4%", height: "5.6%" }}
          >
            <p
              className="whitespace-nowrap font-black text-[#07152E]"
              style={{ fontSize: "23px", letterSpacing: "0.5px", lineHeight: 1 }}
              dir="ltr"
            >
              {certificate.metadata.dateOnCertificate}
            </p>
          </div>
        ) : null}

        {/* QR */}
        <div className="absolute" style={{ top: "7%", right: "5.6%" }}>
          <CertificateQRCode value={certificate.qrValue} size={78} />
        </div>

        {/* رقم الشهادة */}
        <div className="absolute" style={{ left: "16%", top: "86.2%" }}>
          <p className="font-black tracking-wide text-[#07152E]" style={{ fontSize: "12px", letterSpacing: "0.5px" }}>
            {certificate.certificateNumber}
          </p>
        </div>
      </div>
    </div>
  );
}
