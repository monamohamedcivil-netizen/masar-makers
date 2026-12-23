import { getInternalAccounts } from "@/lib/admin/internal-accounts";
import { requireAdmin } from "@/lib/auth/require-admin";
import { createAdminClient } from "@/lib/supabase/server";

import { computeExpenseTotals, expenseCharges } from "./expense-calc";
import {
  DEFAULT_RATES,
  normalizeJourneyKind,
  stageOfPayment,
  toEgp,
  type BillingPeriod,
  type ExpenseCategory,
  type ExpenseCharge,
  type FinanceService,
  type FinanceExpense,
  type SalaryMonth,
  type FinanceOffer,
  type FinanceOtherIncome,
  type FinancePayment,
  type FinanceFixedOffer,
  type FinancePriceItem,
  type FinanceRates,
} from "./shared";

export interface FinancePathTab {
  id: string;
  title: string;
  courses: Array<{
    id: string;
    code: string;
    title: string;
    /** كورس بمرحلتين (أساسيات ومتقدم) */
    split: boolean;
  }>;
}

export interface FinanceData {
  paths: FinancePathTab[];
  payments: FinancePayment[];
  offers: FinanceOffer[];
  priceItems: FinancePriceItem[];
  rates: FinanceRates;
  expenses: FinanceExpense[];
  services: FinanceService[];
  /** مصروفات كل سنة بالجنيه (محسوبة تلقائيًا حتى اليوم) */
  expensesByYear: Record<string, number>;
  /** مصروفات كل شهر بالجنيه (مفتاح YYYY-MM) */
  expensesByMonth: Record<string, number>;
  otherIncome: FinanceOtherIncome[];
}

const num = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

export function mapPayment(row: Record<string, unknown>): FinancePayment {
  return {
    ...(row as unknown as FinancePayment),
    journey_kind: normalizeJourneyKind(row.journey_kind),
    list_price: row.list_price == null ? null : num(row.list_price),
    amount_total: row.amount_total == null ? null : num(row.amount_total),
    amount_paid: num(row.amount_paid),
    amount_egp: num(row.amount_egp),
  };
}

const EMAIL_RE = /[^\s,&;]+@[^\s,&;]+\.[^\s,&;]+/g;

/**
 * يحدد تلقائيًا (من بيانات المنصة) هل صدرت شهادة للطالب في هذا الكورس،
 * وهل أنجز الاستبيان؛ بالمطابقة عبر حساب الطالب (أو بريده) والكورس.
 */
export async function applyAutoFlags(
  admin: ReturnType<typeof createAdminClient>,
  rows: FinancePayment[],
): Promise<FinancePayment[]> {
  if (rows.length === 0) return rows;

  const enrollmentIds = rows
    .map((r) => r.enrollment_id)
    .filter((v): v is string => Boolean(v));

  const [certRes, surveyRes, profileRes, courseRes, enrollRes, allEnrollRes] =
    await Promise.all([
      admin
        .from("certificates")
        .select("user_id,course_id,student_email,status,revoked_at,certificate_type")
        .eq("status", "issued")
        .is("revoked_at", null)
        .limit(5000),
      admin
        .from("student_surveys")
        .select(
          "user_id,course_id,student_email,rating,general_survey_completed,detailed_survey_completed",
        )
        .limit(5000),
      admin.from("profiles").select("id,email,role,is_mm_team").limit(5000),
      admin.from("courses").select("id,course_code"),
      enrollmentIds.length
        ? admin.from("enrollments").select("id,user_id").in("id", enrollmentIds)
        : Promise.resolve({ data: [] as Array<Record<string, unknown>> }),
      admin
        .from("enrollments")
        .select("user_id,course_id,status")
        .in("status", ["active", "completed", "expired", "suspended"])
        .limit(5000),
    ]);

  const lower = (v: unknown) => String(v ?? "").trim().toLowerCase();

  // مفاتيح الشهادات: على مستوى الكورس، ومع المرحلة (fundamental / advanced).
  const certKeys = new Set<string>();
  for (const c of (certRes.data ?? []) as Array<Record<string, unknown>>) {
    const stage = lower(c.certificate_type);
    const add = (base: string) => {
      certKeys.add(base);
      if (stage) certKeys.add(`${base}|${stage}`);
    };
    if (c.user_id) add(`u:${c.user_id}|${c.course_id}`);
    if (c.student_email) add(`e:${lower(c.student_email)}|${c.course_id}`);
  }

  const enrolledKeys = new Set<string>();
  for (const e of (allEnrollRes.data ?? []) as Array<Record<string, unknown>>) {
    enrolledKeys.add(`${e.user_id}|${e.course_id}`);
  }

  const surveyKeys = new Set<string>();
  for (const sv of (surveyRes.data ?? []) as Array<Record<string, unknown>>) {
    const done =
      sv.rating != null ||
      sv.general_survey_completed === true ||
      sv.detailed_survey_completed === true;
    if (!done) continue;
    if (sv.user_id) surveyKeys.add(`u:${sv.user_id}|${sv.course_id}`);
    if (sv.student_email)
      surveyKeys.add(`e:${lower(sv.student_email)}|${sv.course_id}`);
  }

  const userByEmail = new Map<string, string>();
  const trainerIds = new Set<string>();
  const mmTeamIds = new Set<string>();
  for (const pr of (profileRes.data ?? []) as Array<Record<string, unknown>>) {
    if (pr.email) userByEmail.set(lower(pr.email), String(pr.id));
    if (lower(pr.role) === "instructor") trainerIds.add(String(pr.id));
    if (pr.is_mm_team === true) mmTeamIds.add(String(pr.id));
  }

  const courseByCode = new Map<string, string>();
  for (const c of (courseRes.data ?? []) as Array<Record<string, unknown>>) {
    if (c.course_code) courseByCode.set(String(c.course_code), String(c.id));
  }

  const userByEnrollment = new Map<string, string>();
  for (const e of (enrollRes.data ?? []) as Array<Record<string, unknown>>) {
    userByEnrollment.set(String(e.id), String(e.user_id));
  }

  /** نوع حساب صاحب الدفعة (بالـ user_id أو أي إيميل مكتوب في الدفعة). */
  const accountTypeOf = (p: FinancePayment): FinancePayment["account_type"] => {
    const ids = new Set<string>();
    const direct =
      (p.enrollment_id ? userByEnrollment.get(p.enrollment_id) : undefined) ??
      (p as FinancePayment & { user_id?: string | null }).user_id;
    if (direct) ids.add(direct);
    for (const em of (p.email ?? "").toLowerCase().match(EMAIL_RE) ?? []) {
      const uid = userByEmail.get(em);
      if (uid) ids.add(uid);
    }
    if (ids.size === 0) return null;
    if ([...ids].some((u) => trainerIds.has(u))) return "instructor";
    if ([...ids].some((u) => mmTeamIds.has(u))) return "mm_team";
    return "student";
  };

  return rows.map((p) => {
    const courseId =
      p.course_id ?? (p.course_code ? courseByCode.get(p.course_code) : undefined);
    if (!courseId)
      return {
        ...p,
        account_type: accountTypeOf(p),
        certificate_issued: false,
        survey_done: false,
        account_status: "none",
      };

    const emails = (p.email ?? "").toLowerCase().match(EMAIL_RE) ?? [];
    const userIds = new Set<string>();
    const direct =
      (p.enrollment_id ? userByEnrollment.get(p.enrollment_id) : undefined) ??
      (p as FinancePayment & { user_id?: string | null }).user_id;
    if (direct) userIds.add(direct);
    for (const em of emails) {
      const uid = userByEmail.get(em);
      if (uid) userIds.add(uid);
    }

    const keys = [
      ...[...userIds].map((u) => `u:${u}|${courseId}`),
      ...emails.map((em) => `e:${em}|${courseId}`),
    ];

    // الكورس بمرحلتين: الشهادة تُقرأ للمرحلة نفسها (أساسيات / متقدم).
    const stage = stageOfPayment(p);
    const certKeysToCheck =
      stage === "other" ? keys : keys.map((k) => `${k}|${stage}`);

    const accountStatus: FinancePayment["account_status"] =
      userIds.size === 0
        ? "none"
        : [...userIds].some((u) => enrolledKeys.has(`${u}|${courseId}`))
          ? "enrolled"
          : "registered";

    return {
      ...p,
      certificate_issued: certKeysToCheck.some((k) => certKeys.has(k)),
      survey_done: keys.some((k) => surveyKeys.has(k)),
      account_status: accountStatus,
      account_type: accountTypeOf(p),
    };
  });
}

/*
 * «أسعار الكورسات الأساسية» مربوطة بأسعار الكورسات في «قوائم الشات والأسعار»:
 * كل كورس (أو كل نوع اشتراك: أساسيات / متقدم / متكامل) + السعر العام لرحلة اليوم الواحد.
 * السعر الأساسي = السعر قبل الخصم (original_price) وإلا السعر الحالي.
 */
async function loadChatPriceList(
  admin: ReturnType<typeof createAdminClient>,
): Promise<FinancePriceItem[]> {
  const [{ data: courses }, { data: variants }, { data: prices }, { data: oneDay }] =
    await Promise.all([
      admin
        .from("whatsapp_courses")
        .select("id,title,whatsapp_label,course_key,has_variants,is_active,sort_order")
        .eq("is_active", true)
        .order("sort_order"),
      admin
        .from("whatsapp_course_variants")
        .select("id,course_id,title,title_en,is_active,sort_order")
        .eq("is_active", true)
        .order("sort_order"),
      admin
        .from("whatsapp_course_prices")
        .select("course_id,variant_id,currency_code,current_price,original_price,offer_label,offer_active,offer_start,offer_end,is_active,sort_order")
        .eq("is_active", true)
        .order("sort_order"),
      admin
        .from("whatsapp_oneday_prices")
        .select("course_id,lesson_id,currency_code,current_price,original_price,offer_label,offer_active,offer_start,offer_end,is_active,sort_order")
        .eq("is_active", true)
        .is("lesson_id", null)
        .order("sort_order"),
    ]);

  const basePrice = (r: Record<string, unknown>) => {
    const original = r.original_price == null ? NaN : Number(r.original_price);
    if (Number.isFinite(original) && original > 0) return original;
    const current = Number(r.current_price);
    return Number.isFinite(current) && current > 0 ? current : null;
  };
  const pick = (rows: Array<Record<string, unknown>>, code: string) => {
    const row = rows.find((r) => String(r.currency_code).toUpperCase() === code);
    return row ? basePrice(row) : null;
  };
  const nowMs = Date.now();
  // Offer with a fixed price written in the chat price menus (e.g. «عرض خاص» 80 instead of 120).
  const fixedOffers = (rows: Array<Record<string, unknown>>): FinanceFixedOffer[] => {
    const out: FinanceFixedOffer[] = [];
    for (const r of rows) {
      const label = String(r.offer_label ?? "").trim();
      if (!r.offer_active || !label) continue;
      const start = r.offer_start ? new Date(String(r.offer_start)).getTime() : NaN;
      const end = r.offer_end ? new Date(String(r.offer_end)).getTime() : NaN;
      if (Number.isFinite(start) && start > nowMs) continue;
      if (Number.isFinite(end) && end <= nowMs) continue;
      const current = Number(r.current_price);
      const original = r.original_price == null ? NaN : Number(r.original_price);
      if (!Number.isFinite(current) || current <= 0) continue;
      if (!Number.isFinite(original) || original <= current) continue;
      out.push({ label, currency: String(r.currency_code).toUpperCase(), price: current });
    }
    return out;
  };
  const toItem = (
    code: string,
    label: string,
    rows: Array<Record<string, unknown>>,
    sort: number,
  ): FinancePriceItem => ({
    code,
    label,
    course_code: null,
    price_egp: pick(rows, "EGP"),
    price_sar: pick(rows, "SAR"),
    price_usd: pick(rows, "USD"),
    sort_order: sort,
    fixed_offers: fixedOffers(rows),
  });

  const items: FinancePriceItem[] = [];
  let sort = 0;
  for (const c of (courses ?? []) as Array<Record<string, unknown>>) {
    const name = String(c.whatsapp_label || c.title || c.course_key || "");
    const coursePrices = ((prices ?? []) as Array<Record<string, unknown>>).filter(
      (p) => String(p.course_id) === String(c.id),
    );
    const courseVariants = ((variants ?? []) as Array<Record<string, unknown>>).filter(
      (v) => String(v.course_id) === String(c.id),
    );

    if (c.has_variants && courseVariants.length) {
      for (const v of courseVariants) {
        const rows = coursePrices.filter((p) => String(p.variant_id) === String(v.id));
        items.push(toItem(`${c.id}:${v.id}`, `${name} — ${String(v.title_en || v.title || "")}`, rows, sort++));
      }
    } else {
      const rows = coursePrices.filter((p) => !p.variant_id);
      items.push(toItem(`${c.id}:main`, name, rows, sort++));
    }

    const oneDayRows = ((oneDay ?? []) as Array<Record<string, unknown>>).filter(
      (p) => String(p.course_id) === String(c.id),
    );
    if (oneDayRows.length) {
      items.push(toItem(`${c.id}:oneday`, `${name} — رحلة يوم واحد`, oneDayRows, sort++));
    }
  }

  return items.filter(
    (i) => i.price_egp != null || i.price_sar != null || i.price_usd != null,
  );
}

/** «YYYY-MM» + عدد شهور. */
function addMonths(monthKey: string, n: number): string {
  const [y, m] = monthKey.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

export async function getFinanceData(): Promise<FinanceData> {
  await requireAdmin();
  const admin = createAdminClient();

  const [
    pathsRes,
    coursesRes,
    paymentsRes,
    offersRes,
    pricesRes,
    ratesRes,
    expensesRes,
    incomeRes,
    servicesRes,
    salaryMonthsRes,
    chargesRes,
  ] = await Promise.all([
    admin
      .from("career_paths")
      .select("id,title,title_ar,display_order,is_active")
      .order("display_order"),
    admin
      .from("courses")
      .select("id,course_code,title,title_ar,career_path_id,level"),
    admin
      .from("finance_payments")
      .select("*")
      .order("paid_at", { ascending: false, nullsFirst: false })
      .order("created_at", { ascending: false }),
    admin.from("finance_offers").select("*").order("sort_order"),
    loadChatPriceList(admin),
    admin.from("finance_exchange_rates").select("*"),
    admin
      .from("finance_expenses")
      .select("*")
      .order("start_month", { ascending: false }),
    admin
      .from("finance_other_income")
      .select("*")
      .order("month", { ascending: false }),
    admin.from("finance_services").select("*").order("sort_order"),
    // المرتبات الشهرية (قبل تشغيل ملف SQL الخاص بها يرجع خطأ ونكمل بدونها).
    admin.from("finance_salary_months").select("expense_id,month,amount,paid_on,notes"),
    // الخصومات الفعلية لكل مصروف (قبل تشغيل ملف SQL الخاص بها يرجع خطأ ونكمل بدونها).
    admin
      .from("finance_expense_charges")
      .select("id,expense_id,charge_date,amount,currency,fx_rate,amount_egp,note,source_ref")
      .order("charge_date", { ascending: true }),
  ]);

  const chargesByExpense = new Map<string, ExpenseCharge[]>();
  if (!chargesRes.error) {
    for (const r of (chargesRes.data ?? []) as Array<Record<string, unknown>>) {
      const key = String(r.expense_id);
      const list = chargesByExpense.get(key) ?? [];
      list.push({
        id: String(r.id),
        charge_date: String(r.charge_date).slice(0, 10),
        amount: num(r.amount),
        currency: String(r.currency ?? "USD"),
        fx_rate: r.fx_rate == null ? null : num(r.fx_rate),
        amount_egp: num(r.amount_egp),
        note: (r.note as string | null) ?? null,
        source_ref: (r.source_ref as string | null) ?? null,
      });
      chargesByExpense.set(key, list);
    }
  }

  // مرتب كل شهر المكتوب يدويًا: expense_id → (YYYY-MM → صف)
  const salaryOverrides = new Map<string, Map<string, Record<string, unknown>>>();
  if (!salaryMonthsRes.error) {
    for (const r of (salaryMonthsRes.data ?? []) as Array<Record<string, unknown>>) {
      const key = String(r.expense_id);
      const map = salaryOverrides.get(key) ?? new Map<string, Record<string, unknown>>();
      map.set(String(r.month).slice(0, 7), r);
      salaryOverrides.set(key, map);
    }
  }

  const courses = (coursesRes.data ?? []) as Array<Record<string, unknown>>;

  const paths: FinancePathTab[] = (
    (pathsRes.data ?? []) as Array<Record<string, unknown>>
  ).map((path) => ({
    id: String(path.id),
    title: String(path.title_ar || path.title || "مسار"),
    courses: courses
      .filter((c) => c.career_path_id === path.id && c.course_code)
      .map((c) => ({
        id: String(c.id),
        code: String(c.course_code),
        title: String(c.title_ar || c.title || c.course_code),
        split: c.level === "split",
      })),
  }));

  const rates: FinanceRates = { ...DEFAULT_RATES };
  for (const r of (ratesRes.data ?? []) as Array<Record<string, unknown>>) {
    rates[String(r.currency)] = num(r.rate_to_egp) || 1;
  }

  const today = new Date().toISOString().slice(0, 10);

  const services: FinanceService[] = (
    (servicesRes.data ?? []) as Array<Record<string, unknown>>
  ).map((sv) => ({
    id: String(sv.id),
    name: String(sv.name),
    category: (sv.category as ExpenseCategory) ?? "platform",
    amount: sv.amount == null ? null : num(sv.amount),
    currency: String(sv.currency ?? "USD"),
    billing_period: (sv.billing_period as BillingPeriod) ?? "monthly",
    started_on: (sv.started_on as string | null) ?? null,
    stopped_on: (sv.stopped_on as string | null) ?? null,
    is_running: sv.is_running === true,
    next_renewal: (sv.next_renewal as string | null) ?? null,
    next_renewal_note: (sv.next_renewal_note as string | null) ?? null,
    last_payment_note: (sv.last_payment_note as string | null) ?? null,
    notes: (sv.notes as string | null) ?? null,
    sort_order: num(sv.sort_order),
  }));
  const serviceById = new Map(services.map((sv) => [sv.id, sv]));

  const expensesByYear: Record<string, number> = {};
  const expensesByMonth: Record<string, number> = {};
  const expenses: FinanceExpense[] = (
    (expensesRes.data ?? []) as Array<Record<string, unknown>>
  ).map((e) => {
    const service = e.service_id ? serviceById.get(String(e.service_id)) : null;

    const base = service
      ? {
          start: service.started_on ?? (e.start_month as string),
          period: service.billing_period,
          amount: service.amount ?? 0,
          currency: service.currency,
          running: service.is_running,
          fixedCount: null,
          stoppedOn: service.stopped_on,
        }
      : {
          start: e.start_month as string,
          period: ((e.billing_period as BillingPeriod) ?? "monthly") as BillingPeriod,
          amount: num(e.monthly_amount),
          currency: String(e.currency ?? "EGP"),
          running: e.is_running === true,
          fixedCount: num(e.months_count) || 1,
          stoppedOn: null,
        };

    // سعر التحويل المكتوب في الصف نفسه (يوم الخصم) له الأولوية على السعر العام.
    const fxRate = !service && num(e.fx_rate) > 0 ? num(e.fx_rate) : null;
    const rowRates = fxRate ? { ...rates, [base.currency]: fxRate } : rates;
    let totals = computeExpenseTotals(base, today, rowRates);

    // المرتبات: شهر بشهر من البداية حتى الشهر الحالي (أو شهر التوقف)، بالمبلغ المكتوب لكل شهر
    // أو المبلغ الشهري الأساسي، فتكون الأرقام في التقارير = جدول المرتبات بالظبط.
    let salaryMonths: SalaryMonth[] | undefined;
    if (!service && e.category === "salary" && base.start) {
      const startKey = String(base.start).slice(0, 7);
      const stopped = base.running
        ? today.slice(0, 7)
        : (e.end_month as string | null)
          ? String(e.end_month).slice(0, 7)
          : addMonths(startKey, Math.max(1, num(e.months_count) || 1) - 1);
      const endKey = stopped < startKey ? startKey : stopped;
      const overrides = salaryOverrides.get(String(e.id));
      salaryMonths = [];
      const byMonth: Record<string, number> = {};
      const byYear: Record<string, number> = {};
      let totalAmount = 0;
      let totalEgp = 0;
      for (let mk = startKey, guard = 0; mk <= endKey && guard < 600; mk = addMonths(mk, 1), guard++) {
        const o = overrides?.get(mk);
        const custom = o?.amount != null && o.amount !== "";
        const amount = custom ? num(o!.amount) : base.amount;
        const egp = toEgp(amount, base.currency, rowRates);
        salaryMonths.push({
          month: mk,
          amount,
          custom,
          paid_on: (o?.paid_on as string | null) ?? null,
          notes: (o?.notes as string | null) ?? null,
        });
        totalAmount += amount;
        totalEgp += egp;
        byMonth[mk] = Math.round(((byMonth[mk] ?? 0) + egp) * 100) / 100;
        const y = mk.slice(0, 4);
        byYear[y] = Math.round(((byYear[y] ?? 0) + egp) * 100) / 100;
      }
      salaryMonths.reverse();
      totals = {
        ...totals,
        count: salaryMonths.length,
        totalAmount: Math.round(totalAmount * 100) / 100,
        totalEgp: Math.round(totalEgp * 100) / 100,
        byMonth,
        byYear,
      };
    }

    // الخصومات الفعلية: لو موجودة، هي المرجع الوحيد للإجمالي والشهور (بدل «المبلغ كل دورة»)
    // علشان نفس الخدمة ما تتحسبش مرتين.
    const charges = e.category === "salary" ? undefined : chargesByExpense.get(String(e.id));
    let chargeCurrency: string | null = null;
    let chargeRange: { first: string; last: string } | null = null;
    if (charges && charges.length > 0) {
      const byMonth: Record<string, number> = {};
      const byYear: Record<string, number> = {};
      let totalEgp = 0;
      let totalAmount = 0;
      const currencies = new Set(charges.map((c) => c.currency));
      for (const c of charges) {
        totalEgp += c.amount_egp;
        totalAmount += c.amount;
        const mk = c.charge_date.slice(0, 7);
        byMonth[mk] = Math.round(((byMonth[mk] ?? 0) + c.amount_egp) * 100) / 100;
        const y = c.charge_date.slice(0, 4);
        byYear[y] = Math.round(((byYear[y] ?? 0) + c.amount_egp) * 100) / 100;
      }
      chargeCurrency = currencies.size === 1 ? charges[0].currency : "EGP";
      chargeRange = { first: charges[0].charge_date, last: charges[charges.length - 1].charge_date };
      totals = {
        ...totals,
        count: charges.length,
        totalAmount: Math.round((currencies.size === 1 ? totalAmount : totalEgp) * 100) / 100,
        totalEgp: Math.round(totalEgp * 100) / 100,
        byMonth,
        byYear,
      };
    }

    // المصروف اليومي (مثل الإعلانات): الصرف لكل يوم، لحساب فترات العروض باليوم بدل نصيب الشهر.
    let byDay: Record<string, number> | undefined;
    if (charges && charges.length > 0) {
      byDay = {};
      for (const c of charges) {
        byDay[c.charge_date] = Math.round(((byDay[c.charge_date] ?? 0) + c.amount_egp) * 100) / 100;
      }
    } else if (base.period === "daily") {
      const perCharge = toEgp(base.amount, base.currency, rowRates);
      byDay = {};
      for (const d of expenseCharges(base, today)) {
        byDay[d] = Math.round(((byDay[d] ?? 0) + perCharge) * 100) / 100;
      }
    }
    for (const [y, v] of Object.entries(totals.byYear)) {
      expensesByYear[y] = Math.round(((expensesByYear[y] ?? 0) + v) * 100) / 100;
    }
    for (const [m, v] of Object.entries(totals.byMonth)) {
      expensesByMonth[m] = Math.round(((expensesByMonth[m] ?? 0) + v) * 100) / 100;
    }

    return {
      id: String(e.id),
      payee: service ? service.name : String(e.payee),
      start_month: chargeRange ? chargeRange.first : base.start,
      end_month: chargeRange
        ? base.running
          ? null
          : chargeRange.last
        : service
          ? service.stopped_on
          : ((e.end_month as string | null) ?? null),
      months_count: totals.count,
      currency: chargeCurrency ?? base.currency,
      monthly_amount: base.amount,
      total_amount: totals.totalAmount,
      total_egp: totals.totalEgp,
      fx_rate: fxRate,
      notes: (e.notes as string | null) ?? null,
      category: service
        ? service.category
        : ((e.category as ExpenseCategory) ?? "other"),
      billing_period: base.period,
      is_running: base.running,
      service_id: service ? service.id : null,
      service_name: service ? service.name : null,
      by_month: totals.byMonth,
      by_day: byDay,
      job_title: (e.job_title as string | null) ?? null,
      salary_months: salaryMonths,
      charges,
    };
  });

  // حسابات فريق العمل لا تظهر في المدفوعات ولا التقارير ولا الأعداد.
  const internalAccounts = await getInternalAccounts();
  const internalIds = new Set(internalAccounts.ids);
  const internalEmails = new Set(internalAccounts.emails);
  const isInternalPayment = (row: Record<string, unknown>) => {
    if (row.user_id && internalIds.has(String(row.user_id))) return true;
    const emails =
      String(row.email ?? "").toLowerCase().match(/[^\s,&;]+@[^\s,&;]+\.[^\s,&;]+/g) ?? [];
    return emails.some((e) => internalEmails.has(e));
  };

  return {
    paths,
    payments: await applyAutoFlags(
      admin,
      ((paymentsRes.data ?? []) as Array<Record<string, unknown>>)
        .filter((row) => !isInternalPayment(row))
        .map(mapPayment),
    ),
    offers: ((offersRes.data ?? []) as Array<Record<string, unknown>>).map(
      (o) => ({
        id: String(o.id),
        name: String(o.name),
        discount_percent: num(o.discount_percent),
        sort_order: num(o.sort_order),
        is_active: o.is_active !== false,
        starts_at: (o.starts_at as string | null) ?? null,
        ends_at: (o.ends_at as string | null) ?? null,
      }),
    ),
    priceItems: pricesRes,
    rates,
    expenses,
    services,
    expensesByYear,
    expensesByMonth,
    otherIncome: ((incomeRes.data ?? []) as Array<Record<string, unknown>>).map(
      (i) => ({
        ...(i as unknown as FinanceOtherIncome),
        amount: num(i.amount),
        my_percent: i.my_percent == null ? null : num(i.my_percent),
        extra_profit: num(i.extra_profit),
        total_egp: num(i.total_egp),
      }),
    ),
  };
}
