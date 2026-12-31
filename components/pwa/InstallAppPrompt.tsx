"use client";

import { Download, Share, X } from "lucide-react";
import { useEffect, useState } from "react";

/*
 * «ثبّت تطبيق صناع المسار» (منى 31/12/2026):
 * - أندرويد (Chrome): زرار تثبيت بضغطة واحدة.
 * - آيفون/آيباد (Safari): خطوتين «مشاركة ← إضافة إلى الشاشة الرئيسية».
 * - الكمبيوتر (Chrome / Edge): زرار تثبيت على سطح المكتب بضغطة واحدة، لأي حد حتى الزائر.
 * - ماك (Safari): خطوتين «File ← Add to Dock».
 * - مش بيظهر لو التطبيق متثبت أصلًا، ولو اتقفل بيرجع بعد 14 يوم.
 */
type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

const DISMISS_KEY = "mm-install-dismissed-at";
const DISMISS_DAYS = 14;

function readDismissed() {
  try {
    const at = Number(window.localStorage.getItem(DISMISS_KEY) ?? 0);
    return at > 0 && Date.now() - at < DISMISS_DAYS * 24 * 60 * 60 * 1000;
  } catch {
    return false;
  }
}

function saveDismissed() {
  try {
    window.localStorage.setItem(DISMISS_KEY, String(Date.now()));
  } catch {
    // التخزين مش متاح: البانر هيظهر تاني في الزيارة الجاية بس.
  }
}

export default function InstallAppPrompt() {
  const [mode, setMode] = useState<"android" | "ios" | "desktop" | "mac" | null>(null);
  const [installEvent, setInstallEvent] = useState<InstallEvent | null>(null);

  useEffect(() => {
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true;
    if (standalone || readDismissed()) return;

    const ua = navigator.userAgent;
    // الآيباد الحديث بيقول عن نفسه «Macintosh» فبنفرقه باللمس.
    const isIpadOs = /macintosh/i.test(ua) && navigator.maxTouchPoints > 1;
    const isIos = /iphone|ipad|ipod/i.test(ua) || isIpadOs;
    const isMobile = isIos || /android/i.test(ua);
    const isSafari = /safari/i.test(ua) && !/chrome|chromium|crios|fxios|edg|opr/i.test(ua);

    if (isIos || (!isMobile && /macintosh/i.test(ua) && isSafari)) {
      // آيفون/آيباد: التثبيت من Safari بس. ماك Safari: من قائمة File.
      if (!isSafari) return;
      const timer = window.setTimeout(() => setMode(isIos ? "ios" : "mac"), 4000);
      return () => window.clearTimeout(timer);
    }

    const onPrompt = (event: Event) => {
      event.preventDefault();
      setInstallEvent(event as InstallEvent);
      setMode(isMobile ? "android" : "desktop");
    };
    const onInstalled = () => setMode(null);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (!mode) return null;

  const onComputer = mode === "desktop" || mode === "mac";

  const close = () => {
    saveDismissed();
    setMode(null);
  };

  const install = async () => {
    if (!installEvent) return;
    await installEvent.prompt();
    const choice = await installEvent.userChoice.catch(() => ({ outcome: "dismissed" }));
    if (choice.outcome !== "accepted") saveDismissed();
    setInstallEvent(null);
    setMode(null);
  };

  return (
    <div
      dir="rtl"
      className="fixed inset-x-3 bottom-3 z-[90] rounded-2xl border border-[#F7B548]/40 bg-[#07152E] p-4 text-white shadow-2xl sm:inset-x-auto sm:bottom-20 sm:right-5 sm:w-[360px]"
      role="dialog"
      aria-label="تثبيت تطبيق صناع المسار"
    >
      <button
        type="button"
        onClick={close}
        aria-label="إغلاق"
        className="absolute left-3 top-3 rounded-full p-1 text-white/60 transition hover:bg-white/10 hover:text-white"
      >
        <X className="h-4 w-4" />
      </button>

      <div className="flex items-start gap-3 pl-6">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icons/icon-192.png" alt="" className="h-11 w-11 shrink-0 rounded-xl" />
        <div>
          <p className="text-sm font-black text-[#F7B548]">
            {onComputer ? "ثبّت منصة صناع المسار على جهازك 💻" : "ثبّت تطبيق صناع المسار 📲"}
          </p>
          <p className="mt-1 text-xs font-bold leading-5 text-white/80">
            {onComputer
              ? "افتح المنصة من سطح المكتب بضغطة واحدة، في نافذة خاصة بيها."
              : "افتح محاضراتك وإشعاراتك بضغطة واحدة من شاشة موبايلك."}
          </p>
        </div>
      </div>

      {mode === "android" || mode === "desktop" ? (
        <button
          type="button"
          onClick={() => void install()}
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-[#F7B548] py-2.5 text-sm font-black text-[#07152E] transition hover:brightness-105"
        >
          <Download className="h-4 w-4" /> {mode === "desktop" ? "تثبيت على الكمبيوتر" : "تثبيت التطبيق"}
        </button>
      ) : mode === "mac" ? (
        <ol className="mt-3 space-y-1.5 rounded-xl bg-white/5 p-3 text-xs font-bold leading-5 text-white/90">
          <li className="flex items-center gap-2">
            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#F7B548] text-[10px] font-black text-[#07152E]">1</span>
            من القائمة اللي فوق في Safari اختار File (ملف)
          </li>
          <li className="flex items-center gap-2">
            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#F7B548] text-[10px] font-black text-[#07152E]">2</span>
            اختار «إضافة إلى Dock» (Add to Dock)
          </li>
        </ol>
      ) : (
        <ol className="mt-3 space-y-1.5 rounded-xl bg-white/5 p-3 text-xs font-bold leading-5 text-white/90">
          <li className="flex items-center gap-2">
            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#F7B548] text-[10px] font-black text-[#07152E]">1</span>
            اضغط زرار المشاركة <Share className="inline h-4 w-4 text-[#F7B548]" /> تحت في Safari
          </li>
          <li className="flex items-center gap-2">
            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#F7B548] text-[10px] font-black text-[#07152E]">2</span>
            اختار «إضافة إلى الشاشة الرئيسية» (Add to Home Screen)
          </li>
        </ol>
      )}
    </div>
  );
}
