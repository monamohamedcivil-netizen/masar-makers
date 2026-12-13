// أنواع ودوال مشتركة لإشعارات التأخير في السداد (تُستخدم في الخادم والواجهة).

export interface LateNoticeRecord {
  id: string;
  stage: number; // عدد الإشعارات المرسلة (0..4)
  status: "active" | "suspended" | "paid" | "cancelled";
  next_at: string | null;
  started_at: string;
  due_amount: number;
  fine_1: number;
  fine_2: number;
  fine_3: number;
  promo_value: number;
  currency: string;
  /** المستحق الحالي بعد آخر إنذار (شامل الغرامة). */
  current_due?: number | null;
  /** الغرامة المضافة حاليًا. */
  current_fine?: number | null;
}

export interface LateNoticeState {
  /** لا يمكن البدء: سبب يظهر للأدمن (بدون حساب / مدفوع / ...). */
  blocked?: string;
  defaults: {
    dueAmount: number;
    subscriptionValue: number;
    /** السعر الأصلي قبل خصم العرض الترويجي (لو أكبر من قيمة الاشتراك = فيه خصم يتلغي مع الإشعار الرابع). */
    listValue: number;
    promoLabel: string | null;
    currency: string;
    dueDate: string | null;
  };
  notice: LateNoticeRecord | null;
}

/** الإشعار 2: 5%، الإشعار 3: 10%، الإشعار 4: إلغاء خصم العرض الترويجي أو 20%. */
export const LATE_FINE_1 = 0.05;
export const LATE_FINE_2 = 0.1;
export const LATE_FINE_3 = 0.2;

/**
 * نظام الدفع:
 * - installments (أقساط): الغرامة من القسط المتأخر، والرابع 20% من القسط.
 * - single (دفعة واحدة): الغرامة من سعر الاشتراك، والرابع الأكبر بين إلغاء الخصم و20%.
 */
export type LatePlan = "installments" | "single";

/** الغرامة كنسبة من المبلغ الأساسي (القسط أو سعر الاشتراك)، مقرّبة لأقرب 100 جنيه أو 10 (ريال/دولار). */
export function lateFine(baseAmount: number, rate: number, currency: string) {
  const unit = String(currency).toUpperCase() === "EGP" ? 100 : 10;
  return Math.round((Math.max(0, baseAmount) * rate) / unit) * unit;
}

export function currencyWord(currency: string) {
  const c = String(currency).toUpperCase();
  return c === "SAR" ? "ريال" : c === "USD" ? "دولار" : "جنيه";
}
