"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, X } from "lucide-react";

import GratitudeStage from "@/components/gratitude/GratitudeStage";
import type { GratitudeView } from "@/lib/gratitude/types";

import type { PopupOffer } from "./useOffers";
import ImageZoomViewer from "./ImageZoomViewer";

type Locale = "ar" | "en";

const TEXT = {
  ar: {
    title: "العروض الحالية",
    close: "إغلاق",
    of: "من",
    prev: "العرض السابق",
    next: "العرض التالي",
    enlarge: "اضغط على الصورة لتكبيرها",
    zoomIn: "تكبير",
    zoomOut: "تصغير",
    reset: "الحجم الأصلي",
    zoomHint: "كبّر بإصبعين أو بعجلة الماوس، أو اضغط مرتين",
  },
  en: {
    title: "Current offers",
    close: "Close",
    of: "of",
    prev: "Previous offer",
    next: "Next offer",
    enlarge: "Tap the image to enlarge",
    zoomIn: "Zoom in",
    zoomOut: "Zoom out",
    reset: "Reset",
    zoomHint: "Pinch, use the mouse wheel, or double-tap to zoom",
  },
} as const;

/** يفتح وجهة الزر: واتساب في تبويب جديد، وصفحات المنصة في نفس النافذة. */
function go(href: string) {
  if (!href || href === "#") return;
  if (/^https?:\/\//i.test(href) && !href.startsWith(window.location.origin)) {
    window.open(href, "_blank", "noopener,noreferrer");
    return;
  }
  window.location.assign(href);
}

/*
 * شاشة العروض: صفحات متتالية ورا بعض. العرض الأمامي كامل وواضح، وما خلفه أصغر وخافت.
 * الضغط على عرض خلفي يقدّمه بنعومة ويرجع الأمامي للخلف.
 */
export default function OffersModal({
  offers,
  gratitude = null,
  open,
  onClose,
  locale,
}: {
  offers: PopupOffer[];
  /** جوائز الامتنان: تظهر كتبويب أول في نفس الشاشة. */
  gratitude?: GratitudeView | null;
  open: boolean;
  onClose: () => void;
  locale: Locale;
}) {
  const [front, setFront] = useState(0);
  const [mounted, setMounted] = useState(false);
  // الصورة المفتوحة بملء الشاشة (تكبير وتحريك).
  const [zoomed, setZoomed] = useState<PopupOffer | null>(null);
  const text = TEXT[locale];
  const rtl = locale === "ar";
  const count = offers.length;
  // التبويب الظاهر: جوائز الامتنان أولًا لو موجودة.
  const [view, setView] = useState<"gratitude" | "offers">(gratitude ? "gratitude" : "offers");

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (open) {
      setFront(0);
      setView(gratitude ? "gratitude" : "offers");
    }
    if (!open) setZoomed(null);
  }, [open, gratitude]);

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (zoomed) return; // العارض المكبَّر يتعامل مع لوحة المفاتيح
      if (event.key === "Escape") onClose();
      if (count === 0) return;
      if (event.key === "ArrowRight") setFront((f) => (f + (rtl ? count - 1 : 1)) % count);
      if (event.key === "ArrowLeft") setFront((f) => (f + (rtl ? 1 : count - 1)) % count);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose, count, rtl, zoomed]);

  if (!mounted || !open || (count === 0 && !gratitude)) return null;

  const showGratitude = !!gratitude && (view === "gratitude" || count === 0);
  const current = offers[front] ?? offers[0];
  const buttonText = current
    ? locale === "en"
      ? current.popup.buttonTextEn || current.popup.buttonText
      : current.popup.buttonText
    : "";

  return createPortal(
    <div
      dir={rtl ? "rtl" : "ltr"}
      role="dialog"
      aria-modal="true"
      aria-label={text.title}
      className="fixed inset-0 z-[400] flex items-center justify-center overflow-hidden bg-[#07152E]/80 p-3 backdrop-blur-sm sm:p-6"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="relative flex w-full max-w-[1400px] flex-col items-center">
        <button
          type="button"
          onClick={onClose}
          aria-label={text.close}
          className="fixed right-4 top-4 z-[200] flex h-10 w-10 cursor-pointer items-center justify-center rounded-full bg-white text-[#07152E] shadow-lg transition hover:bg-[#F7B548]"
        >
          <X size={18} />
        </button>

        {gratitude && count > 0 ? (
          <div className="mb-4 flex gap-2 rounded-full bg-white/10 p-1">
            <button
              type="button"
              onClick={() => setView("gratitude")}
              className={`cursor-pointer rounded-full px-4 py-1.5 text-[13px] font-black transition ${
                showGratitude ? "bg-[#F7B548] text-[#07152E]" : "text-white hover:bg-white/10"
              }`}
            >
              🏅 {locale === "en" ? "Gratitude awards" : "جوائز الامتنان"}
            </button>
            <button
              type="button"
              onClick={() => setView("offers")}
              className={`cursor-pointer rounded-full px-4 py-1.5 text-[13px] font-black transition ${
                !showGratitude ? "bg-[#F7B548] text-[#07152E]" : "text-white hover:bg-white/10"
              }`}
            >
              🎁 {text.title} ({count})
            </button>
          </div>
        ) : null}

        {showGratitude && gratitude ? (
          <div className="max-h-[calc(100dvh-120px)] w-full overflow-y-auto overscroll-contain">
            <GratitudeStage view={gratitude} />
          </div>
        ) : current ? (
        <>
        <p className="mb-3 text-sm font-black text-white/90">
          🎁 {text.title} · {front + 1} {text.of} {count}
        </p>

        {/* الصفحات المتتالية: كل العروض ظاهرة ورا بعض على الجانبين */}
        <div className="relative h-[min(62vh,520px)] w-full">
          {offers.map((offer, index) => {
            // المسافة الدائرية من العرض الأمامي: 0 = الأمامي، سالب/موجب = على الجانبين.
            let d = (index - front + count) % count;
            if (d > count / 2) d -= count;
            const level = Math.abs(d);
            const isFront = level === 0;
            const dir = rtl ? -Math.sign(d) : Math.sign(d);
            // أول عرض خلفي يبعد 56% من عرض الصورة، وكل مستوى بعده 15% إضافية.
            const shift = isFront ? 0 : dir * (56 + (level - 1) * 15);
            const scale = isFront ? 1 : 0.84 * Math.pow(0.93, level - 1);
            const style: React.CSSProperties = {
              transform: `translateX(calc(-50% + ${shift}%)) scale(${scale})`,
              opacity: isFront ? 1 : Math.max(0.3, 0.85 - (level - 1) * 0.12),
              filter: isFront ? "none" : `grayscale(1) brightness(${Math.max(0.4, 0.66 - (level - 1) * 0.07)})`,
              zIndex: 100 - level,
            };

            return (
              <div
                key={offer.id}
                role="button"
                tabIndex={0}
                aria-label={isFront ? text.enlarge : offer.title}
                onClick={() => (isFront ? setZoomed(offer) : setFront(index))}
                onKeyDown={(event) => event.key === "Enter" && (isFront ? setZoomed(offer) : setFront(index))}
                style={style}
                className={`absolute left-1/2 top-0 h-full w-[min(78vw,440px)] overflow-hidden rounded-[22px] bg-white shadow-[0_24px_70px_rgba(0,0,0,0.5)] transition-all duration-700 ease-out ${
                  isFront ? "cursor-zoom-in" : "cursor-pointer"
                }`}
              >
                <img
                  src={offer.popup.imageUrl}
                  alt={locale === "en" ? offer.titleEn || offer.title : offer.title}
                  className="h-full w-full object-contain"
                  draggable={false}
                />
                {isFront ? (
                  <span className="pointer-events-none absolute bottom-2 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-[#07152E]/75 px-3 py-1 text-[11px] font-bold text-white">
                    🔍 {text.enlarge}
                  </span>
                ) : null}
              </div>
            );
          })}
        </div>

        {/* زر الاستفادة + التنقل */}
        <div className="mt-4 flex w-full items-center justify-center gap-3">
          {count > 1 ? (
            <button
              type="button"
              aria-label={text.prev}
              onClick={() => setFront((f) => (f + count - 1) % count)}
              className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full bg-white/15 text-white transition hover:bg-white/30"
            >
              {rtl ? <ChevronRight size={20} /> : <ChevronLeft size={20} />}
            </button>
          ) : null}

          {current.popup.buttonEnabled ? (
            <button
              type="button"
              onClick={() => {
                // نغلق شاشة العروض أولًا ثم ننتقل (حتى لو الوجهة في نفس الصفحة).
                const target = current.href;
                onClose();
                go(target);
              }}
              className="h-12 min-w-[200px] cursor-pointer rounded-full bg-gradient-to-b from-[#FFCB45] to-[#F5A31A] px-8 text-[15px] font-black text-[#07152E] shadow-[0_6px_16px_rgba(245,163,26,0.5)] ring-1 ring-[#E18F0C]/40 transition duration-300 hover:scale-105 hover:from-[#FFD766] hover:to-[#FFB02E] hover:shadow-[0_8px_20px_rgba(245,163,26,0.6)]"
            >
              {buttonText}
            </button>
          ) : null}

          {count > 1 ? (
            <button
              type="button"
              aria-label={text.next}
              onClick={() => setFront((f) => (f + 1) % count)}
              className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full bg-white/15 text-white transition hover:bg-white/30"
            >
              {rtl ? <ChevronLeft size={20} /> : <ChevronRight size={20} />}
            </button>
          ) : null}
        </div>
        </>
        ) : null}
      </div>

      {zoomed ? (
        <ImageZoomViewer
          src={zoomed.popup.imageUrl}
          alt={locale === "en" ? zoomed.titleEn || zoomed.title : zoomed.title}
          onClose={() => setZoomed(null)}
          labels={{
            close: text.close,
            zoomIn: text.zoomIn,
            zoomOut: text.zoomOut,
            reset: text.reset,
            hint: text.zoomHint,
          }}
        />
      ) : null}
    </div>,
    document.body,
  );
}
