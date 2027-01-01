"use client";

import { CheckCircle2, Clock, Smartphone, WifiOff } from "lucide-react";
import { useEffect, useState } from "react";

import OfflineCenter from "@/components/offline/OfflineCenter";
import OfflineRequestButton from "@/components/offline/OfflineRequestButton";
import { useSiteLocale } from "@/lib/i18n/use-site-locale";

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

const KIND_LABEL = { ar: { mobile: "الهاتف", desktop: "الحاسوب" }, en: { mobile: "phone", desktop: "computer" } } as const;
const fmtDate = (value: string, en: boolean) =>
  new Intl.DateTimeFormat(en ? "en-GB" : "ar-EG", { day: "numeric", month: "long", year: "numeric" }).format(new Date(value));

export default function OfflineLecturesTab({ userId }: { userId?: string } = {}) {
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [loaded, setLoaded] = useState(false);
  // اللغة من اختيار الموقع (عربي / English) — منى 1/1/2027.
  const en = useSiteLocale() === "en";
  const t = (ar: string, english: string) => (en ? english : ar);
  const dir = en ? "ltr" : "rtl";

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
      <div dir={dir} className="rounded-3xl border border-slate-200 bg-white p-5 text-[#07152E]">
        <h3 className="mb-4 flex items-center gap-2 text-lg font-black">
          <WifiOff className="h-5 w-5 text-[#A86A12]" /> {t("المحاضرات دون اتصال بالإنترنت", "Offline lectures")}
        </h3>
        <OfflineCenter embedded />
      </div>
    );
  }

  return (
    <div dir={dir} className="rounded-3xl border border-slate-200 bg-white p-5 text-[#07152E]">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 text-lg font-black">
            <WifiOff className="h-5 w-5 text-[#A86A12]" /> {t("المحاضرات دون اتصال بالإنترنت", "Offline lectures")}
          </h3>
          <p className="mt-1 text-sm font-bold leading-7 text-slate-600">
            {t("نزّل محاضراتك على جهازك وشاهدها في أي وقت دون الحاجة إلى الإنترنت.", "Download your lectures to your device and watch them anytime without internet.")}
          </p>
        </div>
        {active ? null : <OfflineRequestButton userId={userId} />}
      </div>

      {active ? (
        <>
          <div className="mt-4 flex flex-wrap gap-3 text-xs font-black">
            {sub?.expiresAt ? (
              <span className="flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-emerald-800">
                <Clock className="h-3.5 w-3.5" /> {t("اشتراكك مفعّل حتى", "Subscription active until")} {fmtDate(sub.expiresAt, en)}
              </span>
            ) : null}
            {sub?.deviceKind ? (
              <span className="flex items-center gap-1 rounded-full bg-slate-100 px-3 py-1 text-slate-700">
                <Smartphone className="h-3.5 w-3.5" /> {t("التنزيل على", "Downloads on")} {KIND_LABEL[en ? "en" : "ar"][sub.deviceKind]}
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
                    <CheckCircle2 className="h-3.5 w-3.5" /> {t("متاحة للتنزيل", "Available to download")}
                  </span>
                ) : (
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-black text-slate-500">{t("قريبًا", "Coming soon")}</span>
                )}
              </li>
            ))}
            {lessons.length === 0 ? <li className="px-4 py-3 text-sm font-bold text-slate-400">{t("لا توجد محاضرات مفعّلة.", "No lectures activated.")}</li> : null}
          </ul>
        </>
      ) : sub?.status === "expired" ? (
        <p className="mt-4 rounded-2xl bg-amber-50 p-4 text-sm font-bold leading-7 text-amber-900">
          {t("انتهت فترة الاشتراك، يُرجى تجديد الاشتراك.", "Your subscription has ended. Please renew your subscription.")}
        </p>
      ) : (
        <ul className="mt-4 space-y-1 text-sm font-bold leading-7 text-slate-600">
          <li>• {t("اشتراك شهري: دورة كاملة (مستوى واحد) أو عشر محاضرات من دورات مختلفة.", "Monthly subscription: a full course (one level) or ten lectures from different courses.")}</li>
          <li>• {t("التنزيل على جهاز واحد (هاتف أو حاسوب)، والمشاهدة عبر الإنترنت متاحة من أي جهاز.", "Downloads on one device (phone or computer); online viewing stays available on any device.")}</li>
          <li>• {t("اطلب التفعيل عبر الواتساب، وسنتواصل معك لإتمامه.", "Request activation via WhatsApp, and we will contact you to complete it.")}</li>
        </ul>
      )}
    </div>
  );
}
