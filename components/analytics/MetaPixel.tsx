"use client";

import { useEffect } from "react";

import { usePathname } from "next/navigation";

/*
 * بيكسل ميتا على كل صفحات المنصة (قرار منى 29/12/2026) — «Masar Makers Website».
 * - PageView مع كل صفحة.
 * - بيحفظ utm_* من رابط الإعلان 30 يوم، علشان صفحة التسجيل تبعته مع الحساب.
 * صفحات الهبوط /lp ليها بيكسل خاص بيها، ولوحة الأدمن والشهادات من غير بيكسل.
 */
export const META_PIXEL_ID = "4537026766517408";

const UTM_KEY = "mm_utm";
const UTM_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_content"] as const;
const UTM_DAYS = 30;

type Fbq = ((...args: unknown[]) => void) & { callMethod?: (...a: unknown[]) => void; queue?: unknown[]; loaded?: boolean; version?: string; push?: unknown };

// Other pages declare window.fbq with a simpler type, so read it through this view.
const w = () => window as unknown as { fbq?: Fbq; _fbq?: Fbq };

function skip(pathname: string) {
  return pathname.startsWith("/lp/") || pathname.startsWith("/admin") || pathname.startsWith("/certificates/");
}

function loadPixel() {
  if (w().fbq) return;
  const n = function (...args: unknown[]) {
    if (n.callMethod) n.callMethod(...args);
    else n.queue!.push(args);
  } as Fbq;
  n.queue = [];
  n.loaded = true;
  n.version = "2.0";
  n.push = n;
  w().fbq = n;
  if (!w()._fbq) w()._fbq = n;
  const script = document.createElement("script");
  script.async = true;
  script.src = "https://connect.facebook.net/en_US/fbevents.js";
  document.head.appendChild(script);
  n("init", META_PIXEL_ID);
}

function rememberUtm() {
  try {
    const params = new URLSearchParams(window.location.search);
    const utm: Record<string, string> = {};
    for (const key of UTM_KEYS) {
      const value = (params.get(key) ?? "").trim().slice(0, 100);
      if (value) utm[key] = value;
    }
    if (Object.keys(utm).length) window.localStorage.setItem(UTM_KEY, JSON.stringify({ ...utm, at: Date.now() }));
  } catch {
    /* ignore */
  }
}

/** مصدر الإعلان المحفوظ (لو أقل من 30 يوم) — يتبعت مع بيانات التسجيل. */
export function storedUtm(): Record<string, string> {
  try {
    const raw = JSON.parse(window.localStorage.getItem(UTM_KEY) ?? "{}") as Record<string, unknown>;
    if (!raw.at || Date.now() - Number(raw.at) > UTM_DAYS * 86400000) return {};
    const out: Record<string, string> = {};
    for (const key of UTM_KEYS) if (typeof raw[key] === "string") out[key] = raw[key] as string;
    return out;
  } catch {
    return {};
  }
}

export function trackMeta(event: string, params?: Record<string, unknown>) {
  try {
    w().fbq?.("track", event, params);
  } catch {
    /* ignore */
  }
}

export default function MetaPixel() {
  const pathname = usePathname() ?? "/";

  useEffect(() => {
    rememberUtm();
    if (skip(pathname)) return;
    loadPixel();
    trackMeta("PageView");
  }, [pathname]);

  return null;
}
