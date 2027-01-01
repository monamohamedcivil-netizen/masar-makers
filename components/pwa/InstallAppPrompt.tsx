"use client";

import { Download, Share, X } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

import { useSiteLocale } from "@/lib/i18n/use-site-locale";
import { dismissInstallOffer, runInstall, useInstallOffer, type InstallMode } from "@/lib/pwa/install-offer";

/*
 * «ثبّت التطبيق» العائم في باقي الموقع (منى 31/12/2026، وصغّرناه 1/1/2027 علشان ما يضايقش اللي شغال من المتصفح).
 * في صفحة الطالب (/dashboard) مش بيظهر عائم؛ بيظهر ككارت صغير في صف «خطوات مهمة» تحت الإشعارات.
 */
export function installSteps(mode: InstallMode, en: boolean) {
  if (mode === "mac") return en ? ["In Safari, open File", "Choose Add to Dock"] : ["من قائمة File في Safari", "اختر «Add to Dock»"];
  return en ? ["Tap Share in Safari", "Choose Add to Home Screen"] : ["اضغط زر المشاركة في Safari", "اختر «إضافة إلى الشاشة الرئيسية»"];
}

export default function InstallAppPrompt() {
  const pathname = usePathname() ?? "";
  const mode = useInstallOffer();
  const en = useSiteLocale() === "en";
  const [ready, setReady] = useState(false);
  const [showSteps, setShowSteps] = useState(false);

  // بيظهر بعد ثواني من فتح الصفحة، مش في وش الزائر على طول.
  useEffect(() => {
    const timer = window.setTimeout(() => setReady(true), 4000);
    return () => window.clearTimeout(timer);
  }, []);

  if (!mode || !ready || pathname.startsWith("/dashboard")) return null;

  const onComputer = mode === "desktop" || mode === "mac";
  const oneClick = mode === "android" || mode === "desktop";

  return (
    <div
      dir={en ? "ltr" : "rtl"}
      className="fixed inset-x-3 bottom-3 z-[90] rounded-2xl border border-[#F7B548]/40 bg-[#07152E] p-3 text-white shadow-xl sm:inset-x-auto sm:bottom-5 sm:end-5 sm:w-[300px]"
      role="dialog"
      aria-label={en ? "Install Masar Makers" : "تثبيت تطبيق صناع المسار"}
    >
      <div className="flex items-center gap-2.5">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icons/icon-192.png" alt="" className="h-9 w-9 shrink-0 rounded-lg" />
        <div className="min-w-0 flex-1">
          <p className="text-[12px] font-black text-[#F7B548]">
            {en ? (onComputer ? "Install Masar Makers" : "Install the app") : onComputer ? "ثبّت المنصة على جهازك" : "ثبّت تطبيق صناع المسار"}
          </p>
          <p className="truncate text-[11px] font-bold text-white/70">
            {en ? "Open it in one click, in its own window." : onComputer ? "افتحها بضغطة واحدة في نافذة خاصة بها." : "افتح محاضراتك بضغطة واحدة."}
          </p>
        </div>
        {oneClick ? (
          <button
            type="button"
            onClick={() => void runInstall()}
            className="flex shrink-0 items-center gap-1 rounded-lg bg-[#F7B548] px-2.5 py-1.5 text-[11px] font-black text-[#07152E] hover:brightness-105"
          >
            <Download className="h-3.5 w-3.5" /> {en ? "Install" : "تثبيت"}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setShowSteps((value) => !value)}
            className="flex shrink-0 items-center gap-1 rounded-lg bg-[#F7B548] px-2.5 py-1.5 text-[11px] font-black text-[#07152E] hover:brightness-105"
          >
            <Share className="h-3.5 w-3.5" /> {en ? "How?" : "كيف؟"}
          </button>
        )}
        <button
          type="button"
          onClick={dismissInstallOffer}
          aria-label={en ? "Close" : "إغلاق"}
          className="shrink-0 rounded-full p-1 text-white/50 hover:bg-white/10 hover:text-white"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
      {showSteps && !oneClick ? (
        <ol className="mt-2 space-y-1 rounded-lg bg-white/5 p-2 text-[11px] font-bold text-white/85">
          {installSteps(mode, en).map((step, index) => (
            <li key={step}>
              {index + 1}. {step}
            </li>
          ))}
        </ol>
      ) : null}
    </div>
  );
}
