"use client";

import { useEffect, useState } from "react";

import { DEFAULT_WHATSAPP_NUMBER } from "@/lib/links/destinations";

/*
 * حالة خدمة المشاهدة دون اتصال للحساب الحالي (أو الطالب في عرض الأدمن لصفحته).
 * طلب واحد بس لكل صفحة حتى لو أكتر من مكان محتاجه (الصف اللي تحت الإشعارات + التبويب).
 */
export type OfflineStatus = {
  status: string;
  expiresAt: string | null;
  name: string;
  email: string;
  /** false = الخدمة مخفية عن الحساب ده (مخفية عن الطلاب مؤقتًا — منى 1/1/2027). */
  enabled: boolean;
};

const cache = new Map<string, Promise<OfflineStatus | null>>();

export function fetchOfflineStatus(userId?: string) {
  const key = userId ?? "";
  let pending = cache.get(key);
  if (!pending) {
    pending = fetch(`/api/offline/status${userId ? `?userId=${encodeURIComponent(userId)}` : ""}`, { cache: "no-store" })
      .then((response) => (response.ok ? (response.json() as Promise<OfflineStatus>) : null))
      .catch(() => null);
    cache.set(key, pending);
    // بعد دقيقة نسمح بطلب جديد (لو الأدمن فعّل الاشتراك مثلًا).
    window.setTimeout(() => cache.delete(key), 60_000);
  }
  return pending;
}

export function useOfflineStatus(userId?: string) {
  const [state, setState] = useState<OfflineStatus | null>(null);
  useEffect(() => {
    let alive = true;
    void fetchOfflineStatus(userId).then((value) => {
      if (alive) setState(value);
    });
    return () => {
      alive = false;
    };
  }, [userId]);
  return state;
}

/** رسالة الواتساب الجاهزة لطلب التفعيل (بتوصل للإدارة، فبتفضل بالعربي). */
export function offlineRequestWhatsappHref(state: Pick<OfflineStatus, "name" | "email">) {
  const message = [
    "السلام عليكم،",
    "",
    "أرغب في تفعيل خدمة مشاهدة المحاضرات دون اتصال بالإنترنت.",
    "",
    `👤 الاسم: ${state.name}`,
    `📧 البريد الإلكتروني: ${state.email}`,
    "",
    "أرغب في معرفة التفاصيل وطريقة الدفع.",
  ].join("\n");
  return `https://wa.me/${DEFAULT_WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
}

/** تسجيل الطلب (بيظهر في أول جدول الاشتراكات الأوفلاين + إشعار للإدارة). */
export function recordOfflineRequest() {
  void fetch("/api/offline/request", { method: "POST", keepalive: true }).catch(() => undefined);
}
