"use client";

import { useCallback, useEffect, useState } from "react";

import { getGratitudeView } from "@/lib/actions/gratitude";
import type { GratitudeView } from "@/lib/gratitude/types";
import { buildHref } from "@/lib/links/destinations";
import { parseOfferPopup, type OfferPopupConfig } from "@/lib/offers/types";
import { createClient } from "@/lib/supabase/client";

export const OPEN_OFFERS_EVENT = "masar:open-offers";
const SEEN_KEY = "mm_offers_seen";

export type PopupOffer = {
  id: string;
  title: string;
  titleEn: string;
  popup: OfferPopupConfig;
  /** الرابط النهائي لزر «استفد بالعرض». */
  href: string;
};

/** مفتاح «شافها» لجوائز الامتنان: يتغير مع الحالة، فتفتح تلقائيًا مرة عند القفل ومرة عند الكشف. */
function gratitudeSeenKey(award: GratitudeView) {
  return `gratitude:${award.season}:${award.revealed ? "revealed" : "closed"}`;
}

function readSeen(): string[] {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(SEEN_KEY) ?? "[]");
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

function writeSeen(ids: string[]) {
  try {
    window.localStorage.setItem(SEEN_KEY, JSON.stringify(ids));
  } catch {
    /* التخزين محجوب: تُعرض الشاشة في كل زيارة فقط */
  }
}

/** يفتح شاشة العروض من أي مكان: window.dispatchEvent(new CustomEvent(OPEN_OFFERS_EVENT)). */
export function openOffersScreen() {
  window.dispatchEvent(new CustomEvent(OPEN_OFFERS_EVENT));
}

/*
 * عروض الشاشة المنبثقة: استعلام واحد خفيف (إعلانات العروض النشطة فقط) عند فتح الصفحة.
 * - تفتح تلقائيًا مرة واحدة، وبعد الإغلاق لا تظهر إلا إذا نزل عرض جديد.
 * - زر «جميع العروض» (علبة الهدايا) يفتحها دائمًا.
 * لو العمود غير موجود بعد أو فشل الاستعلام: لا عروض ولا أثر على باقي الصفحة.
 */
export function useOffers() {
  const [offers, setOffers] = useState<PopupOffer[]>([]);
  const [gratitude, setGratitude] = useState<GratitudeView | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const now = new Date().toISOString();
        const { data, error } = await createClient()
          .from("platform_announcements")
          .select("id,title,title_en,offer_popup,display_order")
          .eq("is_active", true)
          .not("offer_popup", "is", null)
          .or(`starts_at.is.null,starts_at.lte.${now}`)
          .or(`ends_at.is.null,ends_at.gt.${now}`)
          .order("display_order", { ascending: true })
          .order("created_at", { ascending: false });

        // جوائز الامتنان (من السيرفر حسب حالتها: مقفولة/مباشر/مكشوفة)
        let award: GratitudeView | null = null;
        try {
          award = await getGratitudeView();
        } catch {
          award = null;
        }
        if (cancelled) return;
        setGratitude(award);

        const list: PopupOffer[] = [];
        for (const row of (data ?? []) as Array<Record<string, unknown>>) {
          const popup = parseOfferPopup(row.offer_popup);
          if (!popup.enabled || !popup.imageUrl.trim()) continue;
          list.push({
            id: String(row.id),
            title: String(row.title ?? ""),
            titleEn: String(row.title_en ?? ""),
            popup,
            href: buildHref(popup.link),
          });
        }

        if (!error) setOffers(list);

        // فتح تلقائي: فقط لو فيه عرض (أو حالة جديدة لجوائز الامتنان) لم يرها الزائر من قبل.
        const seen = readSeen();
        const awardKey = award ? gratitudeSeenKey(award) : null;
        if ((!error && list.some((offer) => !seen.includes(offer.id))) || (awardKey && !seen.includes(awardKey))) setOpen(true);
      } catch {
        /* لا عروض */
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const handler = () => setOpen(true);
    window.addEventListener(OPEN_OFFERS_EVENT, handler);
    return () => window.removeEventListener(OPEN_OFFERS_EVENT, handler);
  }, []);

  const close = useCallback(() => {
    setOpen(false);
    const keys = offers.map((offer) => offer.id);
    if (gratitude) keys.push(gratitudeSeenKey(gratitude));
    writeSeen([...new Set([...readSeen(), ...keys])]);
  }, [offers, gratitude]);

  const hasContent = offers.length > 0 || !!gratitude;
  return {
    offers,
    gratitude,
    /** العدد على علبة الهدايا: العروض + جوائز الامتنان. */
    count: offers.length + (gratitude ? 1 : 0),
    open: open && hasContent,
    close,
    show: () => setOpen(true),
  };
}
