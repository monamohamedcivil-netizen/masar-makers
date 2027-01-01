"use client";

import Link from "next/link";
import { CheckCircle2, Clock, Download, Lock, PlayCircle, RefreshCw, Smartphone, Trash2, WifiOff } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import OfflinePlayer from "@/components/offline/OfflinePlayer";
import { useSiteLocale } from "@/lib/i18n/use-site-locale";
import {
  checkLicense,
  deleteVideo,
  deviceKind,
  deviceLabel,
  downloadVideo,
  getDeviceId,
  getLicense,
  listVideos,
  saveLicense,
  videoAllowed,
  type LicenseState,
  type OfflineLicense,
  type OfflineStudent,
  type OfflineVideo,
} from "@/lib/offline/store";

/*
 * صفحة «المشاهدة دون اتصال» (منى 31/12/2026).
 * - الطالب: محاضرات اشتراكه الحالي (كورس كامل أو محاضرات مختارة)، على جهاز واحد من النوع المحدد.
 * - الأدمن: كمان فيديوهات مكتبة التجربة.
 * بتشتغل من غير إنترنت: الصفحة نفسها محفوظة على الجهاز (public/sw.js) والمحاضرات متشفرة في IndexedDB.
 */
type CatalogItem = { id: string; kind: "lesson" | "trial"; title: string; courseTitle: string; length: number | null; available: boolean };
type Catalog = {
  items: CatalogItem[];
  subscription: { status: string; expiresAt: string | null; deviceKind: "mobile" | "desktop" | null } | null;
  isAdmin: boolean;
};

const KIND_LABEL = { ar: { mobile: "الهاتف", desktop: "الحاسوب" }, en: { mobile: "phone", desktop: "computer" } } as const;
const fmtMb = (bytes: number, en: boolean) => `${(bytes / (1024 * 1024)).toFixed(0)} ${en ? "MB" : "ميجابايت"}`;
const fmtDate = (ms: number | string, en: boolean) =>
  new Intl.DateTimeFormat(en ? "en-GB" : "ar-EG", { day: "numeric", month: "long", hour: "numeric", minute: "2-digit" }).format(new Date(ms));

/*
 * embedded: جوه تبويب «المحاضرات دون اتصال بالإنترنت» في صفحة الطالب (من غير عنوان الصفحة ورابط الرجوع).
 * غير كده: شاشة التطبيق لما يتفتح من غير إنترنت (/offline) — الطالب مش محتاج يفتحها بنفسه.
 */
export default function OfflineCenter({ embedded = false }: { embedded?: boolean } = {}) {
  const [warm, setWarm] = useState(false);
  // اللغة من اختيار الموقع (عربي / English) — منى 1/1/2027. بتتقري من الجهاز فبتشتغل من غير إنترنت كمان.
  const en = useSiteLocale() === "en";
  const t = (ar: string, english: string) => (en ? english : ar);
  const kindLabel = (kind: "mobile" | "desktop" | null, fallbackAr: string, fallbackEn: string) =>
    kind ? KIND_LABEL[en ? "en" : "ar"][kind] : t(fallbackAr, fallbackEn);
  const [online, setOnline] = useState(true);
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [downloads, setDownloads] = useState<OfflineVideo[]>([]);
  const [licenseState, setLicenseState] = useState<LicenseState | null>(null);
  const [license, setLicense] = useState<OfflineLicense | null>(null);
  const [notice, setNotice] = useState<"" | "OTHER_DEVICE" | "WRONG_KIND" | "NO_SUBSCRIPTION" | "EXPIRED" | "UNAUTHENTICATED">("");
  const [requiredKind, setRequiredKind] = useState<"mobile" | "desktop" | null>(null);
  const [progress, setProgress] = useState<Record<string, number>>({});
  const [playing, setPlaying] = useState<OfflineVideo | null>(null);
  const [message, setMessage] = useState("");

  const refreshLocal = useCallback(async () => {
    setDownloads(await listVideos());
    setLicenseState(await checkLicense());
    setLicense((await getLicense()) ?? null);
  }, []);

  const syncLicense = useCallback(
    async (rebind = false) => {
      try {
        const response = await fetch("/api/offline/license", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ deviceId: await getDeviceId(), deviceLabel: deviceLabel(), deviceKind: deviceKind(), rebind }),
          cache: "no-store",
        });
        const data = (await response.json()) as {
          valid?: boolean;
          reason?: string;
          expiresAt?: number;
          serverTime?: number;
          allowedLessonIds?: string[] | null;
          deviceKind?: "mobile" | "desktop";
          student?: OfflineStudent;
        };
        if (data.valid && data.expiresAt && data.serverTime && data.student) {
          await saveLicense({
            expiresAt: data.expiresAt,
            serverTime: data.serverTime,
            student: data.student,
            allowedLessonIds: data.allowedLessonIds ?? null,
          });
          setNotice("");
        } else if (data.reason) {
          setNotice(data.reason as typeof notice);
          if (data.deviceKind) setRequiredKind(data.deviceKind);
          // الاشتراك خلص أو اتوقف: نقفل الصلاحية المحفوظة (المحاضرات بتفضل على الجهاز).
          if (["NO_SUBSCRIPTION", "EXPIRED"].includes(data.reason)) {
            const saved = await getLicense();
            if (saved) await saveLicense({ ...saved, expiresAt: Math.min(saved.expiresAt, Date.now() - 1000) });
          }
        }
      } catch {
        // من غير إنترنت: بنكمل بالصلاحية المحفوظة.
      }
      await refreshLocal();
    },
    [refreshLocal],
  );

  useEffect(() => {
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    navigator.storage?.persist?.().catch(() => undefined);

    const updateOnline = () => setOnline(navigator.onLine);
    updateOnline();
    window.addEventListener("online", updateOnline);
    window.addEventListener("offline", updateOnline);

    void refreshLocal();
    // نسخة «تسخين» جوه إطار مخفي: بتحفظ الشاشة بس، من غير ما تكلم السيرفر.
    if (new URLSearchParams(window.location.search).get("warm") === "1") {
      return () => {
        window.removeEventListener("online", updateOnline);
        window.removeEventListener("offline", updateOnline);
      };
    }
    // من التبويب: بنحمّل شاشة الأوفلاين مرة في إطار مخفي علشان تتحفظ على الجهاز،
    // فلما التطبيق يتفتح من غير إنترنت يفتح عليها على طول.
    if (embedded && navigator.onLine) window.setTimeout(() => setWarm(true), 3000);
    if (navigator.onLine) {
      void syncLicense();
      fetch("/api/offline/catalog", { cache: "no-store" })
        .then((response) => {
          if (response.status === 401) setNotice("UNAUTHENTICATED");
          return response.ok ? response.json() : null;
        })
        .then((data: Catalog | null) => setCatalog(data))
        .catch(() => setCatalog(null));
    }
    return () => {
      window.removeEventListener("online", updateOnline);
      window.removeEventListener("offline", updateOnline);
    };
  }, [refreshLocal, syncLicense, embedded]);

  const startDownload = async (item: CatalogItem) => {
    setMessage("");
    setProgress((value) => ({ ...value, [item.id]: 0 }));
    try {
      const response = await fetch("/api/offline/download", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: item.id, kind: item.kind, deviceId: await getDeviceId(), deviceLabel: deviceLabel(), deviceKind: deviceKind() }),
        cache: "no-store",
      });
      const plan = await response.json();
      if (!response.ok) {
        if (["OTHER_DEVICE", "WRONG_KIND"].includes(plan?.error)) {
          setNotice(plan.error);
          if (plan.deviceKind) setRequiredKind(plan.deviceKind);
        }
        throw new Error(plan?.error ?? "FAILED");
      }
      await downloadVideo(plan, (done, total) => setProgress((value) => ({ ...value, [item.id]: Math.round((done / total) * 100) })));
      await syncLicense();
    } catch (error) {
      const code = (error as Error).message;
      if (!["OTHER_DEVICE", "WRONG_KIND"].includes(code)) {
        setMessage(
          code === "NOT_AVAILABLE_YET"
            ? t("هذه المحاضرة غير متاحة للتنزيل بعد.", "This lecture is not available for download yet.")
            : t("تعذّر تنزيل المحاضرة. تأكد من الاتصال بالإنترنت وحاول مرة أخرى.", "Could not download the lecture. Check your internet connection and try again."),
        );
      }
    } finally {
      setProgress((value) => {
        const next = { ...value };
        delete next[item.id];
        return next;
      });
      await refreshLocal();
    }
  };

  const remove = async (guid: string) => {
    await deleteVideo(guid);
    await refreshLocal();
  };

  const locked = licenseState !== null && !licenseState.ok && licenseState.reason !== "none";
  const sub = catalog?.subscription ?? null;
  const subActive = sub?.status === "active";

  return (
    <div dir={en ? "ltr" : "rtl"} className={embedded ? "text-[#07152E]" : "mx-auto max-w-4xl px-4 py-8 text-[#07152E]"}>
      {!embedded ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-black">{t("المحاضرات دون اتصال بالإنترنت", "Offline lectures")}</h1>
          {online ? (
            <Link href="/dashboard" className="text-sm font-bold text-[#A86A12] hover:underline">
              {t("العودة إلى صفحتي", "Back to my page")}
            </Link>
          ) : null}
        </div>
      ) : null}
      {warm ? (
        <iframe src="/offline?warm=1" title="offline-warmup" aria-hidden="true" tabIndex={-1} className="hidden" />
      ) : null}

      <div className={`${embedded ? "" : "mt-5 "}rounded-2xl border border-[#F7B548]/50 bg-[#FFF8E7] p-4 text-sm font-bold leading-7`}>
        <p className="flex items-center gap-2">
          <Smartphone className="h-4 w-4 shrink-0" />{" "}
          {t("يتاح التنزيل على جهاز واحد فقط (هاتف أو حاسوب). أما المشاهدة عبر الإنترنت فتظل متاحة من أي جهاز.", "Downloads are available on one device only (phone or computer). Online viewing stays available on any device.")}
        </p>
        <p className="mt-1">{t("المحاضرات مخصصة للاستخدام الشخصي فقط، وهي محمية بأنظمة مرتبطة بحسابك.", "Lectures are for personal use only and are protected by systems linked to your account.")}</p>
        <p className="mt-1">{t("يُرجى فتح التطبيق مع الاتصال بالإنترنت مرة كل 7 أيام على الأقل للتحقق من صلاحية اشتراكك.", "Please open the app while connected to the internet at least once every 7 days to verify your subscription.")}</p>
        <p className="mt-1">{t("بدون إنترنت: افتح تطبيق Masar Makers من شاشة جهازك، وستظهر لك محاضراتك المنزّلة مباشرة.", "Without internet: open the Masar Makers app from your home screen, and your downloaded lectures will appear right away.")}</p>
      </div>

      {!online ? (
        <p className="mt-4 flex items-center gap-2 rounded-xl bg-slate-100 p-3 text-sm font-bold">
          <WifiOff className="h-4 w-4" /> {t("أنت غير متصل بالإنترنت، ويمكنك مشاهدة المحاضرات المنزّلة.", "You are offline. You can watch your downloaded lectures.")}
        </p>
      ) : null}

      {notice === "UNAUTHENTICATED" ? (
        <p className="mt-4 rounded-xl bg-slate-100 p-4 text-sm font-bold">
          {t("سجّل دخولك أولًا.", "Please sign in first.")}{" "}
          <Link href="/login?next=/offline" className="text-[#A86A12] underline">
            {t("تسجيل الدخول", "Sign in")}
          </Link>
        </p>
      ) : null}
      {notice === "NO_SUBSCRIPTION" ? (
        <p className="mt-4 rounded-xl bg-slate-100 p-4 text-sm font-bold">
          {t(
            "لا يوجد اشتراك مفعّل في خدمة المشاهدة دون اتصال. يمكنك طلب التفعيل من صفحتك على المنصة.",
            "You have no active offline viewing subscription. You can request activation from your page on the platform.",
          )}
        </p>
      ) : null}
      {notice === "EXPIRED" ? (
        <p className="mt-4 rounded-xl bg-red-50 p-4 text-sm font-bold text-red-800">
          {t("انتهت فترة الاشتراك، يُرجى تجديد الاشتراك.", "Your subscription has ended. Please renew your subscription.")}
        </p>
      ) : null}
      {notice === "WRONG_KIND" ? (
        <p className="mt-4 rounded-xl bg-red-50 p-4 text-sm font-bold text-red-800">
          {en
            ? `Your subscription allows downloads on a ${kindLabel(requiredKind, "", "different device")}. Open this page on your ${kindLabel(requiredKind, "", "allowed device")} to download and watch.`
            : `اشتراكك مفعّل للتنزيل على ${kindLabel(requiredKind, "جهاز آخر", "")}. افتح هذه الصفحة من ${kindLabel(requiredKind, "الجهاز المسموح", "")} للتنزيل والمشاهدة.`}
        </p>
      ) : null}
      {notice === "OTHER_DEVICE" ? (
        <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-bold text-red-800">
          {t(
            "حسابك مرتبط بجهاز آخر للتنزيل. إذا غيّرت جهازك، تواصل معنا لإلغاء ربط الجهاز القديم.",
            "Your account is linked to another device for downloads. If you changed your device, contact us to unlink the old one.",
          )}
          {catalog?.isAdmin ? (
            <button type="button" onClick={() => syncLicense(true)} className="mr-2 underline">
              {t("اجعل هذا الجهاز هو جهاز التنزيل (للإدارة)", "Make this the download device (admin)")}
            </button>
          ) : null}
        </div>
      ) : null}

      {message ? <p className="mt-4 rounded-xl bg-red-50 p-3 text-sm font-bold text-red-700">{message}</p> : null}

      <div className="mt-4 flex flex-wrap items-center gap-3 text-sm font-bold">
        {subActive && sub?.expiresAt ? (
          <span className="flex items-center gap-1 text-slate-700">
            <Clock className="h-4 w-4" /> {t("اشتراكك مفعّل حتى", "Subscription active until")} {fmtDate(sub.expiresAt, en)}
          </span>
        ) : null}
        {licenseState?.ok ? (
          <span className="flex items-center gap-1 text-emerald-700">
            <CheckCircle2 className="h-4 w-4" /> {t("التنزيلات صالحة حتى", "Downloads valid until")} {fmtDate(licenseState.license.expiresAt, en)}
          </span>
        ) : locked ? (
          <span className="flex items-center gap-1 text-red-700">
            <Lock className="h-4 w-4" />
            {licenseState?.reason === "clock"
              ? t("تاريخ الجهاز غير صحيح، اتصل بالإنترنت للتحقق.", "Your device date is incorrect. Connect to the internet to verify.")
              : t("اتصل بالإنترنت للتحقق من صلاحية اشتراكك.", "Connect to the internet to verify your subscription.")}
          </span>
        ) : null}
        {online ? (
          <button type="button" onClick={() => syncLicense()} className="flex items-center gap-1 rounded-lg border px-3 py-1.5 hover:bg-slate-50">
            <RefreshCw className="h-4 w-4" /> {t("تحديث الصلاحية", "Refresh access")}
          </button>
        ) : null}
      </div>

      {playing && license ? (
        <div className="mt-6">
          <OfflinePlayer video={playing} student={license.student} onClose={() => setPlaying(null)} />
        </div>
      ) : null}

      <section className="mt-8">
        <h2 className="text-lg font-black">{t("المحاضرات المنزّلة", "Downloaded lectures")}</h2>
        {downloads.length === 0 ? <p className="mt-2 text-sm text-slate-500">{t("لا توجد محاضرات منزّلة بعد.", "No downloaded lectures yet.")}</p> : null}
        <ul className="mt-3 space-y-3">
          {downloads.map((video) => {
            const allowed = videoAllowed(video, license);
            const canPlay = video.complete && !locked && !!license && allowed;
            return (
              <li key={video.guid} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4">
                <div>
                  <p className="font-black">{video.title}</p>
                  <p className="text-xs text-slate-500">
                    {video.courseTitle ? `${video.courseTitle} · ` : ""}
                    {video.complete ? fmtMb(video.bytes, en) : t("التنزيل غير مكتمل", "Download incomplete")}
                    {license && !allowed ? ` · ${t("غير مفعّلة في اشتراكك الحالي", "not included in your current subscription")}` : ""}
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={!canPlay}
                    onClick={() => setPlaying(video)}
                    className="flex items-center gap-1 rounded-xl bg-[#07152E] px-4 py-2 text-sm font-black text-[#F7B548] disabled:opacity-40"
                  >
                    {canPlay ? <PlayCircle className="h-4 w-4" /> : <Lock className="h-4 w-4" />} {t("تشغيل", "Play")}
                  </button>
                  <button type="button" onClick={() => remove(video.guid)} className="rounded-xl border px-3 py-2 text-red-600" aria-label={t("حذف", "Delete")}>
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      {online && catalog && catalog.items.length ? (
        <section className="mt-8">
          <h2 className="text-lg font-black">{t("محاضرات متاحة للتنزيل", "Lectures available to download")}</h2>
          <ul className="mt-3 space-y-3">
            {catalog.items.map((item) => {
              const done = downloads.some((video) => video.guid === item.id && video.complete);
              const pct = progress[item.id];
              return (
                <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4">
                  <div>
                    <p className="font-black">{item.title}</p>
                    <p className="text-xs text-slate-500">{item.courseTitle}</p>
                  </div>
                  {!item.available ? (
                    <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-black text-slate-500">{t("قريبًا", "Coming soon")}</span>
                  ) : pct !== undefined ? (
                    <span className="text-sm font-black text-[#07152E]">{t("جارٍ التنزيل", "Downloading")} {pct}%</span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => startDownload(item)}
                      disabled={notice === "OTHER_DEVICE" || notice === "WRONG_KIND"}
                      className="flex items-center gap-1 rounded-xl bg-[#F7B548] px-4 py-2 text-sm font-black text-[#07152E] disabled:opacity-40"
                    >
                      <Download className="h-4 w-4" /> {done ? t("إعادة التنزيل", "Download again") : t("تنزيل", "Download")}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
