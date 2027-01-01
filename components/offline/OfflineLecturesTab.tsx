"use client";

import { CheckCircle2, Clock, Smartphone, WifiOff } from "lucide-react";
import { useEffect, useState } from "react";

import OfflineCenter from "@/components/offline/OfflineCenter";
import OfflineRequestButton from "@/components/offline/OfflineRequestButton";

/*
 * تبويب «المحاضرات دون اتصال بالإنترنت» جنب أسماء المسارات في «رحلاتي الاحترافية» (منى 1/1/2027):
 * - الطالب (اشتراكه مفعّل): بيشوف محاضراته وينزّلها ويشغّلها من التبويب نفسه (من غير صفحة منفصلة).
 * - من غير إنترنت: التطبيق بيفتح على طول على محاضراته المنزّلة (public/sw.js + /offline).
 * - عرض الأدمن لصفحة الطالب: قايمة محاضرات الطالب وحالة اشتراكه (للعرض بس).
 * - من غير اشتراك: زرار طلب التفعيل على الواتساب.
 */
type Item = { id: string; kind: "lesson" | "trial"; title: string; courseTitle: string; available: boolean };
type Catalog = {
  items: Item[];
  isAdmin?: boolean;
  subscription: { status: string; expiresAt: string | null; deviceKind: "mobile" | "desktop" | null } | null;
};

const KIND_LABEL = { mobile: "الهاتف", desktop: "الحاسوب" } as const;
const fmtDate = (value: string) =>
  new Intl.DateTimeFormat("ar-EG", { day: "numeric", month: "long", year: "numeric" }).format(new Date(value));

export default function OfflineLecturesTab({ userId }: { userId?: string } = {}) {
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    // userId: عرض الأدمن لصفحة الطالب (نفس اللي الطالب بيشوفه بالظبط).
    fetch(`/api/offline/catalog${userId ? `?userId=${encodeURIComponent(userId)}` : ""}`, { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .then((data: Catalog | null) => setCatalog(data))
      .catch(() => setCatalog(null))
      .finally(() => setLoaded(true));
  }, [userId]);

  if (!loaded) return <div className="h-32 animate-pulse rounded-3xl bg-slate-100" />;

  const sub = catalog?.subscription ?? null;
  const active = sub?.status === "active";
  const lessons = (catalog?.items ?? []).filter((item) => item.kind === "lesson");

  // الطالب نفسه (أو الأدمن وهو بيجرب على حسابه): التنزيل والتشغيل من التبويب مباشرة.
  if (!userId && (active || catalog?.isAdmin)) {
    return (
      <div dir="rtl" className="rounded-3xl border border-slate-200 bg-white p-5 text-[#07152E]">
        <h3 className="mb-4 flex items-center gap-2 text-lg font-black">
          <WifiOff className="h-5 w-5 text-[#A86A12]" /> المحاضرات دون اتصال بالإنترنت
        </h3>
        <OfflineCenter embedded />
      </div>
    );
  }

  return (
    <div dir="rtl" className="rounded-3xl border border-slate-200 bg-white p-5 text-[#07152E]">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 text-lg font-black">
            <WifiOff className="h-5 w-5 text-[#A86A12]" /> المحاضرات دون اتصال بالإنترنت
          </h3>
          <p className="mt-1 text-sm font-bold leading-7 text-slate-600">
            نزّل محاضراتك على جهازك وشاهدها في أي وقت دون الحاجة إلى الإنترنت.
          </p>
        </div>
        {active ? null : <OfflineRequestButton userId={userId} />}
      </div>

      {active ? (
        <>
          <div className="mt-4 flex flex-wrap gap-3 text-xs font-black">
            {sub?.expiresAt ? (
              <span className="flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-emerald-800">
                <Clock className="h-3.5 w-3.5" /> اشتراكك مفعّل حتى {fmtDate(sub.expiresAt)}
              </span>
            ) : null}
            {sub?.deviceKind ? (
              <span className="flex items-center gap-1 rounded-full bg-slate-100 px-3 py-1 text-slate-700">
                <Smartphone className="h-3.5 w-3.5" /> التنزيل على {KIND_LABEL[sub.deviceKind]}
              </span>
            ) : null}
          </div>
          <ul className="mt-4 divide-y divide-slate-100 rounded-2xl border border-slate-100">
            {lessons.map((lesson) => (
              <li key={lesson.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                <div>
                  <p className="text-sm font-black">{lesson.title}</p>
                  <p className="text-[11px] font-bold text-slate-500">{lesson.courseTitle}</p>
                </div>
                {lesson.available ? (
                  <span className="flex items-center gap-1 text-[11px] font-black text-emerald-700">
                    <CheckCircle2 className="h-3.5 w-3.5" /> متاحة للتنزيل
                  </span>
                ) : (
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-black text-slate-500">قريبًا</span>
                )}
              </li>
            ))}
            {lessons.length === 0 ? <li className="px-4 py-3 text-sm font-bold text-slate-400">لا توجد محاضرات مفعّلة.</li> : null}
          </ul>
        </>
      ) : sub?.status === "expired" ? (
        <p className="mt-4 rounded-2xl bg-amber-50 p-4 text-sm font-bold leading-7 text-amber-900">
          انتهت فترة الاشتراك، يُرجى تجديد الاشتراك.
        </p>
      ) : (
        <ul className="mt-4 space-y-1 text-sm font-bold leading-7 text-slate-600">
          <li>• اشتراك شهري: دورة كاملة (مستوى واحد) أو عشر محاضرات من دورات مختلفة.</li>
          <li>• التنزيل على جهاز واحد (هاتف أو حاسوب)، والمشاهدة عبر الإنترنت متاحة من أي جهاز.</li>
          <li>• اطلب التفعيل عبر الواتساب، وسنتواصل معك لإتمامه.</li>
        </ul>
      )}
    </div>
  );
}
