/*
 * أداء العروض في المدفوعات (حساب على العميل من بيانات صفحة المدفوعات):
 * لكل عرض له تاريخ بداية ونهاية: المشتركون، الكورسات، الدخل، مصروفات الإعلانات المدفوعة، الربح، والترتيب.
 */
import type { FinanceExpense, FinanceOffer, FinancePayment } from "@/lib/finance/shared";

export type OfferPerformance = {
  students: number;
  courses: number;
  income: number;
  adSpend: number;
  /** سطور الإعلانات من جدول المصروفات التي دخلت في فترة العرض ومبلغ كل منها. */
  adItems: Array<{ payee: string; egp: number }>;
  profit: number;
  rank: number | null;
};

const RIYADH = "Asia/Riyadh";

/** تاريخ اليوم (YYYY-MM-DD) بتوقيت السعودية لأي وقت ISO. */
export function riyadhDate(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return new Intl.DateTimeFormat("en-CA", { timeZone: RIYADH, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

const daysInMonth = (key: string) => {
  const [y, m] = key.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
};

/** عدد أيام الشهر (YYYY-MM) الواقعة داخل [start, end] (تواريخ شاملة). */
function overlapDays(monthKey: string, start: string, end: string) {
  const first = `${monthKey}-01`;
  const last = `${monthKey}-${String(daysInMonth(monthKey)).padStart(2, "0")}`;
  const from = start > first ? start : first;
  const to = end < last ? end : last;
  if (from > to) return 0;
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000) + 1;
}

export function computeOfferPerformance(
  offers: FinanceOffer[],
  payments: FinancePayment[],
  expenses: FinanceExpense[],
): Map<string, OfferPerformance> {
  const result = new Map<string, OfferPerformance>();
  const ads = expenses.filter((e) => e.category === "ads");

  for (const o of offers) {
    const start = riyadhDate(o.starts_at);
    const end = riyadhDate(o.ends_at);
    if (!start || !end || end < start) continue;

    const inPeriod = payments.filter((p) => {
      const d = (p.paid_at ?? "").slice(0, 10);
      // اشتراكات المكافأة (بدون دفع) لا تُحتسب.
      return !p.is_reward && d !== "" && d >= start && d <= end;
    });

    const studentKey = (p: FinancePayment) =>
      (String(p.email ?? "").toLowerCase().match(/[^\s,&;]+@[^\s,&;]+\.[^\s,&;]+/)?.[0] ??
        String(p.student_name ?? "").trim().toLowerCase()) || p.id;

    const students = new Set(inPeriod.map(studentKey));
    // كورس واحد لكل طالب (الرحلة المتكاملة بصفين = كورس واحد).
    const courses = new Set(inPeriod.map((p) => `${studentKey(p)}|${p.course_code ?? p.course_id ?? p.id}`));
    const income = inPeriod.reduce((s, p) => s + (Number(p.amount_egp) || 0), 0);

    // الإعلانات المدفوعة: المصروف اليومي يُحسب بأيامه الفعلية داخل فترة العرض،
    // والمصروف الشهري/السنوي بنصيب أيام العرض من مصروف الشهر.
    let adSpend = 0;
    const adItems: Array<{ payee: string; egp: number }> = [];
    for (const e of ads) {
      let part = 0;
      if (e.by_day) {
        // نفس أيام ومبالغ سطر المصروف في جدول المصروفات (لو السطر كله داخل الفترة = إجماليه بالظبط).
        for (const [day, v] of Object.entries(e.by_day)) {
          if (day >= start && day <= end) part += v;
        }
      } else {
        for (const [mk, v] of Object.entries(e.by_month ?? {})) {
          const days = overlapDays(mk, start, end);
          if (days > 0) part += (v * days) / daysInMonth(mk);
        }
      }
      if (part > 0) {
        adSpend += part;
        adItems.push({ payee: e.service_name || e.payee, egp: Math.round(part) });
      }
    }

    result.set(o.id, {
      students: students.size,
      courses: courses.size,
      income: Math.round(income),
      adSpend: Math.round(adSpend),
      adItems,
      profit: Math.round(income - adSpend),
      rank: null,
    });
  }

  [...result.entries()]
    .sort((a, b) => b[1].profit - a[1].profit)
    .forEach(([, perf], i) => {
      perf.rank = i + 1;
    });

  return result;
}
