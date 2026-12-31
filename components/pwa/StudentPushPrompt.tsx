"use client";

import { BellRing, X } from "lucide-react";
import { useEffect, useState } from "react";

import { saveStudentPushSubscription } from "@/lib/actions/student-push";

/*
 * كارت «فعّل إشعارات الموبايل» في صفحة الطالب (منى 31/12/2026):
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

export default function StudentPushPrompt() {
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

  if (!visible) return null;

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
      setMessage("تم تفعيل الإشعارات على الجهاز ده ✅");
      window.setTimeout(() => setVisible(false), 2500);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "تعذّر تفعيل الإشعارات.");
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

  return (
    <div dir="rtl" className="mx-auto mt-3 w-full max-w-6xl px-4">
      <div className="relative flex flex-wrap items-center gap-3 rounded-2xl border border-[#F7B548]/40 bg-[#FFF8E8] px-4 py-3">
        <BellRing className="h-6 w-6 shrink-0 text-[#B87808]" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-black text-[#07152E]">فعّل إشعارات المنصة على جهازك</p>
          <p className="text-xs font-bold leading-5 text-slate-600">
            {message ?? "علشان يوصلك أي تذكير أو شهادة أو عرض جديد على طول، حتى والمنصة مقفولة."}
          </p>
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={() => void enable()}
          className="rounded-xl bg-[#07152E] px-4 py-2 text-xs font-black text-white transition hover:bg-[#F7B548] hover:text-[#07152E] disabled:opacity-60"
        >
          {busy ? "جاري التفعيل..." : "تفعيل الإشعارات"}
        </button>
        <button type="button" onClick={close} aria-label="إغلاق" className="absolute left-2 top-2 rounded-full p-1 text-slate-400 hover:text-slate-600">
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
