"use client";

import { useEffect, useState } from "react";

import { saveStudentPushSubscription } from "@/lib/actions/student-push";

/*
 * «فعّل إشعارات المنصة» في صفحة الطالب (منى 31/12/2026):
 * بعد التفعيل أي إشعار من المنصة (تذكير، شهادة، عرض...) بيوصل على موبايله حتى والمنصة مقفولة.
 * على الآيفون بيظهر بس بعد تثبيت التطبيق على الشاشة الرئيسية (شرط من Apple).
 */
const PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";
const DISMISS_KEY = "mm-push-dismissed-at";

function urlBase64ToUint8Array(value: string) {
  const padding = "=".repeat((4 - (value.length % 4)) % 4);
  const raw = atob((value + padding).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
}

function b64(buf: ArrayBuffer | null) {
  if (!buf) return "";
  return btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function dismissedRecently() {
  try {
    const at = Number(window.localStorage.getItem(DISMISS_KEY) ?? 0);
    return at > 0 && Date.now() - at < 14 * 24 * 60 * 60 * 1000;
  } catch {
    return false;
  }
}

/**
 * حالة «فعّل الإشعارات» لصفحة الطالب: بيتعرض ككارت في صف «خطوات مهمة» تحت الإشعارات (منى 1/1/2027).
 */
export function usePushOffer(isArabic: boolean) {
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      if (!PUBLIC_KEY || dismissedRecently()) return;
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return;
      if (Notification.permission === "denied") return;
      const reg = await navigator.serviceWorker.register("/sw.js");
      const sub = await reg.pushManager.getSubscription();
      if (sub && Notification.permission === "granted") {
        // متفعّل قبل كده: نتأكد إنه متسجّل باسم الطالب الحالي.
        await saveStudentPushSubscription({
          endpoint: sub.endpoint,
          p256dh: b64(sub.getKey("p256dh")),
          auth: b64(sub.getKey("auth")),
          userAgent: navigator.userAgent,
        });
        return;
      }
      setVisible(true);
    })().catch(() => undefined);
  }, []);

  const enable = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setVisible(false);
        return;
      }
      const reg = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;
      const sub =
        (await reg.pushManager.getSubscription()) ??
        (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(PUBLIC_KEY) }));
      const result = await saveStudentPushSubscription({
        endpoint: sub.endpoint,
        p256dh: b64(sub.getKey("p256dh")),
        auth: b64(sub.getKey("auth")),
        userAgent: navigator.userAgent,
      });
      if (!result.ok) throw new Error(result.error);
      setMessage(isArabic ? "تم تفعيل الإشعارات على هذا الجهاز ✅" : "Notifications are on for this device ✅");
      window.setTimeout(() => setVisible(false), 2500);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : isArabic ? "تعذّر تفعيل الإشعارات." : "Could not turn on notifications.");
    } finally {
      setBusy(false);
    }
  };

  const close = () => {
    try {
      window.localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {
      // تجاهل
    }
    setVisible(false);
  };

  return { visible, busy, message, enable, close };
}
