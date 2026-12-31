/** نظام الأقساط — أنواع ودوال مشتركة بين الواجهة والخادم. */

export type PaymentPlan = "full" | "installments";

export type InstallmentStatus = "pending" | "paid" | "cancelled";

export interface InstallmentItem {
  id?: string | null;
  seq: number;
  due_date: string; // YYYY-MM-DD
  amount: number;
  status: InstallmentStatus;
  paid_at?: string | null;
  /** إشعارات التأخير شغالة على القسط ده. */
  late_stage?: number | null;
  late_status?: string | null;
}

export const PAYMENT_PLAN_LABELS: Record<PaymentPlan, string> = {
  full: "دفع كامل",
  installments: "أقساط",
};

const pad = (n: number) => String(n).padStart(2, "0");

/** يضيف شهورًا لتاريخ (YYYY-MM-DD) مع تثبيت اليوم لآخر الشهر لو مش موجود (31 → 28/30). */
export function addMonths(date: string, months: number): string {
  const [y, m, d] = date.split("-").map(Number);
  if (!y || !m || !d) return date;
  const target = new Date(Date.UTC(y, m - 1 + months, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  return `${target.getUTCFullYear()}-${pad(target.getUTCMonth() + 1)}-${pad(Math.min(d, lastDay))}`;
}

/**
 * تقسيم المبلغ على أقساط شهرية متساوية: كل قسط مقرَّب لأقرب 10،
 * والفرق يتحط على آخر قسط علشان المجموع يطابق المبلغ بالظبط.
 */
export function splitInstallments(
  total: number,
  count: number,
  firstDate: string,
): InstallmentItem[] {
  const n = Math.max(1, Math.min(24, Math.floor(count) || 1));
  const sum = Math.max(0, Number(total) || 0);
  const each = n === 1 ? sum : Math.round(sum / n / 10) * 10;
  return Array.from({ length: n }, (_, i) => ({
    seq: i + 1,
    due_date: addMonths(firstDate, i),
    amount: i === n - 1 ? Math.round((sum - each * (n - 1)) * 100) / 100 : each,
    status: "pending" as InstallmentStatus,
  }));
}

export function sumInstallments(items: InstallmentItem[], status?: InstallmentStatus) {
  return items
    .filter((i) => i.status !== "cancelled" && (!status || i.status === status))
    .reduce((s, i) => s + (Number(i.amount) || 0), 0);
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** تنظيف قائمة الأقساط القادمة من الواجهة. */
export function sanitizeInstallments(input: unknown): InstallmentItem[] {
  if (!Array.isArray(input)) return [];
  return input
    .map((raw) => {
      const r = (raw ?? {}) as Record<string, unknown>;
      const due = String(r.due_date ?? "").slice(0, 10);
      const amount = Number(r.amount);
      if (!DATE_RE.test(due) || !Number.isFinite(amount) || amount < 0) return null;
      const status: InstallmentStatus = r.status === "paid" ? "paid" : "pending";
      // تاريخ الدفع الفعلي (YYYY-MM-DD) للأقساط المدفوعة.
      const paidDate = String(r.paid_at ?? "").slice(0, 10);
      return {
        id: typeof r.id === "string" && r.id ? r.id : null,
        seq: 0,
        due_date: due,
        amount: Math.round(amount * 100) / 100,
        status,
        paid_at: status === "paid" && DATE_RE.test(paidDate) ? paidDate : null,
      } as InstallmentItem;
    })
    .filter((x): x is InstallmentItem => x !== null)
    .slice(0, 24)
    .sort((a, b) => a.due_date.localeCompare(b.due_date))
    .map((x, i) => ({ ...x, seq: i + 1 }));
}

/** تاريخ اليوم بتوقيت السعودية (YYYY-MM-DD). */
export function riyadhDateIso(value: string | number | Date = Date.now()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Riyadh", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(value));
}

/** ملخص الأقساط لزرار «أقساط» في جدول المدفوعات. */
export type InstallmentSummary = { paid: number; total: number; nextDue: string | null; late: boolean };
