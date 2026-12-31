"use client";

import { CheckCircle2, Download, Lock, PlayCircle, RefreshCw, Smartphone, Trash2, WifiOff } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import OfflinePlayer from "@/components/offline/OfflinePlayer";
import {
  checkLicense,
  deleteVideo,
  deviceLabel,
  downloadVideo,
  getDeviceId,
  getLicense,
  listVideos,
  saveLicense,
  type LicenseState,
  type OfflineStudent,
  type OfflineVideo,
} from "@/lib/offline/store";

/*
 * صفحة «المشاهدة دون اتصال» (تجربة منى 31/12/2026 — لحساب الأدمن ومكتبة Masar Test بس).
 * بتشتغل من غير إنترنت: الصفحة نفسها محفوظة على الجهاز (public/sw.js) والمحاضرات متشفرة في IndexedDB.
 */
type CatalogVideo = { guid: string; title: string; length: number };

const fmtMinutes = (seconds: number) => `${Math.max(1, Math.round(seconds / 60))} دقيقة`;
const fmtMb = (bytes: number) => `${(bytes / (1024 * 1024)).toFixed(0)} ميجابايت`;
const fmtDate = (ms: number) =>
  new Intl.DateTimeFormat("ar-EG", { day: "numeric", month: "long", hour: "numeric", minute: "2-digit" }).format(new Date(ms));

export default function OfflineCenter() {
  const [online, setOnline] = useState(true);
  const [catalog, setCatalog] = useState<CatalogVideo[] | null>(null);
  const [downloads, setDownloads] = useState<OfflineVideo[]>([]);
  const [license, setLicense] = useState<LicenseState | null>(null);
  const [student, setStudent] = useState<OfflineStudent | null>(null);
  const [otherDevice, setOtherDevice] = useState(false);
  const [progress, setProgress] = useState<Record<string, number>>({});
  const [playing, setPlaying] = useState<OfflineVideo | null>(null);
  const [message, setMessage] = useState("");

  const refreshLocal = useCallback(async () => {
    setDownloads(await listVideos());
    const state = await checkLicense();
    setLicense(state);
    const saved = await getLicense();
    if (saved) setStudent(saved.student);
  }, []);

  const syncLicense = useCallback(
    async (rebind = false) => {
      try {
        const response = await fetch("/api/offline/license", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ deviceId: await getDeviceId(), deviceLabel: deviceLabel(), rebind }),
          cache: "no-store",
        });
        const data = (await response.json()) as { valid?: boolean; reason?: string; expiresAt?: number; serverTime?: number; student?: OfflineStudent };
        if (data.valid && data.expiresAt && data.serverTime && data.student) {
          await saveLicense({ expiresAt: data.expiresAt, serverTime: data.serverTime, student: data.student });
          setOtherDevice(false);
        } else if (data.reason === "OTHER_DEVICE") {
          setOtherDevice(true);
        } else if (data.reason === "FORBIDDEN") {
          setMessage("هذه الصفحة تجريبية ومتاحة لحساب الإدارة فقط حاليًا.");
        }
      } catch {
        // من غير إنترنت: بنكمل بالصلاحية المحفوظة.
      }
      await refreshLocal();
    },
    [refreshLocal],
  );

  useEffect(() => {
    // تسجيل ملف الخدمة علشان الصفحة والمحاضرات تفتح من غير إنترنت.
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    // طلب تخزين دائم علشان المتصفح ما يمسحش المحاضرات لوحده.
    navigator.storage?.persist?.().catch(() => undefined);

    const updateOnline = () => setOnline(navigator.onLine);
    updateOnline();
    window.addEventListener("online", updateOnline);
    window.addEventListener("offline", updateOnline);

    void refreshLocal();
    if (navigator.onLine) {
      void syncLicense();
      fetch("/api/offline/catalog", { cache: "no-store" })
        .then((response) => (response.ok ? response.json() : null))
        .then((data: { videos?: CatalogVideo[] } | null) => setCatalog(data?.videos ?? null))
        .catch(() => setCatalog(null));
    }
    return () => {
      window.removeEventListener("online", updateOnline);
      window.removeEventListener("offline", updateOnline);
    };
  }, [refreshLocal, syncLicense]);

  const startDownload = async (video: CatalogVideo) => {
    setMessage("");
    setProgress((value) => ({ ...value, [video.guid]: 0 }));
    try {
      const response = await fetch("/api/offline/download", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ guid: video.guid, deviceId: await getDeviceId(), deviceLabel: deviceLabel() }),
        cache: "no-store",
      });
      const plan = await response.json();
      if (response.status === 409) {
        setOtherDevice(true);
        throw new Error("OTHER_DEVICE");
      }
      if (!response.ok) throw new Error(plan?.error ?? "FAILED");
      await downloadVideo(plan, (done, total) => setProgress((value) => ({ ...value, [video.guid]: Math.round((done / total) * 100) })));
      await syncLicense();
    } catch (error) {
      if ((error as Error).message !== "OTHER_DEVICE") setMessage("تعذّر تنزيل المحاضرة. تأكد من الاتصال بالإنترنت وحاول مرة أخرى.");
    } finally {
      setProgress((value) => {
        const next = { ...value };
        delete next[video.guid];
        return next;
      });
      await refreshLocal();
    }
  };

  const remove = async (guid: string) => {
    await deleteVideo(guid);
    await refreshLocal();
  };

  const locked = license !== null && !license.ok && license.reason !== "none";

  return (
    <div dir="rtl" className="mx-auto max-w-4xl px-4 py-8 text-[#07152E]">
      <h1 className="text-2xl font-black">المشاهدة دون اتصال بالإنترنت</h1>
      <p className="mt-1 text-xs font-bold text-amber-700">نسخة تجريبية — مكتبة Masar Test</p>

      <div className="mt-5 rounded-2xl border border-[#F7B548]/50 bg-[#FFF8E7] p-4 text-sm font-bold leading-7">
        <p className="flex items-center gap-2">
          <Smartphone className="h-4 w-4 shrink-0" /> يتاح التنزيل على جهاز واحد فقط (هاتف أو حاسوب). أما المشاهدة عبر الإنترنت فتظل متاحة من أي جهاز.
        </p>
        <p className="mt-1">المحاضرات مخصصة للاستخدام الشخصي فقط، وهي محمية بأنظمة مرتبطة بحسابك.</p>
      </div>

      {!online ? (
        <p className="mt-4 flex items-center gap-2 rounded-xl bg-slate-100 p-3 text-sm font-bold">
          <WifiOff className="h-4 w-4" /> أنت غير متصل بالإنترنت، ويمكنك مشاهدة المحاضرات المنزّلة.
        </p>
      ) : null}

      {otherDevice ? (
        <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-bold text-red-800">
          حسابك مرتبط بجهاز آخر للتنزيل.
          <button type="button" onClick={() => syncLicense(true)} className="mr-2 underline">
            اجعل هذا الجهاز هو جهاز التنزيل (للتجربة)
          </button>
        </div>
      ) : null}

      {message ? <p className="mt-4 rounded-xl bg-red-50 p-3 text-sm font-bold text-red-700">{message}</p> : null}

      <div className="mt-4 flex flex-wrap items-center gap-3 text-sm font-bold">
        {license?.ok ? (
          <span className="flex items-center gap-1 text-emerald-700">
            <CheckCircle2 className="h-4 w-4" /> التنزيلات صالحة حتى {fmtDate(license.license.expiresAt)}
          </span>
        ) : locked ? (
          <span className="flex items-center gap-1 text-red-700">
            <Lock className="h-4 w-4" />
            {license?.reason === "clock" ? "تاريخ الجهاز غير صحيح، اتصل بالإنترنت للتحقق." : "انتهت صلاحية التنزيلات، اتصل بالإنترنت للتحقق."}
          </span>
        ) : null}
        {online ? (
          <button type="button" onClick={() => syncLicense()} className="flex items-center gap-1 rounded-lg border px-3 py-1.5 hover:bg-slate-50">
            <RefreshCw className="h-4 w-4" /> تحديث الصلاحية
          </button>
        ) : null}
      </div>

      {playing && student ? (
        <div className="mt-6">
          <OfflinePlayer video={playing} student={student} onClose={() => setPlaying(null)} />
        </div>
      ) : null}

      <section className="mt-8">
        <h2 className="text-lg font-black">المحاضرات المنزّلة</h2>
        {downloads.length === 0 ? <p className="mt-2 text-sm text-slate-500">لا توجد محاضرات منزّلة بعد.</p> : null}
        <ul className="mt-3 space-y-3">
          {downloads.map((video) => (
            <li key={video.guid} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4">
              <div>
                <p className="font-black">{video.title}</p>
                <p className="text-xs text-slate-500">
                  {video.complete ? fmtMb(video.bytes) : "التنزيل غير مكتمل"} · {fmtDate(video.downloadedAt)}
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={!video.complete || locked || !student}
                  onClick={() => setPlaying(video)}
                  className="flex items-center gap-1 rounded-xl bg-[#07152E] px-4 py-2 text-sm font-black text-[#F7B548] disabled:opacity-40"
                >
                  {locked ? <Lock className="h-4 w-4" /> : <PlayCircle className="h-4 w-4" />} تشغيل
                </button>
                <button type="button" onClick={() => remove(video.guid)} className="rounded-xl border px-3 py-2 text-red-600" aria-label="حذف">
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      </section>

      {online && catalog ? (
        <section className="mt-8">
          <h2 className="text-lg font-black">محاضرات متاحة للتنزيل</h2>
          <ul className="mt-3 space-y-3">
            {catalog.map((video) => {
              const done = downloads.some((item) => item.guid === video.guid && item.complete);
              const pct = progress[video.guid];
              return (
                <li key={video.guid} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4">
                  <div>
                    <p className="font-black">{video.title}</p>
                    <p className="text-xs text-slate-500">{fmtMinutes(video.length)}</p>
                  </div>
                  {pct !== undefined ? (
                    <span className="text-sm font-black text-[#07152E]">جارٍ التنزيل {pct}%</span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => startDownload(video)}
                      disabled={otherDevice}
                      className="flex items-center gap-1 rounded-xl bg-[#F7B548] px-4 py-2 text-sm font-black text-[#07152E] disabled:opacity-40"
                    >
                      <Download className="h-4 w-4" /> {done ? "إعادة التنزيل" : "تنزيل"}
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
