"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ShieldCheck, Sparkles } from "lucide-react";

type AuthShellProps = {
  children: React.ReactNode;
  title: string;
  description: string;
};

export default function AuthShell({
  children,
  title,
  description,
}: AuthShellProps) {
  return (
    <main
      dir="rtl"
      className="relative min-h-screen overflow-hidden bg-[#F5F7FA]"
    >
      {/* Decorative background */}
      <div className="pointer-events-none absolute -right-32 -top-32 h-[420px] w-[420px] rounded-full bg-[#F7B548]/12 blur-3xl" />

      <div className="pointer-events-none absolute -bottom-40 -left-24 h-[420px] w-[420px] rounded-full bg-[#07152E]/10 blur-3xl" />

      <div className="relative z-10 grid min-h-screen lg:grid-cols-[0.92fr_1.08fr]">
        {/* Form area */}
        <section className="flex items-center justify-center px-6 py-10 lg:px-12">
          <div className="w-full max-w-[520px]">
            {/* هوية المنصة على الموبايل والتابلت (اللوحة الجانبية تظهر على الكمبيوتر فقط) */}
            <Link
              href="/"
              className="mx-auto mb-5 flex w-fit items-center gap-2 rounded-2xl bg-[#07152E] px-4 py-2.5 shadow-[0_14px_34px_rgba(7,21,46,0.18)] lg:hidden"
            >
              <Image
                src="/images/logo/masar-makers-mark.png"
                alt="Masar Makers"
                width={44}
                height={44}
                className="h-11 w-11 object-contain"
              />

              <BrandName compact />
            </Link>

            <Link
              href="/"
              className="mb-5 inline-flex items-center gap-2 text-[14px] font-black text-[#07152E] transition hover:text-[#C88712] lg:mb-7"
            >
              <ArrowRight size={18} />
              العودة إلى الصفحة الرئيسية
            </Link>

            <div className="rounded-[28px] border border-[#E0E6EE] bg-white p-5 shadow-[0_24px_65px_rgba(7,21,46,0.10)] sm:rounded-[32px] sm:p-9">
              <div className="mb-7 text-right">
                <span className="inline-flex items-center gap-2 rounded-full bg-[#FFF7E3] px-4 py-1.5 text-[12px] font-black text-[#C88712]">
                  <Sparkles size={14} />
                  بوابة صناع المسار
                </span>

                <h1 className="mt-4 text-[28px] font-black leading-tight text-[#07152E] sm:text-[34px]">
                  {title}
                </h1>

                <p className="mt-2 text-[14px] font-medium leading-7 text-slate-500">
                  {description}
                </p>
              </div>

              {children}
            </div>
          </div>
        </section>

        {/* Visual area: صورة رحلة المنصة على خلفية كحلي نظيفة (بدل الصورة المغبّشة).
            اللوحة ثابتة بطول الشاشة وانتي بتنزلي في الفورم، والصورة بتذوب في الكحلي من فوق وتحت (منى 21/12/2026). */}
        <section className="relative hidden bg-[#07152E] lg:block">
          <div className="sticky top-0 flex h-screen flex-col overflow-hidden">
            <div className="pointer-events-none absolute left-1/2 top-[-18%] h-[55%] w-[85%] -translate-x-1/2 rounded-full bg-[#1B4D8C]/30 blur-3xl" />
            <div className="pointer-events-none absolute bottom-[-20%] left-1/2 h-[45%] w-[80%] -translate-x-1/2 rounded-full bg-[#1B4D8C]/25 blur-3xl" />

            <div className="relative z-10 px-12 pt-10">
              <Link href="/" className="inline-flex w-fit items-center gap-3">
                <Image
                  src="/images/logo/masar-makers-mark.png"
                  alt="Masar Makers"
                  width={64}
                  height={64}
                  className="h-16 w-16 object-contain drop-shadow-[0_6px_16px_rgba(0,0,0,.45)]"
                />

                <BrandName />
              </Link>
            </div>

            <div className="relative z-10 flex min-h-0 flex-1 items-center justify-center">
              <Image
                src="/images/auth-journey-map.webp"
                alt="رحلتك في صناع المسار: اختر مسارك، محطتك، رحلتك، وطريقة تعلمك، ثم تابع تقدمك وقدّم مشروعك"
                width={1800}
                height={1013}
                priority
                sizes="55vw"
                className="h-auto max-h-full w-full object-contain"
                style={{
                  WebkitMaskImage:
                    "linear-gradient(to bottom, transparent 0%, #000 4%, #000 96%, transparent 100%)",
                  maskImage:
                    "linear-gradient(to bottom, transparent 0%, #000 4%, #000 96%, transparent 100%)",
                }}
              />
            </div>

            <div className="relative z-10 grid grid-cols-3 gap-3 px-12 pb-10 text-white">
              {[
                "مسارات احترافية",
                "تطبيقات عملية",
                "مشاريع وشهادات",
              ].map((item) => (
                <div
                  key={item}
                  className="flex items-center justify-center gap-2 rounded-2xl border border-white/10 bg-white/5 px-3 py-3 text-center text-[12px] font-black"
                >
                  <ShieldCheck size={16} className="text-[#F7B548]" />
                  {item}
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}

/* اسم المنصة بنفس شكل الهيدر: الخط المتصل بين الكلمتين يشبه تخطيط الطريق */
function BrandName({
  compact = false,
}: {
  compact?: boolean;
}) {
  return (
    <div data-masar-no-translate>
      <p
        className={`whitespace-nowrap font-black leading-none text-white ${
          compact ? "text-[19px]" : "text-[24px]"
        }`}
      >
        <span>صناعــ</span>
        <span className="ms-2 text-[#F7B548]">ــالمسار</span>
      </p>

      <p
        dir="ltr"
        className={`mt-1 text-right font-bold tracking-[.16em] text-[#F7B548] ${
          compact ? "text-[10px]" : "text-[12px]"
        }`}
      >
        Masar <span className="text-white">Makers</span>
      </p>
    </div>
  );
}