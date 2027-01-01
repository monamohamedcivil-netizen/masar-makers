"use client";

import Link from "next/link";
import { Download, MessageCircle } from "lucide-react";
import { useEffect, useState } from "react";

import { DEFAULT_WHATSAPP_NUMBER } from "@/lib/links/destinations";
import { useSiteLocale } from "@/lib/i18n/use-site-locale";

/*
 * زرار المشاهدة دون اتصال في صفحة الطالب (منى 31/12/2026):
 * - من غير اشتراك مفعّل: «طلب تفعيل المحاضرات أوفلاين» → رسالة واتساب جاهزة، والتفعيل يدوي من لوحة التحكم.
 * - باشتراك مفعّل: «محاضراتي أوفلاين» → تبويب «المحاضرات دون اتصال بالإنترنت» في صفحة الطالب.
 */
export default function OfflineRequestButton({ userId }: { userId?: string } = {}) {
  const [state, setState] = useState<{ status: string; name: string; email: string } | null>(null);
  const en = useSiteLocale() === "en";

  useEffect(() => {
    // userId: عرض الأدمن لصفحة الطالب (بيشوف الزرار زي الطالب بالظبط).
    fetch(`/api/offline/status${userId ? `?userId=${encodeURIComponent(userId)}` : ""}`, { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => setState(data))
      .catch(() => setState(null));
  }, [userId]);

  if (!state) return null;

  if (state.status === "active") {
    return (
      <Link
        href="/dashboard?panel=career&tab=offline-lectures"
        className="inline-flex items-center gap-2 rounded-2xl bg-[#07152E] px-5 py-3 text-sm font-black text-[#F7B548] shadow-sm hover:bg-[#0B1D3D]"
      >
        <Download className="h-4 w-4" /> {en ? "My offline lectures" : "محاضراتي أوفلاين"}
      </Link>
    );
  }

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
  const href = `https://wa.me/${DEFAULT_WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      onClick={() => {
        // تسجيل الطلب (بيظهر في أول جدول الاشتراكات الأوفلاين + إشعار للإدارة). مش في عرض الأدمن.
        if (!userId) void fetch("/api/offline/request", { method: "POST", keepalive: true }).catch(() => undefined);
      }}
      className="inline-flex items-center gap-2 rounded-2xl bg-[#F7B548] px-5 py-3 text-sm font-black text-[#07152E] shadow-sm hover:brightness-95"
    >
      <MessageCircle className="h-4 w-4" /> {en ? "Request offline lectures" : "طلب تفعيل المحاضرات أوفلاين"}
    </a>
  );
}
