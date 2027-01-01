"use client";

import { useEffect, useState } from "react";

/*
 * حالة «ثبّت التطبيق» مشتركة بين البانر العائم (في باقي الموقع) وكارت صفحة الطالب (منى 1/1/2027).
 * المتصفح بيبعت حدث التثبيت مرة واحدة بس في أول الصفحة، فبنحفظه هنا علشان الكارت يلاقيه
 * حتى لو الطالب دخل صفحته بعد ما الحدث وصل.
 * - أندرويد وكمبيوتر (Chrome / Edge): تثبيت بضغطة واحدة.
 * - آيفون/آيباد (Safari): «مشاركة ← إضافة إلى الشاشة الرئيسية». ماك (Safari): «File ← Add to Dock».
 * - مش بيظهر لو التطبيق متثبت أصلًا، ولو اتقفل بيرجع بعد 14 يوم.
 */
export type InstallMode = "android" | "ios" | "desktop" | "mac";
type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

const DISMISS_KEY = "mm-install-dismissed-at";
const DISMISS_DAYS = 14;

let deferred: InstallEvent | null = null;
let installed = false;
let dismissed = false;
let watching = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());

function readDismissed() {
  try {
    const at = Number(window.localStorage.getItem(DISMISS_KEY) ?? 0);
    return at > 0 && Date.now() - at < DISMISS_DAYS * 24 * 60 * 60 * 1000;
  } catch {
    return false;
  }
}

function watch() {
  if (watching || typeof window === "undefined") return;
  watching = true;
  dismissed = readDismissed();
  installed =
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferred = event as InstallEvent;
    emit();
  });
  window.addEventListener("appinstalled", () => {
    installed = true;
    deferred = null;
    emit();
  });
}

function currentMode(): InstallMode | null {
  if (installed || dismissed) return null;
  const ua = navigator.userAgent;
  // الآيباد الحديث بيقول عن نفسه «Macintosh» فبنفرقه باللمس.
  const isIpadOs = /macintosh/i.test(ua) && navigator.maxTouchPoints > 1;
  const isIos = /iphone|ipad|ipod/i.test(ua) || isIpadOs;
  const isMobile = isIos || /android/i.test(ua);
  const isSafari = /safari/i.test(ua) && !/chrome|chromium|crios|fxios|edg|opr/i.test(ua);
  if (isIos) return isSafari ? "ios" : null;
  if (!isMobile && /macintosh/i.test(ua) && isSafari) return "mac";
  if (!deferred) return null;
  return isMobile ? "android" : "desktop";
}

export function dismissInstallOffer() {
  try {
    window.localStorage.setItem(DISMISS_KEY, String(Date.now()));
  } catch {
    // التخزين مش متاح: هيظهر تاني في الزيارة الجاية بس.
  }
  dismissed = true;
  emit();
}

/** بيفتح نافذة التثبيت بتاعة المتصفح (أندرويد / كمبيوتر). */
export async function runInstall() {
  const event = deferred;
  if (!event) return;
  await event.prompt();
  const choice = await event.userChoice.catch(() => ({ outcome: "dismissed" }));
  deferred = null;
  if (choice.outcome === "accepted") installed = true;
  else dismissInstallOffer();
  emit();
}

export function useInstallOffer(): InstallMode | null {
  const [mode, setMode] = useState<InstallMode | null>(null);
  useEffect(() => {
    watch();
    const update = () => setMode(currentMode());
    update();
    listeners.add(update);
    return () => {
      listeners.delete(update);
    };
  }, []);
  return mode;
}
