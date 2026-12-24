"use client";

import Image from "next/image";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { X } from "lucide-react";

/*
 * نافذة بادج MM Team: بتفتح من إشعار «أهلًا بيك في MM Team» ومن زرار الإيميل
 * (الرابط /dashboard?badge=mm-team) — منى 24/12/2026.
 */
export default function MmTeamBadgeModal({ enabled }: { enabled: boolean }) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const open = enabled && searchParams.get("badge") === "mm-team";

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
      aria-label="بادج MM Team"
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

        <div className="relative mx-auto aspect-[1.36] w-full max-w-[320px]">
          <Image
            src="/images/badges/mm-team.webp"
            alt="MM Team badge"
            fill
            sizes="320px"
            className="object-contain drop-shadow-[0_10px_24px_rgba(0,0,0,0.45)]"
            priority
          />
        </div>

        <h2 className="mt-5 text-2xl font-black text-[#F7B548]">أهلًا بيك في MM Team 💛</h2>
        <p className="mt-3 text-sm font-bold leading-7 text-slate-200">
          بقيت رسميًا عضو في فريق صناع المسار. البادج ده ظاهر في صفحتك، ومتاح لك خصم فريق Masar Makers عند اشتراكك في رحلاتنا التعليمية.
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <a
            href="/images/badges/mm-team-full.png"
            download="MM-Team-Badge.png"
            className="rounded-xl bg-[#F7B548] px-5 py-2.5 text-sm font-black text-[#07152E] transition hover:brightness-95"
          >
            تحميل البادج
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
