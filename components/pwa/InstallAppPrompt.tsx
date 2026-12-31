"use client";

import { Download, Share, X } from "lucide-react";
import { useEffect, useState } from "react";

/*
 * «ثبّت تطبيق صناع المسار» على الموبايل (منى 31/12/2026):
 * - أندرويد (Chrome): زرار تثبيت بضغطة واحدة.
 * - آيفون (Safari): خطوتين «مشاركة ← إضافة إلى الشاشة الرئيسية».
 * - مش بيظهر لو التطبيق متثبت أصلًا، ولا على الكمبيوتر، ولو الطالب قفله بيرجع بعد 14 يوم.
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
  const [mode, setMode] = useState<"android" | "ios" | null>(null);
  const [installEvent, setInstallEvent] = useState<InstallEvent | null>(null);

  useEffect(() => {
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true;
    const mobile = /android|iphone|ipad|ipod/i.test(navigator.userAgent);
    if (standalone || !mobile || readDismissed()) return;

    const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent);
    const isSafari = /safari/i.test(navigator.userAgent) && !/crios|fxios|edgios/i.test(navigator.userAgent);
    if (isIos) {
      // على الآيفون التثبيت من Safari بس.
      if (isSafari) {
        const timer = window.setTimeout(() => setMode("ios"), 4000);
        return () => window.clearTimeout(timer);
      }
      return;
    }

    const onPrompt = (event: Event) => {
      event.preventDefault();
      setInstallEvent(event as InstallEvent);
      setMode("android");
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
      className="fixed inset-x-3 bottom-3 z-[90] rounded-2xl border border-[#F7B548]/40 bg-[#07152E] p-4 text-white shadow-2xl sm:inset-x-auto sm:right-4 sm:w-[360px]"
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
          <p className="text-sm font-black text-[#F7B548]">ثبّت تطبيق صناع المسار 📲</p>
          <p className="mt-1 text-xs font-bold leading-5 text-white/80">
            افتح محاضراتك وإشعاراتك بضغطة واحدة من شاشة موبايلك.
          </p>
        </div>
      </div>

      {mode === "android" ? (
        <button
          type="button"
          onClick={() => void install()}
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-[#F7B548] py-2.5 text-sm font-black text-[#07152E] transition hover:brightness-105"
        >
          <Download className="h-4 w-4" /> تثبيت التطبيق
        </button>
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
