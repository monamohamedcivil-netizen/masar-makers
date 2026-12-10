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
  currency: string;
}

export interface LateNoticeState {
  /** لا يمكن البدء: سبب يظهر للأدمن (بدون حساب / مدفوع / ...). */
  blocked?: string;
  defaults: {
    dueAmount: number;
    subscriptionValue: number;
    currency: string;
    dueDate: string | null;
  };
  notice: LateNoticeRecord | null;
}

export const LATE_FINE_1 = 0.05;
export const LATE_FINE_2 = 0.1;

/** الغرامة كنسبة من قيمة الاشتراك، مقرّبة لأقرب 100 جنيه أو 10 (ريال/دولار). */
export function lateFine(subscriptionValue: number, rate: number, currency: string) {
  const unit = String(currency).toUpperCase() === "EGP" ? 100 : 10;
  return Math.round((Math.max(0, subscriptionValue) * rate) / unit) * unit;
}

export function currencyWord(currency: string) {
  const c = String(currency).toUpperCase();
  return c === "SAR" ? "ريال" : c === "USD" ? "دولار" : "جنيه";
}
