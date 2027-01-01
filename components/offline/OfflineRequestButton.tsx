"use client";

import Link from "next/link";
import { Download, MessageCircle } from "lucide-react";

import { useSiteLocale } from "@/lib/i18n/use-site-locale";
import { offlineRequestWhatsappHref, recordOfflineRequest, useOfflineStatus } from "@/lib/offline/status-client";

/*
 * زرار المشاهدة دون اتصال (منى 31/12/2026):
 * - من غير اشتراك مفعّل: «طلب تفعيل المحاضرات أوفلاين» → رسالة واتساب جاهزة، والتفعيل يدوي من لوحة التحكم.
 * - باشتراك مفعّل: «محاضراتي أوفلاين» → تبويب «المحاضرات دون اتصال بالإنترنت» في صفحة الطالب.
 * - مخفي عن الطلاب مؤقتًا لحد ما النظام يتظبط (منى 1/1/2027).
 */
export default function OfflineRequestButton({ userId }: { userId?: string } = {}) {
  const state = useOfflineStatus(userId);
  const en = useSiteLocale() === "en";

  if (!state || !state.enabled) return null;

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

  return (
    <a
      href={offlineRequestWhatsappHref(state)}
      target="_blank"
      rel="noopener noreferrer"
      onClick={() => {
        // في عرض الأدمن لصفحة الطالب ما بنسجلش طلب.
        if (!userId) recordOfflineRequest();
      }}
      className="inline-flex items-center gap-2 rounded-2xl bg-[#F7B548] px-5 py-3 text-sm font-black text-[#07152E] shadow-sm hover:brightness-95"
    >
      <MessageCircle className="h-4 w-4" /> {en ? "Request offline lectures" : "طلب تفعيل المحاضرات أوفلاين"}
    </a>
  );
}
