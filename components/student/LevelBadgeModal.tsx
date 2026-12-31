"use client";

import Image from "next/image";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { X } from "lucide-react";

import { levelInfo, nextLevelFor } from "@/lib/levels/levels-shared";

/*
 * نافذة شارة مستوى الاحتراف: بتفتح من إشعار وإيميل التهنئة ورسالة السنة الجديدة
 * (الرابط /dashboard?badge=level) — منى 31/12/2026.
 */
export default function LevelBadgeModal({ level, points }: { level: string; points: number }) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const open = searchParams.get("badge") === "level";
  const info = levelInfo(level);
  const next = nextLevelFor(info.name, points);

  if (!open) return null;

  const close = () => {
    const params = new URLSearchParams(searchParams.toString());
    params.delete("badge");
    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  };

  return (
    <div
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-label={`شارة ${info.name}`}
      className="fixed inset-0 z-[120] flex items-center justify-center bg-[#020817]/85 p-4 backdrop-blur-sm"
      onMouseDown={(event) => {
        if (event.currentTarget === event.target) close();
      }}
    >
      <div className="relative w-full max-w-md rounded-[28px] border border-[#F7B548]/40 bg-gradient-to-b from-[#0B1D3D] to-[#07152E] px-6 pb-7 pt-8 text-center shadow-2xl">
        <button
          type="button"
          onClick={close}
          aria-label="إغلاق"
          className="absolute left-4 top-4 rounded-full bg-white/10 p-2 text-white transition hover:bg-white/20"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="relative mx-auto aspect-square w-full max-w-[260px]">
          <Image
            src={info.badge}
            alt={`${info.name} badge`}
            fill
            sizes="260px"
            className="object-contain drop-shadow-[0_10px_24px_rgba(0,0,0,0.45)]"
            priority
          />
        </div>

        <h2 className="mt-5 text-2xl font-black text-[#F7B548]">مستوى {info.name} 🏅</h2>
        <p className="mt-3 text-sm font-bold leading-7 text-slate-200">
          جمعت {points} نقطة في رحلتك على منصة Masar Makers.{" "}
          {next
            ? `يتبقى لك ${next.remaining} نقطة للوصول إلى مستوى ${next.name}.`
            : "لقد بلغت أعلى مستويات الاحتراف على المنصة، وأصبحت قدوة لزملائك."}
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <a
            href={info.badge}
            download={`Masar-Makers-${info.name}-Badge.png`}
            className="rounded-xl bg-[#F7B548] px-5 py-2.5 text-sm font-black text-[#07152E] transition hover:brightness-95"
          >
            تنزيل الشارة
          </a>
          <button
            type="button"
            onClick={close}
            className="rounded-xl border border-white/20 px-5 py-2.5 text-sm font-black text-white transition hover:bg-white/10"
          >
            إغلاق
          </button>
        </div>
      </div>
    </div>
  );
}
