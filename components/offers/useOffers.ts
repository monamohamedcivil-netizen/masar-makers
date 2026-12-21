"use client";

import { useCallback, useEffect, useState } from "react";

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

/**
 * يفتح شاشة العروض من أي مكان. لو اتبعت id، صورة العرض ده تتفتح مكبّرة على طول
 * (زي زرار إشعار «جوائز الامتنان» اللي بيفتح صورة القايمة).
 */
export function openOffersScreen(offerId?: string | null) {
  window.dispatchEvent(new CustomEvent(OPEN_OFFERS_EVENT, { detail: { id: offerId ?? null } }));
}

/** هل شاشة العروض موجودة في الصفحة الحالية؟ (الإشعار يفتحها مكانه من غير ما ينقل الصفحة). */
export function offersScreenAvailable() {
  return typeof window !== "undefined" && Boolean((window as unknown as { __mmOffersHost?: boolean }).__mmOffersHost);
}

/** رابط يفتح عرض معيّن: أي صفحة فيها الشريط + ?offer=<id> (مثال: /dashboard?offer=...). */
export function offerIdFromUrl(url: string | null | undefined) {
  if (!url) return null;
  try {
    const id = new URL(url, "https://masarmakers.com").searchParams.get("offer");
    return id && /^[0-9a-f-]{36}$/i.test(id) ? id : null;
  } catch {
    return null;
  }
}

/*
 * عروض الشاشة المنبثقة: استعلام واحد خفيف (إعلانات العروض النشطة فقط) عند فتح الصفحة.
 * - تفتح تلقائيًا مرة واحدة، وبعد الإغلاق لا تظهر إلا إذا نزل عرض جديد.
 * - زر «جميع العروض» (علبة الهدايا) يفتحها دائمًا.
 * لو العمود غير موجود بعد أو فشل الاستعلام: لا عروض ولا أثر على باقي الصفحة.
 */
export function useOffers() {
  const [offers, setOffers] = useState<PopupOffer[]>([]);
  const [open, setOpen] = useState(false);
  // عرض مطلوب يتفتح مكبّر (من إشعار أو من رابط ?offer=<id>).
  const [focusId, setFocusId] = useState<string | null>(null);

  useEffect(() => {
    const flag = window as unknown as { __mmOffersHost?: boolean };
    flag.__mmOffersHost = true;
    // فتح من رابط: ?offer=<id> (إشعار اتفتح من صفحة تانية أو من إشعار الموبايل).
    const id = offerIdFromUrl(window.location.href);
    if (id) {
      setFocusId(id);
      setOpen(true);
      try {
        const url = new URL(window.location.href);
        url.searchParams.delete("offer");
        window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
      } catch {
        /* تجاهل */
      }
    }
    return () => {
      flag.__mmOffersHost = false;
    };
  }, []);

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

        if (cancelled || error) return;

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

        setOffers(list);

        // فتح تلقائي: فقط لو فيه عرض لم يره الزائر من قبل.
        const seen = readSeen();
        if (list.some((offer) => !seen.includes(offer.id))) setOpen(true);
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
    const handler = (event: Event) => {
      const id = (event as CustomEvent<{ id?: string | null } | undefined>).detail?.id ?? null;
      setFocusId(id);
      setOpen(true);
    };
    window.addEventListener(OPEN_OFFERS_EVENT, handler);
    return () => window.removeEventListener(OPEN_OFFERS_EVENT, handler);
  }, []);

  const close = useCallback(() => {
    setOpen(false);
    setFocusId(null);
    writeSeen([...new Set([...readSeen(), ...offers.map((offer) => offer.id)])]);
  }, [offers]);

  return {
    offers,
    open: open && offers.length > 0,
    close,
    show: () => {
      setFocusId(null);
      setOpen(true);
    },
    focusId,
  };
}
