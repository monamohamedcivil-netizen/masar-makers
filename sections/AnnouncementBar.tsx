"use client";

import { useEffect, useMemo, useState } from "react";
import AuthLink from "@/components/AuthLink";
import NotificationCenter from "@/components/notifications/NotificationCenter";
import { createClient } from "@/lib/supabase/client";
import { openMasarChat } from "@/lib/webchat/client";
import OffersGiftButton from "@/components/offers/OffersGiftButton";
import OffersModal from "@/components/offers/OffersModal";
import { offerIdFromUrl, openOffersScreen, useOffers } from "@/components/offers/useOffers";

import {
  Gift,
  CalendarDays,
  Sparkles,
  Trophy,
  TriangleAlert,
  ArrowLeft,
  ArrowRight,
} from "lucide-react";

type Locale = "ar" | "en";

const labels = {
  ar: { counter: "الإعلان", from: "من", details: "التفاصيل", show: "عرض الإعلان" },
  en: { counter: "Announcement", from: "of", details: "Details", show: "Show announcement" },
} as const;

type AnnouncementType =
  | "offer"
  | "course"
  | "news"
  | "achievement"
  | "alert";

type Announcement = {
  id: string;
  type: AnnouncementType;
  title: string;
  title_en: string | null;
  description: string | null;
  description_en: string | null;
  button_text: string | null;
  button_text_en: string | null;
  href: string | null;
  opens_chat?: boolean | null;
  is_active: boolean;
  display_order: number;
  starts_at: string | null;
  ends_at: string | null;
};

function getAnnouncementFontSize(
  value: string,
  kind: "title" | "description",
  isArabic: boolean
) {
  const length = value.trim().length;

  if (kind === "title") {
    if (isArabic) {
      if (length > 95) return "10px";
      if (length > 75) return "11px";
      if (length > 55) return "12px";
      return "14px";
    }

    if (length > 100) return "9px";
    if (length > 80) return "10px";
    if (length > 60) return "11px";
    if (length > 45) return "12px";
    return "14px";
  }

  if (isArabic) {
    if (length > 120) return "9px";
    if (length > 95) return "10px";
    if (length > 70) return "11px";
    return "12px";
  }

  if (length > 125) return "8.5px";
  if (length > 100) return "9px";
  if (length > 80) return "10px";
  if (length > 60) return "11px";
  return "12px";
}

export default function AnnouncementBar() {
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [current, setCurrent] = useState(0);
  const [paused, setPaused] = useState(false);
  const [loading, setLoading] = useState(true);
  const [locale, setLocale] = useState<Locale>("ar");

  useEffect(() => {
    const savedLocale = window.localStorage.getItem("masar-locale") as Locale | null;

    if (savedLocale === "ar" || savedLocale === "en") {
      setLocale(savedLocale);
    }

    const handleLocaleChange = (event: Event) => {
      const customEvent = event as CustomEvent<{ locale?: Locale }>;
      const nextLocale = customEvent.detail?.locale;

      if (nextLocale === "ar" || nextLocale === "en") {
        setLocale(nextLocale);
      }
    };

    window.addEventListener("masar:locale-change", handleLocaleChange);
    return () => window.removeEventListener("masar:locale-change", handleLocaleChange);
  }, []);

  const text = labels[locale];
  // شاشة العروض المنبثقة وزر «جميع العروض» (علبة الهدايا).
  const offersState = useOffers();
  const giftLabel = locale === "en" ? "All offers" : "جميع العروض";
  const isArabic = locale === "ar";
  const CTAArrow = isArabic ? ArrowLeft : ArrowRight;

  useEffect(() => {
    let cancelled = false;

    async function loadAnnouncements() {
      try {
        const supabase = createClient();

        const now = new Date().toISOString();

const { data, error } = await supabase
  .from("platform_announcements")
  .select(
    "id,type,title,title_en,description,description_en,button_text,button_text_en,href,opens_chat,is_active,display_order,starts_at,ends_at"
  )
  .eq("is_active", true)
  .or(`starts_at.is.null,starts_at.lte.${now}`)
  .or(`ends_at.is.null,ends_at.gt.${now}`)
  .order("display_order", { ascending: true })
  .order("created_at", { ascending: false });

        if (cancelled) return;

        if (error) {
          console.error("Failed to load platform announcements:", error);
          setAnnouncements([]);
          return;
        }

        setAnnouncements((data ?? []) as Announcement[]);
      } catch (error) {
        if (!cancelled) {
          console.error("Failed to initialize platform announcements:", error);
          setAnnouncements([]);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadAnnouncements();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (announcements.length === 0) {
      setCurrent(0);
      return;
    }

    if (current >= announcements.length) setCurrent(0);
  }, [announcements.length, current]);

  useEffect(() => {
    if (paused || announcements.length <= 1) return;

    const timer = window.setInterval(() => {
      setCurrent((previous) => (previous + 1) % announcements.length);
    }, 5000);

    return () => window.clearInterval(timer);
  }, [paused, announcements.length]);

  const item = announcements.length > 0 ? announcements[current] : null;

  const theme = useMemo(() => {
    switch (item?.type) {
      case "offer":
        return { color: "#D79A15", bg: "#FFF8E6", icon: <Gift size={18} /> };
      case "course":
        return { color: "#2563EB", bg: "#EEF5FF", icon: <CalendarDays size={18} /> };
      case "news":
        return { color: "#10B981", bg: "#ECFDF5", icon: <Sparkles size={18} /> };
      case "achievement":
        return { color: "#7C3AED", bg: "#F5F0FF", icon: <Trophy size={18} /> };
      default:
        return { color: "#EF4444", bg: "#FEF2F2", icon: <TriangleAlert size={18} /> };
    }
  }, [item?.type]);

  const href = item?.href?.trim() || "#";
  const title =
    locale === "en" ? item?.title_en?.trim() || item?.title || "" : item?.title || "";
  const description =
    locale === "en"
      ? item?.description_en?.trim() || item?.description || null
      : item?.description || null;
  const buttonText =
    locale === "en"
      ? item?.button_text_en?.trim() || text.details
      : item?.button_text?.trim() || text.details;
  const isExternalLink = /^https?:\/\//i.test(href);

  // Buttons set to "open the chat" (and old WhatsApp links) open the platform chat.
  const isWhatsAppLink = /(?:wa\.me|whatsapp\.com)\//i.test(href);
  const opensChat = Boolean(item?.opens_chat) || isWhatsAppLink;

  // رابط «كيف أزيد نقاطي؟»: مثل https://masarmakers.com/?points=1 أو /?points=1
  // يفتح شاشة السحب الشهري ونافذة طرق زيادة النقاط بدل الانتقال لصفحة.
  const opensPoints = (() => {
    if (!href || href === "#") return false;
    try {
      const url = new URL(href, window.location.origin);
      return (
        url.origin === window.location.origin &&
        url.searchParams.get("points") === "1"
      );
    } catch {
      return false;
    }
  })();

  // زرار «يفتح صورة الإعلان المنبثق»: /dashboard?offer=<id> → يفتح الصورة مكبّرة مكانها.
  const opensOfferId = (() => {
    if (!href || href === "#" || isExternalLink) return null;
    return offerIdFromUrl(href);
  })();

  function openPointsScreen() {
    window.dispatchEvent(
      new CustomEvent("masar:open-monthly-draw", {
        detail: { points: true },
      }),
    );
  }

  function openAnnouncementChat() {
    if (!item) return;
    let visitorText = "";
    try {
      visitorText = isWhatsAppLink
        ? new URL(href).searchParams.get("text")?.trim() || ""
        : "";
    } catch {
      visitorText = "";
    }
    const opened = openMasarChat({
      source: "announcement",
      announcementId: item.id,
      text: visitorText || title,
      actionLabel: title,
    });
    if (!opened && href && href !== "#") {
      // Chat switched off: keep the old behaviour (the link).
      if (isExternalLink) window.open(href, "_blank", "noopener,noreferrer");
      else window.location.href = href;
    }
  }

  const ctaClassMobile =
    "inline-flex h-8 max-w-[104px] items-center gap-1 whitespace-nowrap rounded-full bg-gradient-to-b from-[#FFCB45] to-[#F5A31A] px-2.5 text-[10px] font-black text-[#07152E] shadow-[0_4px_12px_rgba(245,163,26,0.45)] ring-1 ring-[#E18F0C]/40 transition hover:scale-105 hover:from-[#FFD766] hover:to-[#FFB02E]";

  const ctaClassDesktop =
    "flex items-center gap-2 whitespace-nowrap rounded-full bg-gradient-to-b from-[#FFCB45] to-[#F5A31A] px-5 py-2 text-sm font-black text-[#07152E] shadow-[0_6px_16px_rgba(245,163,26,0.5)] ring-1 ring-[#E18F0C]/40 transition duration-300 hover:scale-105 hover:from-[#FFD766] hover:to-[#FFB02E] hover:shadow-[0_8px_20px_rgba(245,163,26,0.6)]";

  return (
    <section
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      dir={isArabic ? "rtl" : "ltr"}
      className="relative h-[92px] border-b border-[#E8EEF8] bg-gradient-to-r from-[#FFFDF7] via-[#FFF8EB] to-[#F8FBFF] sm:h-16"
    >
      <div className="relative mx-auto h-full w-full max-w-7xl px-2 sm:px-6">
        {/* Mobile layout: جرس | نص الإعلان | زر — بدون تكدّس أو تداخل */}
        <div className="flex h-full flex-col justify-center py-1.5 sm:hidden">
          <div className="flex items-center gap-2">
            <div className="shrink-0">
              <NotificationCenter />
            </div>

            {!loading && !item ? null : item ? (
              <>
                <div
                  className={`min-w-0 flex-1 ${
                    isArabic ? "text-right" : "text-left"
                  }`}
                >
                  <h3
                    className="line-clamp-2 flex items-start gap-1 text-[11.5px] font-black leading-[15px]"
                    style={{ color: theme.color }}
                  >
                    <span className="mt-[1px] shrink-0 [&_svg]:h-3.5 [&_svg]:w-3.5">
                      {theme.icon}
                    </span>
                    <span className="min-w-0">{title}</span>
                  </h3>

                  {description ? (
                    <p className="mt-0.5 line-clamp-2 text-[10px] font-semibold leading-[14px] text-slate-600">
                      {description}
                    </p>
                  ) : null}
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  {opensChat || opensPoints || opensOfferId ? (
                    <button
                      type="button"
                      onClick={
                        opensOfferId
                          ? () => openOffersScreen(opensOfferId)
                          : opensPoints
                            ? openPointsScreen
                            : openAnnouncementChat
                      }
                      className={ctaClassMobile}
                    >
                      <span className="truncate">{buttonText}</span>
                      <CTAArrow size={12} className="shrink-0" />
                    </button>
                  ) : isExternalLink ? (
                    <a
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={ctaClassMobile}
                    >
                      <span className="truncate">{buttonText}</span>
                      <CTAArrow size={12} className="shrink-0" />
                    </a>
                  ) : (
                    <AuthLink href={href} className={ctaClassMobile}>
                      <span className="truncate">{buttonText}</span>
                      <CTAArrow size={12} className="shrink-0" />
                    </AuthLink>
                  )}
                  <span className="ms-1 flex">
                  <OffersGiftButton
                    count={offersState.offers.length}
                    onClick={offersState.show}
                    label={giftLabel}
                    compact
                  />
                  </span>
                </div>
              </>
            ) : null}
          </div>

          {item && announcements.length > 1 ? (
            <div className="mt-1 flex justify-center gap-1.5">
              {announcements.map((announcement, index) => (
                <button
                  key={announcement.id}
                  type="button"
                  aria-label={`${text.show} ${index + 1}`}
                  onClick={() => setCurrent(index)}
                  className={`rounded-full transition-all duration-500 ${
                    current === index
                      ? "h-[5px] w-5 bg-[#F7B548]"
                      : "h-[5px] w-[5px] bg-slate-300"
                  }`}
                />
              ))}
            </div>
          ) : null}
        </div>

        {/* Desktop / tablet layout */}
        <div className="hidden h-full items-center gap-4 px-6 sm:flex">
          <div className="relative z-20 shrink-0">
            <NotificationCenter />
          </div>

          {!loading && !item ? (
            <div className="ms-auto flex shrink-0 items-center">
              <OffersGiftButton
                count={offersState.offers.length}
                onClick={offersState.show}
                label={giftLabel}
              />
            </div>
          ) : item ? (
            <>
              <div className="flex min-w-0 flex-1 flex-col items-center">
                <div className="flex max-w-full min-w-0 items-center gap-3">
                  <div className="hidden shrink-0 lg:flex">
                    <div className="whitespace-nowrap rounded-full bg-white px-3 py-1 text-xs font-bold text-slate-600 shadow-sm">
                      {text.counter} {current + 1} {text.from} {announcements.length}
                    </div>
                  </div>

                  <div
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full"
                    style={{ background: theme.bg, color: theme.color }}
                  >
                    {theme.icon}
                  </div>

                  <div className={`${isArabic ? "text-right" : "text-left"} min-w-0 leading-tight`}>
                    <h3
                      className="truncate font-extrabold"
                      style={{
                        color: theme.color,
                        fontSize: getAnnouncementFontSize(title, "title", isArabic),
                      }}
                    >
                      {title}
                    </h3>

                    {description ? (
                      <p
                        className="truncate text-slate-600"
                        style={{
                          fontSize: getAnnouncementFontSize(
                            description,
                            "description",
                            isArabic
                          ),
                        }}
                      >
                        {description}
                      </p>
                    ) : null}
                  </div>
                </div>

                {announcements.length > 1 ? (
                  <div className="mt-1 flex justify-center gap-2">
                    {announcements.map((announcement, index) => (
                      <button
                        key={announcement.id}
                        type="button"
                        aria-label={`${text.show} ${index + 1}`}
                        onClick={() => setCurrent(index)}
                        className={`rounded-full transition-all duration-500 ${
                          current === index
                            ? "h-[6px] w-8 bg-[#F7B548]"
                            : "h-[6px] w-[6px] bg-slate-300 hover:bg-slate-400"
                        }`}
                      />
                    ))}
                  </div>
                ) : null}
              </div>

              <div className="flex shrink-0 items-center gap-3">
                {opensChat || opensPoints || opensOfferId ? (
                  <button
                    type="button"
                    onClick={
                        opensOfferId
                          ? () => openOffersScreen(opensOfferId)
                          : opensPoints
                            ? openPointsScreen
                            : openAnnouncementChat
                      }
                    className={ctaClassDesktop}
                  >
                    {buttonText}
                    <CTAArrow size={15} />
                  </button>
                ) : isExternalLink ? (
                  <a
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={ctaClassDesktop}
                  >
                    {buttonText}
                    <CTAArrow size={15} />
                  </a>
                ) : (
                  <AuthLink href={href} className={ctaClassDesktop}>
                    {buttonText}
                    <CTAArrow size={15} />
                  </AuthLink>
                )}
                <span className="ms-4 flex">
                  <OffersGiftButton
                    count={offersState.offers.length}
                    onClick={offersState.show}
                    label={giftLabel}
                  />
                </span>
              </div>
            </>
          ) : null}
        </div>
      </div>
      <OffersModal
        offers={offersState.offers}
        open={offersState.open}
        onClose={offersState.close}
        focusId={offersState.focusId}
        locale={locale}
      />
    </section>
  );
}