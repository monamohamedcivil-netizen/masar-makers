"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Minus, Plus, RotateCcw, X } from "lucide-react";

/*
 * عرض صورة بملء الشاشة مع تكبير وتحريك:
 * - الكمبيوتر: عجلة الماوس للتكبير، السحب للتحريك، ضغطتين للتكبير/الرجوع.
 * - الموبايل: إصبعين للتكبير (pinch)، إصبع واحد للتحريك، ضغطتين للتكبير/الرجوع.
 * - أزرار + / − / رجوع / إغلاق، وزر Esc يغلق العارض فقط.
 */

const MIN = 1;
const MAX = 5;
const clamp = (v: number) => Math.min(MAX, Math.max(MIN, v));

type Labels = { close: string; zoomIn: string; zoomOut: string; reset: string; hint: string };

export default function ImageZoomViewer({
  src,
  alt,
  onClose,
  labels,
}: {
  src: string;
  alt: string;
  onClose: () => void;
  labels: Labels;
}) {
  const [scale, setScale] = useState(1);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ dist: number; scale: number } | null>(null);
  const lastTap = useRef(0);
  // هل الحركة الحالية فيها إصبعين أو سحب؟ (وقتها رفع الأصابع ليس «ضغطة»)
  const gesture = useRef({ multi: false, moved: 0 });

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        onClose();
      }
    };
    // capture: قبل مستمع شاشة العروض حتى لا تُغلق هي أيضًا.
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);

  const zoomTo = (next: number) => {
    const s = clamp(next);
    setScale(s);
    if (s === 1) setPos({ x: 0, y: 0 });
  };

  const reset = () => {
    setScale(1);
    setPos({ x: 0, y: 0 });
  };

  const onPointerDown = (event: React.PointerEvent) => {
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    if (pointers.current.size === 0) gesture.current = { multi: false, moved: 0 };
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.current.size >= 2) gesture.current.multi = true;
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      pinch.current = { dist: Math.hypot(a.x - b.x, a.y - b.y), scale };
    }
  };

  const onPointerMove = (event: React.PointerEvent) => {
    const prev = pointers.current.get(event.pointerId);
    if (!prev) return;
    const point = { x: event.clientX, y: event.clientY };
    pointers.current.set(event.pointerId, point);
    gesture.current.moved += Math.abs(point.x - prev.x) + Math.abs(point.y - prev.y);

    if (pointers.current.size === 2 && pinch.current) {
      const [a, b] = [...pointers.current.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch.current.dist > 0) zoomTo(pinch.current.scale * (dist / pinch.current.dist));
      return;
    }

    if (pointers.current.size === 1 && scale > 1) {
      setPos((p) => ({ x: p.x + (point.x - prev.x), y: p.y + (point.y - prev.y) }));
    }
  };

  const onPointerUp = (event: React.PointerEvent) => {
    pointers.current.delete(event.pointerId);
    if (pointers.current.size < 2) pinch.current = null;

    // ضغطتين سريعتين (لمس) = تكبير / رجوع.
    // التكبير بإصبعين أو السحب لا يُحسب ضغطة، فيبقى الزووم كما هو بعد رفع الأصابع.
    if (gesture.current.multi || gesture.current.moved > 12) {
      lastTap.current = 0;
      return;
    }
    if (event.pointerType !== "mouse") {
      const now = Date.now();
      if (now - lastTap.current < 300) {
        if (scale > 1) reset();
        else zoomTo(2.5);
        lastTap.current = 0;
      } else {
        lastTap.current = now;
      }
    }
  };

  const buttonClass =
    "flex h-10 w-10 cursor-pointer items-center justify-center rounded-full bg-white text-[#07152E] shadow-lg transition hover:bg-[#F7B548]";

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={alt}
      className="fixed inset-0 z-[500] flex items-center justify-center overflow-hidden bg-black/95"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && scale === 1) onClose();
      }}
    >
      <div className="fixed right-4 top-4 z-[510] flex gap-2" dir="ltr">
        <button type="button" onClick={() => zoomTo(scale + 0.5)} aria-label={labels.zoomIn} className={buttonClass}>
          <Plus size={18} />
        </button>
        <button type="button" onClick={() => zoomTo(scale - 0.5)} aria-label={labels.zoomOut} className={buttonClass}>
          <Minus size={18} />
        </button>
        <button type="button" onClick={reset} aria-label={labels.reset} className={buttonClass}>
          <RotateCcw size={16} />
        </button>
        <button type="button" onClick={onClose} aria-label={labels.close} className={buttonClass}>
          <X size={18} />
        </button>
      </div>

      <div
        className={`flex h-full w-full touch-none select-none items-center justify-center p-2 sm:p-6 ${
          scale > 1 ? "cursor-grab active:cursor-grabbing" : "cursor-zoom-in"
        }`}
        onWheel={(event) => zoomTo(scale * (event.deltaY < 0 ? 1.15 : 1 / 1.15))}
        onDoubleClick={() => (scale > 1 ? reset() : zoomTo(2.5))}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        <img
          src={src}
          alt={alt}
          draggable={false}
          className="max-h-full max-w-full object-contain"
          style={{
            transform: `translate(${pos.x}px, ${pos.y}px) scale(${scale})`,
            transition: pointers.current.size ? "none" : "transform 150ms ease-out",
          }}
        />
      </div>

      {scale === 1 ? (
        <p className="pointer-events-none fixed bottom-5 left-1/2 -translate-x-1/2 rounded-full bg-white/15 px-4 py-1.5 text-xs font-bold text-white">
          {labels.hint}
        </p>
      ) : null}
    </div>,
    document.body,
  );
}
