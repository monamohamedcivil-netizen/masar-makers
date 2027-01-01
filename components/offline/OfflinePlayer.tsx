"use client";

import { Maximize2, Minimize2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { useSiteLocale } from "@/lib/i18n/use-site-locale";
import { checkLicense, readChunk, touchLicense, videoAllowed, type OfflineStudent, type OfflineVideo } from "@/lib/offline/store";

/*
 * مشغّل المحاضرات المنزّلة (تجربة المشاهدة دون اتصال — منى 31/12/2026).
 * - بيشغّل المقاطع المتشفرة من الجهاز عن طريق hls.js (بيتحمل من jsdelivr ويتحفظ على الجهاز مع صفحة /offline).
 * - العلامة المتحركة (الاسم + الإيميل + كود الطالب) زي مشغّل المنصة.
 * - فوق العلامة المطبوعة جنب الشعار: مربع بنفس الشكل فيه كود الطالب الحقيقي بدل الكود المخفي.
 *   العلامة المطبوعة v2 (منى 1/1/2027): صورة بحجم الفيديو كله متمددة على الفيديو في Bunny، فمكانها معروف بالظبط.
 *   المربع أصغر وتحته على خط تحت الشعار، وبدايته مستخبية ورا الشعار (بنقص مكان الشعار من المربع فيبان الشعار المطبوع).
 */
const HLS_SRC = "https://cdn.jsdelivr.net/npm/hls.js@1/dist/hls.min.js";
const FAKE_HOST = "https://mmoff.local";

// مكان مربع العلامة المطبوعة v2 (نسبة مئوية من الفيديو) — من /home/claude/wm/make2.py.
const COVER = { left: 70.729, top: 87.315, width: 21.406, height: 5.37 };
// مكان الشعار بالنسبة للمربع (بيتقص من المربع علشان المربع يبان إنه طالع من ورا الشعار).
const COVER_LOGO_MASK = "radial-gradient(ellipse 28.345% 140.517% at 100.122% -25%, transparent 98.5%, #000 100%)";

const WATERMARK_POSITIONS = [
  "left-[6%] top-[10%]",
  "right-[24%] top-[18%]",
  "left-[30%] top-[46%]",
  "left-[8%] top-[62%]",
  "right-[30%] top-[64%]",
];

type HlsLike = {
  loadSource: (url: string) => void;
  attachMedia: (media: HTMLMediaElement) => void;
  destroy: () => void;
  on: (event: string, cb: (...args: unknown[]) => void) => void;
};

declare global {
  interface Window {
    Hls?: {
      new (config: Record<string, unknown>): HlsLike;
      isSupported: () => boolean;
      DefaultConfig: { loader: new (config: unknown) => Record<string, unknown> };
      Events: Record<string, string>;
    };
  }
}

function loadHls(): Promise<NonNullable<Window["Hls"]>> {
  if (window.Hls) return Promise.resolve(window.Hls);
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = HLS_SRC;
    script.async = true;
    script.onload = () => (window.Hls ? resolve(window.Hls) : reject(new Error("HLS_MISSING")));
    script.onerror = () => reject(new Error("HLS_LOAD_FAILED"));
    document.head.appendChild(script);
  });
}

function buildPlaylist(video: OfflineVideo) {
  const target = Math.ceil(Math.max(...video.durations, 1));
  const lines = ["#EXTM3U", "#EXT-X-VERSION:3", `#EXT-X-TARGETDURATION:${target}`, "#EXT-X-MEDIA-SEQUENCE:0", "#EXT-X-PLAYLIST-TYPE:VOD"];
  const breaks = new Set(video.repeatPositions.flatMap((position) => [position, position + 1]));
  video.durations.forEach((duration, position) => {
    if (breaks.has(position)) lines.push("#EXT-X-DISCONTINUITY");
    lines.push(`#EXTINF:${duration.toFixed(3)},`, `${FAKE_HOST}/${video.guid}/${position}.ts`);
  });
  lines.push("#EXT-X-ENDLIST");
  return lines.join("\n");
}

export default function OfflinePlayer({ video, student, onClose }: { video: OfflineVideo; student: OfflineStudent; onClose: () => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const [error, setError] = useState("");
  const [big, setBig] = useState(false);
  const [spot, setSpot] = useState(0);
  const bigRef = useRef(false);
  bigRef.current = big;
  const en = useSiteLocale() === "en";
  const enRef = useRef(en);
  enRef.current = en;
  const t = (ar: string, english: string) => (enRef.current ? english : ar);

  // العلامة المتحركة بتغيّر مكانها كل 17 ثانية.
  useEffect(() => {
    const timer = window.setInterval(() => setSpot((value) => (value + 1) % WATERMARK_POSITIONS.length), 17000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    let hls: HlsLike | null = null;
    let cancelled = false;
    const media = videoRef.current;
    if (!media) return;

    (async () => {
      const license = await checkLicense();
      if (!license.ok) {
        setError(
          license.reason === "clock"
            ? t("تاريخ الجهاز غير صحيح. اتصل بالإنترنت للتحقق.", "Your device date is incorrect. Connect to the internet to verify.")
            : t("انتهت صلاحية التنزيلات. اتصل بالإنترنت للتحقق من اشتراكك.", "Your downloads have expired. Connect to the internet to verify your subscription."),
        );
        return;
      }
      if (!videoAllowed(video, license.license)) {
        setError(t("هذه المحاضرة غير مفعّلة في اشتراكك الحالي.", "This lecture is not included in your current subscription."));
        return;
      }
      let Hls: NonNullable<Window["Hls"]>;
      try {
        Hls = await loadHls();
      } catch {
        setError(t("تعذّر تحميل مشغّل الفيديو. افتح الصفحة مرة واحدة وأنت متصل بالإنترنت.", "Could not load the video player. Open this page once while connected to the internet."));
        return;
      }
      if (cancelled) return;
      if (!Hls.isSupported()) {
        setError(t("هذا المتصفح لا يدعم التشغيل دون اتصال. استخدم Chrome أو Safari حديثًا.", "This browser does not support offline playback. Use a recent version of Chrome or Safari."));
        return;
      }

      const playlist = buildPlaylist(video);
      const Base = Hls.DefaultConfig.loader;
      class OfflineLoader extends Base {
        load(context: { url: string; responseType?: string }, config: unknown, callbacks: { onSuccess: (...a: unknown[]) => void; onError: (...a: unknown[]) => void }) {
          if (!context.url.startsWith(FAKE_HOST)) {
            (Base.prototype as unknown as { load: (...a: unknown[]) => void }).load.call(this, context, config, callbacks);
            return;
          }
          type Stats = { loading: { start: number; first: number; end: number }; parsing: { start: number; end: number }; buffering: { start: number; first: number; end: number }; loaded: number; total: number; aborted: boolean; retry: number; chunkCount: number; bwEstimate: number };
          const self = this as unknown as { stats?: Stats };
          // نسخ hls.js المختلفة: لو مفيش stats جاهزة نعملها بنفس شكلها.
          if (!self.stats || !self.stats.loading) {
            self.stats = {
              loading: { start: 0, first: 0, end: 0 },
              parsing: { start: 0, end: 0 },
              buffering: { start: 0, first: 0, end: 0 },
              loaded: 0,
              total: 0,
              aborted: false,
              retry: 0,
              chunkCount: 0,
              bwEstimate: 0,
            };
          }
          const stats = self.stats;
          const now = performance.now();
          stats.loading.start = now;
          const finish = (data: string | ArrayBuffer) => {
            const end = performance.now();
            stats.loading.first = end;
            stats.loading.end = end;
            const size = typeof data === "string" ? data.length : data.byteLength;
            stats.loaded = size;
            stats.total = size;
            callbacks.onSuccess({ url: context.url, data }, stats, context, null);
          };
          if (context.url.endsWith(".m3u8")) {
            // لازم الرد يبقى async زي التحميل العادي، وإلا hls.js بيقف (الفيديو بيفضل واقف على 0:00).
            window.setTimeout(() => finish(playlist), 0);
            return;
          }
          const position = Number(context.url.split("/").pop()?.replace(".ts", ""));
          readChunk(video.guid, position)
            .then(finish)
            .catch((error) => {
              console.error("OFFLINE CHUNK FAILED", position, error);
              callbacks.onError({ code: 404, text: "CHUNK_MISSING" }, context, null, stats);
            });
        }
      }

      hls = new Hls({ loader: OfflineLoader, enableWorker: true, maxBufferLength: 30 });
      // أي خطأ في التشغيل بيظهر في الكونسول، والخطأ اللي بيوقف التشغيل بيظهر للطالب كمان.
      hls.on(Hls.Events.ERROR, (_event: unknown, data: unknown) => {
        const info = data as { fatal?: boolean; type?: string; details?: string; error?: { message?: string } };
        console.error("OFFLINE PLAYER ERROR", info?.type, info?.details, info?.error?.message ?? "", data);
        if (info?.fatal) setError(`${t("تعذّر تشغيل المحاضرة", "Could not play the lecture")} (${info.details ?? info.type ?? "error"}).`);
      });
      // الترتيب اللي بتنصح بيه hls.js: نربط الفيديو الأول، وبعدها نحمّل القائمة.
      const activeHls = hls;
      activeHls.on(Hls.Events.MEDIA_ATTACHED, () => {
        if (!cancelled) activeHls.loadSource(`${FAKE_HOST}/${video.guid}/index.m3u8`);
      });
      activeHls.attachMedia(media);
    })();

    return () => {
      cancelled = true;
      hls?.destroy();
    };
  }, [video]);

  // مدة المشاهدة بتتحسب في الصلاحية (حتى لو ساعة الجهاز واقفة)، وبنقفل لو الصلاحية خلصت أثناء التشغيل.
  useEffect(() => {
    const media = videoRef.current;
    if (!media) return;
    let watched = 0;
    let last = 0;
    const onTime = () => {
      const now = performance.now();
      if (last && !media.paused) watched += Math.min(now - last, 5000);
      last = now;
      if (watched >= 30000) {
        const add = watched;
        watched = 0;
        touchLicense(add).then(checkLicense).then((state) => {
          if (!state.ok) {
            media.pause();
            setError(t("انتهت صلاحية التنزيلات. اتصل بالإنترنت للتحقق من اشتراكك.", "Your downloads have expired. Connect to the internet to verify your subscription."));
          }
        });
      }
    };
    const onPause = () => {
      last = 0;
    };
    media.addEventListener("timeupdate", onTime);
    media.addEventListener("pause", onPause);
    return () => {
      media.removeEventListener("timeupdate", onTime);
      media.removeEventListener("pause", onPause);
      if (watched > 0) void touchLicense(watched);
    };
  }, []);

  const toggleBig = async () => {
    const next = !big;
    setBig(next);
    try {
      if (next && frameRef.current?.requestFullscreen) await frameRef.current.requestFullscreen();
      else if (!next && document.fullscreenElement) await document.exitFullscreen();
    } catch {
      // الآيفون: بنكتفي بتكبير الصفحة.
    }
  };

  // زرار ملء الشاشة بتاع المشغّل نفسه (أو الضغط مرتين على الفيديو): بدل ما الفيديو لوحده يملا الشاشة
  // (وتختفي العلامات اللي فوقه)، بنملا الشاشة بالإطار كله بالعلامات — منى 1/1/2027.
  useEffect(() => {
    const media = videoRef.current;
    const onChange = () => {
      const current = document.fullscreenElement;
      if (media && current === media) {
        const wasBig = bigRef.current;
        void document.exitFullscreen().then(async () => {
          if (wasBig) {
            setBig(false);
            return;
          }
          setBig(true);
          try {
            await frameRef.current?.requestFullscreen();
          } catch {
            // من غير ملء شاشة حقيقي: الإطار بيكبر على الصفحة كلها.
          }
        });
        return;
      }
      if (!current && frameRef.current && !document.fullscreenElement) {
        // خرج من ملء الشاشة (Esc أو الزرار).
        if (bigRef.current && document.visibilityState === "visible") setBig(false);
      }
    };
    // الآيفون: ملء الشاشة بيفتح مشغّل Apple (من غير العلامات)، فبنقفله ونكبّر الإطار بدله.
    const onWebkitBegin = () => {
      (media as HTMLVideoElement & { webkitExitFullscreen?: () => void } | null)?.webkitExitFullscreen?.();
      setBig(true);
    };
    document.addEventListener("fullscreenchange", onChange);
    media?.addEventListener("webkitbeginfullscreen", onWebkitBegin);
    return () => {
      document.removeEventListener("fullscreenchange", onChange);
      media?.removeEventListener("webkitbeginfullscreen", onWebkitBegin);
    };
  }, []);

  return (
    <div
      ref={frameRef}
      className={big ? "fixed inset-0 z-[200] flex items-center justify-center bg-black" : "relative w-full"}
      onContextMenu={(event) => event.preventDefault()}
    >
      <div
        className="relative mx-auto overflow-hidden bg-black"
        style={{
          aspectRatio: "16 / 9",
          width: big ? "min(100vw, calc(100vh * 16 / 9))" : "100%",
          containerType: "inline-size",
        }}
      >
        <video
          ref={videoRef}
          className="absolute inset-0 h-full w-full"
          controls
          playsInline
          disablePictureInPicture
          controlsList="nodownload noremoteplayback"
        />

        {/* مربع الكود الحقيقي فوق الكود المخفي المطبوع (العلامة v2): غامق علشان الكلام المطبوع تحته ما يبانش */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute z-20 select-none border border-[#F7B548]/35 bg-[#07152E]/90"
          style={{
            left: `${COVER.left}%`,
            top: `${COVER.top}%`,
            width: `${COVER.width}%`,
            height: `${COVER.height}%`,
            borderRadius: "0.99cqw",
            WebkitMaskImage: COVER_LOGO_MASK,
            maskImage: COVER_LOGO_MASK,
          }}
        >
          <span
            dir={en ? "ltr" : "rtl"}
            className="absolute whitespace-nowrap font-bold leading-none text-white/85"
            style={{ right: "27.737%", top: "12%", fontSize: "0.885cqw" }}
          >
            {en ? "Registered & tracked copy" : "نسخة مسجلة باسم المشترك ومتتبَّعة"}
          </span>
          <span
            dir="ltr"
            className="absolute left-0 whitespace-nowrap text-center font-mono font-bold leading-none text-[#F7B548]/85"
            style={{ right: "25.061%", top: "60%", fontSize: "0.677cqw" }}
          >
            {student.code} • masarmakers.com
          </span>
        </div>

        {/* العلامة المتحركة */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute z-20 select-none rounded bg-black/10 px-[0.8cqw] py-[0.5cqw] text-white/30 transition-all duration-700 ${WATERMARK_POSITIONS[spot]}`}
          style={{ fontSize: "1.25cqw" }}
        >
          <p className="font-black">{student.name}</p>
          <p style={{ fontSize: "0.95cqw" }}>{student.email}</p>
          <p dir="ltr" style={{ fontSize: "1.05cqw" }}>{student.code}</p>
        </div>

        {error ? (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#07152E]/95 p-6 text-center text-sm font-bold leading-7 text-white">
            {error}
          </div>
        ) : null}

        <div className="absolute left-2 top-2 z-30 flex gap-2">
          <button type="button" onClick={toggleBig} className="rounded-lg bg-black/50 p-2 text-white hover:bg-black/70" aria-label={en ? "Enlarge" : "تكبير"}>
            {big ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </button>
          <button type="button" onClick={onClose} className="rounded-lg bg-black/50 p-2 text-white hover:bg-black/70" aria-label={en ? "Close" : "إغلاق"}>
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
