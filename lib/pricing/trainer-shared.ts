/*
 * أسعار المدربين (ملف مشترك للعميل والسيرفر): نفس الحساب في الشات وفي جدول الأسعار.
 *
 * سعر المدرب = السعر الأصلي للكورس × (100 − النسبة) ٪ — لا علاقة له بالعروض.
 * - النسبة العامة: price_offer_settings.trainer_discount_percent (20 افتراضيًا).
 * - لكل كورس/مستوى/عملة يمكن وضع نسبة خاصة أو سعر ثابت (trainer_price_overrides).
 */

import { egpFromSar } from "@/lib/pricing/student-currency";
import { roundForCurrency, discountPercent } from "@/lib/pricing/offer-table";

export const DEFAULT_TRAINER_PERCENT = 20;

export type TrainerKind = "course" | "oneday";

export type TrainerOverride = {
  kind: TrainerKind;
  course_id: string;
  variant_id: string | null;
  currency_code: string;
  discount_percent: number | null;
  price: number | null;
};

export function trainerKey(
  kind: TrainerKind,
  courseId: string,
  variantId: string | null,
  currency: string,
) {
  return `${kind}|${courseId}|${variantId ?? "-"}|${String(currency).toUpperCase()}`;
}

const positive = (v: unknown): number | null => {
  if (v == null || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : null;
};

export function clampPercent(v: unknown, fallback = DEFAULT_TRAINER_PERCENT): number {
  const n = Number(v);
  if (v == null || v === "" || !Number.isFinite(n)) return fallback;
  return Math.min(100, Math.max(0, n));
}

/** السعر الأصلي في صف الأسعار الحي (original_price، وإن لم يوجد current_price). */
export function liveOriginal(row: {
  original_price?: unknown;
  current_price?: unknown;
}): number | null {
  return positive(row.original_price) ?? positive(row.current_price);
}

export type TrainerPrice = {
  /** السعر الأصلي (قبل خصم المدرب). */
  base: number;
  /** سعر المدرب. */
  price: number;
  /** نسبة الخصم الفعلية. */
  percent: number;
  /** السعر مكتوب يدويًا (وليس محسوبًا من النسبة). */
  manual: boolean;
  /** النسبة خاصة بهذا الكورس (وليست النسبة العامة). */
  customPercent: boolean;
  /** نفس الأسعار بالجنيه لطالب الخليج الذي اختار الجنيه (صفوف الريال فقط). */
  egpBase: number | null;
  egpPrice: number | null;
};

/**
 * @param egpEquivOriginal «الجنيه المكافئ» اليدوي للسعر الأصلي (صفوف الريال)
 * @param rate سعر صرف الريال للجنيه (لتحويل سعر الريال لطالب الخليج)
 */
export function computeTrainerPrice(
  base: number,
  currency: string,
  override: Pick<TrainerOverride, "discount_percent" | "price"> | null | undefined,
  globalPercent: number,
  egpEquivOriginal?: unknown,
  rate?: number,
): TrainerPrice {
  const manualPrice = positive(override?.price);
  const customPercent = override?.discount_percent != null;
  const pct = customPercent
    ? clampPercent(override?.discount_percent)
    : clampPercent(globalPercent);

  const price = manualPrice
    ? manualPrice
    : pct <= 0
      ? base
      : roundForCurrency(base * (1 - pct / 100), currency);

  const eqOriginal = positive(egpEquivOriginal);
  const validRate = rate && Number.isFinite(rate) && rate > 0 ? rate : null;
  const egpBase = eqOriginal ?? (validRate ? egpFromSar(base, validRate) : null);
  const egpPrice = manualPrice
    ? validRate
      ? egpFromSar(manualPrice, validRate)
      : null
    : eqOriginal
      ? pct <= 0
        ? eqOriginal
        : roundForCurrency(eqOriginal * (1 - pct / 100), "EGP")
      : validRate
        ? egpFromSar(price, validRate)
        : null;

  return {
    base,
    price,
    percent: manualPrice ? discountPercent(base, manualPrice) : pct,
    manual: Boolean(manualPrice),
    customPercent: !manualPrice && customPercent,
    egpBase,
    egpPrice,
  };
}
