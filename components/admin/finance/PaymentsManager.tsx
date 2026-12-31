"use client";

import { Fragment, useMemo, useRef, useState } from "react";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Plus,
  Search,
  Trash2,
} from "lucide-react";

import {
  createPayment,
  deleteOffer,
  deleteOtherIncome,
  deletePayment,
  saveExchangeRate,
  saveUsdSarRate,
  saveOffer,
  saveOtherIncome,
  updatePayment,
} from "@/lib/actions/admin/finance";
import type { FinanceData } from "@/lib/finance/queries";
import type { InstallmentPaymentPatch } from "@/lib/actions/admin/installments";
import PaymentInstallmentsPanel from "./PaymentInstallmentsPanel";
import { riyadhDateIso, type InstallmentItem, type InstallmentSummary } from "@/lib/finance/installments-shared";
import { restoreSuspendedCourse } from "@/lib/actions/admin/late-notices";
import { applyOfferPercentToAll, saveOfferMeta } from "@/lib/actions/admin/price-table";
import { computeOfferPerformance, riyadhDate } from "./offer-performance";
import {
  JOURNEY_KIND_LABELS,
  PAYMENT_STATUS_LABELS,
  stageOfPayment,
  type FinanceExpense,
  type FinanceOffer,
  type FinanceOtherIncome,
  type FinancePayment,
  type FinanceRates,
} from "@/lib/finance/shared";

import EditableCell, { type CellType } from "./EditableCell";

const fmt = (n: number) =>
  new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(n);

const CURRENCY_OPTIONS = [
  { value: "EGP", label: "جنيه EGP" },
  { value: "SAR", label: "ريال SAR" },
  { value: "USD", label: "دولار $" },
];

const STATUS_OPTIONS = (
  Object.keys(PAYMENT_STATUS_LABELS) as Array<keyof typeof PAYMENT_STATUS_LABELS>
).map((k) => ({ value: k, label: PAYMENT_STATUS_LABELS[k] }));

type Col = {
  key: keyof FinancePayment;
  label: string;
  type: CellType;
  width: number;
  options?: Array<{ value: string; label: string }>;
  readOnly?: boolean;
  offers?: boolean;
  auto?: boolean;
  csdOnly?: boolean;
};

const COLUMNS: Col[] = [
  { key: "student_name", label: "الاسم", type: "text", width: 170 },
  { key: "certificate_name", label: "الاسم في الشهادة", type: "text", width: 160 },
  { key: "email", label: "البريد", type: "text", width: 200 },
  { key: "phone", label: "الهاتف", type: "text", width: 130 },
  { key: "nationality", label: "الجنسية", type: "text", width: 90 },
  { key: "country", label: "بلد الإقامة", type: "text", width: 90 },
  { key: "edition_code", label: "الإصدار", type: "text", width: 90 },
  {
    key: "journey_kind",
    label: "نوع الرحلة",
    type: "select",
    width: 120,
    options: (
      ["fundamental", "advanced", "integrated", "one_day"] as const
    ).map((value) => ({ value, label: JOURNEY_KIND_LABELS[value] })),
  },
  {
    key: "delivery_type",
    label: "النوع",
    type: "select",
    width: 100,
    options: [
      { value: "", label: "—" },
      { value: "recorded", label: "مسجل" },
      { value: "interactive", label: "تفاعلي" },
    ],
  },
  { key: "offer_label", label: "العرض / الخصم", type: "text", width: 200, offers: true },
  { key: "list_price", label: "السعر الأصلي", type: "number", width: 90 },
  { key: "currency", label: "العملة", type: "select", width: 110, options: CURRENCY_OPTIONS },
  { key: "amount_total", label: "السعر بعد الخصم", type: "number", width: 100 },
  { key: "amount_paid", label: "المدفوع", type: "number", width: 90 },
  { key: "amount_egp", label: "بالجنيه", type: "number", width: 90, readOnly: true },
  { key: "payment_status", label: "حالة الدفع", type: "select", width: 120, options: STATUS_OPTIONS },
  { key: "paid_at", label: "تاريخ الدفع", type: "date", width: 130 },
  { key: "notes", label: "ملاحظات", type: "text", width: 260 },
  { key: "followup_date", label: "موعد المتابعة", type: "date", width: 130 },
  { key: "followup_reason", label: "سبب المتابعة", type: "text", width: 180 },
  { key: "followup_done", label: "تمت المتابعة", type: "bool", width: 70 },
  { key: "activation_key", label: "مفتاح التفعيل", type: "text", width: 130, csdOnly: true },
  { key: "email_sent", label: "أُرسل الإيميل", type: "bool", width: 70, csdOnly: true },
  { key: "expires_at", label: "تاريخ الانتهاء", type: "date", width: 130, csdOnly: true },
  { key: "certificate_issued", label: "الشهادة (تلقائي)", type: "bool", width: 70, auto: true },
  { key: "survey_done", label: "الاستبيان (تلقائي)", type: "bool", width: 70, auto: true },
];

type Props = Pick<
  FinanceData,
  "paths" | "payments" | "offers" | "priceItems" | "rates" | "otherIncome"
> & {
  /** لحساب مصروفات الإعلانات خلال فترة كل عرض. */
  expenses?: FinanceExpense[];
  /** صفوف كورساتها موقوفة (يظهر جنبها زر «إرجاع الكورس»). */
  suspendedPaymentIds?: string[];
  /** ملخص الأقساط لكل صف (المدفوع/الإجمالي، القسط الجاي، متأخر؟). */
  installmentSummaries?: Record<string, InstallmentSummary>;
};

export default function PaymentsManager(props: Props) {
  const [payments, setPayments] = useState<FinancePayment[]>(props.payments);
  const [income, setIncome] = useState<FinanceOtherIncome[]>(props.otherIncome);
  const [offers, setOffers] = useState<FinanceOffer[]>(props.offers);
  const [rates, setRates] = useState<FinanceRates>(props.rates);

  const [tab, setTab] = useState<string>(props.paths[0]?.id ?? "other");
  const [courseTab, setCourseTab] = useState<string>("all");
  const [stageFilter, setStageFilter] = useState<"all" | "fundamental" | "advanced">("all");
  const [showPricing, setShowPricing] = useState(false);
  const [message, setMessage] = useState("");

  // العروض: قائمة العروض + أي عرض كُتب في جدول المدفوعات (يظهر فورًا كاختيار لأي طالب آخر).
  const offerNames = [
    ...new Set(
      [
        ...offers.filter((o) => o.is_active).map((o) => o.name),
        ...payments.map((p) => String(p.offer_label ?? "")),
      ]
        .map((name) => name.trim())
        .filter((name) => name && !name.startsWith("مكافأة")),
    ),
  ];

  /* ---------- الإحصائيات ---------- */
  const stats = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10);
    const month = today.slice(0, 7);
    const paymentsIncome = payments.reduce((s, p) => s + p.amount_egp, 0);
    const otherTotal = income.reduce((s, i) => s + i.total_egp, 0);
    const monthIncome = payments
      .filter((p) => (p.paid_at ?? "").startsWith(month))
      .reduce((s, p) => s + p.amount_egp, 0);
    return {
      total: paymentsIncome,
      other: otherTotal,
      count: payments.length,
      monthIncome,
      unpaid: payments.filter((p) => p.payment_status !== "paid").length,
      due: payments.filter(
        (p) => !p.followup_done && p.followup_date && p.followup_date <= today,
      ).length,
    };
  }, [payments, income]);

  /* ---------- الصفوف المعروضة ---------- */
  const knownCodes = useMemo(
    () => new Set(props.paths.flatMap((p) => p.courses.map((c) => c.code))),
    [props.paths],
  );
  const unassigned = payments.filter(
    (p) => !p.course_code || !knownCodes.has(p.course_code),
  );

  const activePath = props.paths.find((p) => p.id === tab);

  const rows = useMemo(() => {
    if (tab === "unassigned") return unassigned;
    if (!activePath) return [];
    const codes = activePath.courses.map((c) => c.code);
    const activeCourse = activePath.courses.find((c) => c.code === courseTab);
    return payments.filter((p) => {
      if (!p.course_code) return false;
      if (courseTab === "all" ? !codes.includes(p.course_code) : p.course_code !== courseTab)
        return false;
      // كورس بمرحلتين: فلتر الأساسيات / المتقدم
      if (activeCourse?.split && stageFilter !== "all") {
        if (stageOfPayment(p) !== stageFilter) return false;
      }
      return true;
    });
  }, [tab, activePath, courseTab, stageFilter, payments, unassigned]);

  const tableScrollRef = useRef<HTMLDivElement | null>(null);

  // direction: 1 = الأعمدة السابقة (يمين)، -1 = الأعمدة التالية (يسار) في اتجاه RTL.
  const scrollTable = (direction: 1 | -1) => {
    const el = tableScrollRef.current;
    if (!el) return;
    el.scrollBy({ left: direction * el.clientWidth * 0.7, behavior: "smooth" });
  };

  // بحث سريع داخل الجدول (الاسم / الهاتف / البريد / الإصدار / الملاحظات).
  const [search, setSearch] = useState("");
  // فلتر نوع الحساب (فريق MM والأدمن مستبعدون من المدفوعات أصلًا).
  const [accountFilter, setAccountFilter] = useState<"all" | "student" | "instructor" | "mm_team" | "none">("all");
  const visibleRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const byType =
      accountFilter === "all"
        ? rows
        : rows.filter((p) =>
            accountFilter === "none" ? !p.account_type : p.account_type === accountFilter,
          );
    if (!q) return byType;
    return byType.filter((p) =>
      [p.student_name, p.certificate_name, p.phone, p.email, p.edition_code, p.notes]
        .join(" ")
        .toLowerCase()
        .includes(q),
    );
  }, [rows, search, accountFilter]);

  const notRegistered = rows.filter((p) => p.account_status === "none").length;

  // أعمدة مفتاح التفعيل والإيميل وتاريخ الانتهاء تخص كورس CSD فقط.
  const columns = COLUMNS.filter(
    (c) => !c.csdOnly || (Boolean(activePath) && courseTab === "CSD"),
  );

  /* ---------- العمليات ---------- */
  const flash = (text: string) => {
    setMessage(text);
    setTimeout(() => setMessage(""), 4000);
  };

  // الكورسات الموقوفة: الإرجاع يدوي بس من هنا.
  const [suspendedIds, setSuspendedIds] = useState<Set<string>>(
    () => new Set(props.suspendedPaymentIds ?? []),
  );
  const [restoring, setRestoring] = useState<string | null>(null);
  const restoreCourse = async (p: FinancePayment) => {
    if (
      !window.confirm(
        `إرجاع الكورس الموقوف لـ ${p.student_name ?? "الطالب"}؟ (اتأكدي إنك سجّلتي الدفع الأول)`,
      )
    )
      return;
    setRestoring(p.id);
    const result = await restoreSuspendedCourse(p.id);
    setRestoring(null);
    flash(result.message || (result.success ? "تم" : "تعذر الإرجاع"));
    if (result.success || result.restored === 0) {
      setSuspendedIds((prev) => {
        const next = new Set(prev);
        for (const x of payments)
          if (
            x.id === p.id ||
            (x.enrollment_id && x.enrollment_id === p.enrollment_id) ||
            (x.email && x.email === p.email && x.course_id === p.course_id)
          )
            next.delete(x.id);
        return next;
      });
    }
  };

  // نظام الأقساط: لوحة مفتوحة تحت صف واحد.
  const [installmentsOpen, setInstallmentsOpen] = useState<string | null>(null);
  const [summaries, setSummaries] = useState<Record<string, InstallmentSummary>>(props.installmentSummaries ?? {});

  // بعد حفظ الأقساط: تحديث الملخص على زرار «أقساط» لكل صفوف نفس الاشتراك.
  const applyInstallmentSummary = (paymentId: string, items: InstallmentItem[]) => {
    const today = riyadhDateIso();
    const pending = items.filter((it) => it.status !== "paid");
    const summary: InstallmentSummary = {
      paid: items.length - pending.length,
      total: items.length,
      nextDue: pending.map((it) => it.due_date).sort()[0] ?? null,
      late: pending.some((it) => it.due_date < today || it.late_stage != null),
    };
    const base = payments.find((p) => p.id === paymentId);
    setSummaries((prev) => {
      const next = { ...prev };
      for (const p of payments) {
        if (p.id === paymentId || (base?.enrollment_id && p.enrollment_id === base.enrollment_id)) {
          if (items.length) next[p.id] = summary;
          else delete next[p.id];
        }
      }
      return next;
    });
  };
  const applyInstallmentPatches = (patches: InstallmentPaymentPatch[]) => {
    const byId = new Map(patches.map((x) => [x.id, x]));
    setPayments((prev) => prev.map((p) => (byId.has(p.id) ? { ...p, ...byId.get(p.id)! } : p)));
  };

  const saveCell = async (
    id: string,
    key: string,
    value: string | number | boolean | null,
  ) => {
    const result = await updatePayment(id, { [key]: value });
    if (!result.success || !result.data) {
      flash(result.message || "تعذر الحفظ");
      return false;
    }
    setPayments((prev) => prev.map((p) => (p.id === id ? result.data! : p)));
    return true;
  };

  const addRow = async () => {
    const code =
      courseTab !== "all"
        ? courseTab
        : (activePath?.courses[0]?.code ?? null);
    const result = await createPayment({ course_code: code });
    if (!result.success || !result.data) {
      flash(result.message || "تعذر الإضافة");
      return;
    }
    setPayments((prev) => [result.data!, ...prev]);
  };

  const removeRow = async (id: string) => {
    if (!window.confirm("حذف هذا السجل نهائيًا؟")) return;
    const result = await deletePayment(id);
    if (!result.success) return flash(result.message || "تعذر الحذف");
    setPayments((prev) => prev.filter((p) => p.id !== id));
  };

  return (
    <div className="space-y-5">
      {/* الإحصائيات */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
        <Stat label="دخل الاشتراكات (جنيه)" value={fmt(stats.total)} accent />
        <Stat label="دخل بيع البرامج (جنيه)" value={fmt(stats.other)} />
        <Stat label="دخل هذا الشهر" value={fmt(stats.monthIncome)} />
        <Stat label="عدد الاشتراكات" value={String(stats.count)} />
        <Stat label="غير مكتمل الدفع" value={String(stats.unpaid)} />
        <Stat label="متابعات مستحقة" value={String(stats.due)} warn={stats.due > 0} />
      </div>

      {message ? (
        <p className="rounded-lg border border-red-200 bg-red-50 p-2 text-xs font-semibold text-red-700">
          {message}
        </p>
      ) : null}

      {/* تبويبات المسارات */}
      <div className="flex flex-wrap gap-2">
        {props.paths.map((p) => (
          <TabButton
            key={p.id}
            active={tab === p.id}
            onClick={() => {
              setTab(p.id);
              setCourseTab("all");
            }}
          >
            {p.title}
          </TabButton>
        ))}
        {unassigned.length > 0 ? (
          <TabButton active={tab === "unassigned"} onClick={() => setTab("unassigned")}>
            غير مصنّف ({unassigned.length})
          </TabButton>
        ) : null}
        <TabButton active={tab === "other"} onClick={() => setTab("other")} gold>
          أرباح بيع البرامج / دخل آخر
        </TabButton>
      </div>

      {/* تبويبات الكورسات داخل المسار */}
      {activePath ? (
        <div className="flex flex-wrap gap-1.5">
          <SubTab
            active={courseTab === "all"}
            onClick={() => {
              setCourseTab("all");
              setStageFilter("all");
            }}
          >
            الكل
          </SubTab>
          {activePath.courses.map((c) => (
            <SubTab
              key={c.id}
              active={courseTab === c.code}
              onClick={() => {
                setCourseTab(c.code);
                setStageFilter("all");
              }}
            >
              {c.title}
            </SubTab>
          ))}
        </div>
      ) : null}

      {activePath?.courses.find((c) => c.code === courseTab)?.split ? (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-bold text-slate-500">المرحلة:</span>
          {(
            [
              ["all", "الاثنتان"],
              ["fundamental", "الأساسيات"],
              ["advanced", "المتقدم"],
            ] as const
          ).map(([key, label]) => (
            <SubTab
              key={key}
              active={stageFilter === key}
              onClick={() => setStageFilter(key)}
            >
              {label}
            </SubTab>
          ))}
        </div>
      ) : null}

      {tab === "other" ? (
        <OtherIncomeTable income={income} setIncome={setIncome} flash={flash} />
      ) : (
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 p-3">
            <p className="text-sm font-black text-[#07152E]">
              المشتركون ({visibleRows.length}
              {visibleRows.length !== rows.length ? ` من ${rows.length}` : ""}) — اضغط على أي خلية لتعديلها
              {notRegistered > 0 ? (
                <span className="mr-2 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-black text-amber-800">
                  {notRegistered} لم يسجّل في المنصة بعد
                </span>
              ) : null}
            </p>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="بحث بالاسم أو الهاتف أو الإصدار..."
                  className="h-9 w-64 rounded-lg border border-slate-200 bg-slate-50 pr-8 pl-2 text-xs outline-none focus:border-[#F7B548] focus:bg-white"
                />
              </div>

              <select
                value={accountFilter}
                onChange={(e) => setAccountFilter(e.target.value as typeof accountFilter)}
                className="h-9 rounded-lg border border-slate-200 bg-white px-2 text-xs font-bold text-[#07152E] outline-none focus:border-[#F7B548]"
                title="نوع الحساب"
              >
                <option value="all">كل أنواع الحسابات</option>
                <option value="student">طالب</option>
                <option value="instructor">مدرب</option>
                <option value="mm_team">MM Team</option>
                <option value="none">بدون حساب على المنصة</option>
              </select>

              {/* تنقل أفقي سريع بين أعمدة الجدول */}
              <div className="flex overflow-hidden rounded-lg border border-slate-200">
                <button
                  type="button"
                  onClick={() => scrollTable(1)}
                  title="الأعمدة السابقة"
                  className="flex h-9 w-9 items-center justify-center bg-white text-slate-600 hover:bg-slate-50"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => scrollTable(-1)}
                  title="الأعمدة التالية"
                  className="flex h-9 w-9 items-center justify-center border-r border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
              </div>

              <button
                type="button"
                onClick={addRow}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#07152E] px-3 py-2 text-xs font-bold text-[#F7B548]"
              >
                <Plus className="h-4 w-4" />
                إضافة اشتراك
              </button>
            </div>
          </div>

          <div ref={tableScrollRef} className="max-h-[70vh] overflow-auto">
            <table className="w-max min-w-full text-right">
              <thead className="sticky top-0 z-10 bg-slate-50">
                <tr className="border-b border-slate-200">
                  <th className="px-2 py-3 text-[11px] font-black text-slate-500">#</th>
                  <th className="whitespace-nowrap px-2 py-3 text-[11px] font-black text-slate-500">
                    في المنصة
                  </th>
                  <th className="whitespace-nowrap px-2 py-3 text-[11px] font-black text-slate-500">
                    نوع الحساب
                  </th>
                  <th className="whitespace-nowrap px-2 py-3 text-[11px] font-black text-slate-500">
                    الدفع
                  </th>
                  {columns.map((c) => (
                    <th
                      key={c.key}
                      className={`whitespace-nowrap px-2 py-3 text-[11px] font-black text-slate-500 ${
                        c.key === "student_name"
                          ? "sticky right-0 z-20 bg-slate-50 shadow-[-4px_0_6px_-4px_rgba(0,0,0,0.2)]"
                          : ""
                      }`}
                    >
                      {c.label}
                    </th>
                  ))}
                  <th className="px-2 py-3" />
                </tr>
              </thead>
              <tbody>
                {visibleRows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={columns.length + 5}
                      className="p-10 text-center text-sm text-slate-400"
                    >
                      لا توجد اشتراكات هنا بعد.
                    </td>
                  </tr>
                ) : (
                  visibleRows.map((p, idx) => (
                    <Fragment key={p.id}>
                    <tr
                      className={`border-b border-slate-100 hover:bg-slate-50/60 ${
                        p.account_status === "none" ? "bg-amber-50/70" : ""
                      }`}
                    >
                      <td className="px-2 py-1 text-xs text-slate-400">{idx + 1}</td>
                      <td className="whitespace-nowrap px-2 py-1">
                        {p.account_status === "none" ? (
                          <span className="rounded-full bg-amber-200 px-2 py-0.5 text-[10px] font-black text-amber-900">
                            ⚠ لم يسجّل بعد
                          </span>
                        ) : p.account_status === "registered" ? (
                          <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-black text-slate-700">
                            حساب بلا اشتراك
                          </span>
                        ) : (
                          <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-black text-emerald-800">
                            مشترك ✓
                          </span>
                        )}
                        {p.is_reward && (
                          <span
                            className="mr-1 rounded-full bg-violet-100 px-2 py-0.5 text-[10px] font-black text-violet-800"
                            title={`${p.reward_reason ?? "مكافأة"}${p.reward_date ? ` — ${p.reward_date}` : ""}`}
                          >
                            🎁 مكافأة{p.reward_date ? ` · ${p.reward_date}` : ""}
                          </span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-2 py-1">
                        {p.account_type === "mm_team" ? (
                          <span className="rounded-full bg-[#FFF1D6] px-2 py-0.5 text-[10px] font-black text-[#07152E]">
                            MM Team
                          </span>
                        ) : p.account_type === "instructor" ? (
                          <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-black text-emerald-800">
                            مدرب
                          </span>
                        ) : p.account_type === "student" ? (
                          <span className="rounded-full bg-sky-50 px-2 py-0.5 text-[10px] font-black text-sky-700">
                            طالب
                          </span>
                        ) : (
                          <span className="text-[10px] font-bold text-slate-400">—</span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-2 py-1">
                        {p.is_reward ? (
                          <span className="text-[10px] font-bold text-slate-400">—</span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setInstallmentsOpen((cur) => (cur === p.id ? null : p.id))}
                            title={
                              p.payment_plan === "installments" && summaries[p.id]
                                ? `مدفوع ${summaries[p.id].paid} من ${summaries[p.id].total} أقساط${summaries[p.id].late ? " — فيه قسط متأخر" : ""}`
                                : "دفع كامل / أقساط"
                            }
                            className={`rounded-full px-2 py-0.5 text-[10px] font-black transition ${
                              p.payment_plan === "installments"
                                ? summaries[p.id]?.late
                                  ? "bg-red-600 text-white"
                                  : "bg-[#07152E] text-[#F7B548]"
                                : "border border-slate-200 bg-white text-slate-500 hover:border-[#F7B548]"
                            } ${installmentsOpen === p.id ? "ring-2 ring-[#F7B548]" : ""}`}
                          >
                            {p.payment_plan === "installments" ? (
                              summaries[p.id] ? `أقساط ${summaries[p.id].paid}/${summaries[p.id].total}` : "أقساط"
                            ) : (
                              "كامل"
                            )}
                          </button>
                        )}
                        {p.payment_plan === "installments" && summaries[p.id]?.nextDue ? (
                          <span className={`mt-0.5 block text-[9px] font-bold ${summaries[p.id].late ? "text-red-600" : "text-slate-500"}`}>
                            القسط الجاي {summaries[p.id].nextDue}
                          </span>
                        ) : null}
                        {suspendedIds.has(p.id) ? (
                          <button
                            type="button"
                            onClick={() => restoreCourse(p)}
                            disabled={restoring === p.id}
                            title="الكورس موقوف للطالب — دوسي بعد ما تسجّلي الدفع"
                            className="mr-1 rounded-full bg-red-600 px-2 py-0.5 text-[10px] font-black text-white hover:bg-red-700 disabled:opacity-60"
                          >
                            {restoring === p.id ? "…" : "⏸ موقوف — إرجاع الكورس"}
                          </button>
                        ) : null}
                      </td>
                      {columns.map((c) => (
                        <td
                          key={c.key}
                          className={`px-1 py-1 ${
                            c.key === "student_name"
                              ? `sticky right-0 z-[5] shadow-[-4px_0_6px_-4px_rgba(0,0,0,0.2)] ${
                                  p.account_status === "none" ? "bg-amber-50" : "bg-white"
                                }`
                              : ""
                          }`}
                        >
                          {c.auto ? (
                            <span
                              className="block px-1.5 text-center text-sm font-black text-emerald-600"
                              title="يُحسب تلقائيًا من بيانات المنصة"
                            >
                              {p[c.key] ? "✓" : ""}
                            </span>
                          ) : c.readOnly ? (
                            <span className="block px-1.5 text-xs font-bold text-[#07152E]">
                              {fmt(Number(p[c.key] ?? 0))}
                            </span>
                          ) : (
                            <EditableCell
                              value={p[c.key] as string | number | boolean | null}
                              type={c.type}
                              options={c.options}
                              width={c.width}
                              listId={c.offers ? "finance-offer-names" : undefined}
                              onSave={(v) => saveCell(p.id, c.key, v)}
                            />
                          )}
                        </td>
                      ))}
                      <td className="px-2 py-1">
                        <button
                          type="button"
                          onClick={() => removeRow(p.id)}
                          title="حذف"
                          className="text-slate-300 hover:text-red-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                    {installmentsOpen === p.id ? (
                      <tr className="border-b border-slate-100 bg-amber-50/30">
                        <td colSpan={columns.length + 5} className="px-5 py-3">
                          <div className="sticky right-5 max-w-[calc(100vw-22rem)]">
                            <PaymentInstallmentsPanel
                              paymentId={p.id}
                              studentName={p.student_name}
                              onSaved={applyInstallmentPatches}
                              onItemsSaved={(items) => applyInstallmentSummary(p.id, items)}
                            />
                          </div>
                        </td>
                      </tr>
                    ) : null}
                    </Fragment>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <datalist id="finance-offer-names">
            {offerNames.map((n) => (
              <option key={n} value={n} />
            ))}
          </datalist>
        </section>
      )}

      {/* الأسعار والعروض */}
      <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
        <button
          type="button"
          onClick={() => setShowPricing((v) => !v)}
          className="flex w-full items-center justify-between p-4 text-right"
        >
          <span className="text-sm font-black text-[#07152E]">
            العروض وأداؤها وأسعار الصرف (قابلة للتعديل)
          </span>
          <ChevronDown
            className={`h-5 w-5 text-slate-400 transition ${showPricing ? "rotate-180" : ""}`}
          />
        </button>

        {showPricing ? (
          <PricingPanel
            offers={offers}
            setOffers={setOffers}
            payments={payments}
            expenses={props.expenses ?? []}
            rates={rates}
            setRates={setRates}
            flash={flash}
          />
        ) : null}
      </section>
    </div>
  );
}

/* ============================ مكونات صغيرة ============================ */

function Stat({
  label,
  value,
  accent,
  warn,
}: {
  label: string;
  value: string;
  accent?: boolean;
  warn?: boolean;
}) {
  return (
    <div
      className={`rounded-2xl border p-4 ${
        accent
          ? "border-[#F7B548] bg-[#07152E] text-white"
          : warn
            ? "border-amber-300 bg-amber-50"
            : "border-slate-200 bg-white"
      }`}
    >
      <p className={`text-xs font-bold ${accent ? "text-[#F7B548]" : "text-slate-500"}`}>
        {label}
      </p>
      <p className="mt-1.5 text-2xl font-black">{value}</p>
    </div>
  );
}

function TabButton({
  active,
  onClick,
  children,
  gold,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
  gold?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-xl border px-4 py-2.5 text-sm font-black transition ${
        active
          ? "border-[#F7B548] bg-[#07152E] text-white"
          : gold
            ? "border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100"
            : "border-slate-200 bg-white text-slate-600 hover:border-[#F7B548]/60"
      }`}
    >
      {children}
    </button>
  );
}

function SubTab({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
        active
          ? "bg-[#F7B548] text-[#07152E]"
          : "bg-slate-100 text-slate-600 hover:bg-slate-200"
      }`}
    >
      {children}
    </button>
  );
}

/* ============================ دخل آخر ============================ */

const INCOME_COLS: Array<{
  key: keyof FinanceOtherIncome;
  label: string;
  type: CellType;
  width: number;
  options?: Array<{ value: string; label: string }>;
}> = [
  { key: "received_from", label: "مدفوع من", type: "text", width: 120 },
  { key: "for_what", label: "لأجل", type: "text", width: 160 },
  { key: "month", label: "الشهر", type: "date", width: 130 },
  { key: "currency", label: "العملة", type: "select", width: 110, options: CURRENCY_OPTIONS },
  { key: "amount", label: "المبلغ", type: "number", width: 90 },
  { key: "my_percent", label: "نسبتي", type: "number", width: 80 },
  { key: "extra_profit", label: "ربح إضافي (جنيه)", type: "number", width: 110 },
  { key: "extra_reason", label: "سبب الربح الإضافي", type: "text", width: 200 },
  { key: "total_egp", label: "الإجمالي (جنيه)", type: "number", width: 110 },
  { key: "notes", label: "ملاحظات", type: "text", width: 220 },
];

function OtherIncomeTable({
  income,
  setIncome,
  flash,
}: {
  income: FinanceOtherIncome[];
  setIncome: React.Dispatch<React.SetStateAction<FinanceOtherIncome[]>>;
  flash: (m: string) => void;
}) {
  const save = async (
    id: string,
    key: string,
    value: string | number | boolean | null,
  ) => {
    const patch: Record<string, unknown> = { [key]: value };
    if (key === "total_egp") patch.__manualTotal = true;
    const result = await saveOtherIncome(id, patch);
    if (!result.success || !result.data) {
      flash(result.message || "تعذر الحفظ");
      return false;
    }
    setIncome((prev) => prev.map((i) => (i.id === id ? result.data! : i)));
    return true;
  };

  const add = async () => {
    const result = await saveOtherIncome(null, {
      for_what: "دخل جديد",
      amount: 0,
    });
    if (!result.success || !result.data) return flash(result.message || "تعذر الإضافة");
    setIncome((prev) => [result.data!, ...prev]);
  };

  const remove = async (id: string) => {
    if (!window.confirm("حذف هذا السجل نهائيًا؟")) return;
    const result = await deleteOtherIncome(id);
    if (!result.success) return flash(result.message || "تعذر الحذف");
    setIncome((prev) => prev.filter((i) => i.id !== id));
  };

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex items-center justify-between border-b border-slate-200 p-3">
        <p className="text-sm font-black text-[#07152E]">
          أرباح بيع نسخ البرامج ودخل آخر ({income.length})
        </p>
        <button
          type="button"
          onClick={add}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#07152E] px-3 py-2 text-xs font-bold text-[#F7B548]"
        >
          <Plus className="h-4 w-4" />
          إضافة دخل
        </button>
      </div>
      <div className="overflow-auto">
        <table className="w-max min-w-full text-right">
          <thead className="bg-slate-50">
            <tr className="border-b border-slate-200">
              {INCOME_COLS.map((c) => (
                <th key={c.key} className="whitespace-nowrap px-2 py-3 text-[11px] font-black text-slate-500">
                  {c.label}
                </th>
              ))}
              <th />
            </tr>
          </thead>
          <tbody>
            {income.length === 0 ? (
              <tr>
                <td colSpan={INCOME_COLS.length + 1} className="p-10 text-center text-sm text-slate-400">
                  لا يوجد دخل مسجّل بعد.
                </td>
              </tr>
            ) : (
              income.map((i) => (
                <tr key={i.id} className="border-b border-slate-100 hover:bg-slate-50/60">
                  {INCOME_COLS.map((c) => (
                    <td key={c.key} className="px-1 py-1">
                      <EditableCell
                        value={i[c.key] as string | number | null}
                        type={c.type}
                        options={c.options}
                        width={c.width}
                        onSave={(v) => save(i.id, c.key, v)}
                      />
                    </td>
                  ))}
                  <td className="px-2">
                    <button type="button" onClick={() => remove(i.id)} className="text-slate-300 hover:text-red-600">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/* ============================ الأسعار والعروض ============================ */

function PricingPanel({
  offers,
  setOffers,
  payments,
  expenses,
  rates,
  setRates,
  flash,
}: {
  offers: FinanceOffer[];
  setOffers: React.Dispatch<React.SetStateAction<FinanceOffer[]>>;
  payments: FinancePayment[];
  expenses: FinanceExpense[];
  rates: FinanceRates;
  setRates: React.Dispatch<React.SetStateAction<FinanceRates>>;
  flash: (m: string) => void;
}) {
  const saveOfferField = async (
    o: FinanceOffer,
    patch: Partial<FinanceOffer>,
  ) => {
    const next = { ...o, ...patch };
    const result = await saveOffer({
      id: o.id,
      name: next.name,
      discount_percent: next.discount_percent,
    });
    if (!result.success) {
      flash(result.message || "تعذر الحفظ");
      return false;
    }
    setOffers((prev) => prev.map((x) => (x.id === o.id ? next : x)));
    return true;
  };

  // «الخصم %» = نسبة العرض لكل الكورسات في جدول الأسعار: تُطبَّق على كل أسعار العرض.
  const saveOfferPercent = async (o: FinanceOffer, value: string | number | boolean | null) => {
    const pct = Number(value ?? 0);
    if (!Number.isFinite(pct) || pct < 0 || pct > 100) {
      flash("اكتبي نسبة من 0 إلى 100");
      return false;
    }
    if (pct === o.discount_percent) return true;
    const ok = window.confirm(
      `تطبيق خصم ${pct}% على كل أسعار «${o.name}» في جدول الأسعار؟\nسيتم استبدال أسعار العرض المكتوبة يدويًا.`,
    );
    if (!ok) return false;
    const result = await applyOfferPercentToAll({ offerId: o.id, percent: pct });
    if (!result.success) {
      flash(result.message || "تعذر الحفظ");
      return false;
    }
    setOffers((prev) => prev.map((x) => (x.id === o.id ? { ...x, discount_percent: pct } : x)));
    return true;
  };

  // تواريخ العرض = نفس تواريخ العرض في جدول الأسعار (تُحفظ بتوقيت السعودية).
  const saveOfferDate = async (
    o: FinanceOffer,
    key: "starts_at" | "ends_at",
    value: string | number | boolean | null,
  ) => {
    const day = typeof value === "string" ? value.slice(0, 10) : "";
    const iso = day ? `${day}T${key === "starts_at" ? "00:00:00" : "23:59:00"}+03:00` : null;
    const result = await saveOfferMeta(
      key === "starts_at" ? { id: o.id, starts_at: iso } : { id: o.id, ends_at: iso },
    );
    if (!result.success) {
      flash(result.message || "تعذر الحفظ");
      return false;
    }
    setOffers((prev) => prev.map((x) => (x.id === o.id ? { ...x, [key]: iso } : x)));
    return true;
  };

  const performance = useMemo(
    () => computeOfferPerformance(offers, payments, expenses),
    [offers, payments, expenses],
  );
  const money = (n: number) => new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(n);

  const addOffer = async () => {
    const result = await saveOffer({ name: "عرض جديد", discount_percent: 0 });
    if (!result.success || !result.data) return flash(result.message || "تعذر الإضافة");
    setOffers((prev) => [
      ...prev,
      {
        id: result.data!.id,
        name: "عرض جديد",
        discount_percent: 0,
        sort_order: 100,
        is_active: true,
      },
    ]);
  };

  const removeOffer = async (id: string) => {
    if (!window.confirm("حذف هذا العرض؟ (لن تتأثر الاشتراكات القديمة)")) return;
    const result = await deleteOffer(id);
    if (!result.success) return flash(result.message || "تعذر الحذف");
    setOffers((prev) => prev.filter((o) => o.id !== id));
  };

  const saveRate = async (currency: string, value: number | string | boolean | null) => {
    const result = await saveExchangeRate(currency, Number(value));
    if (!result.success) {
      flash(result.message || "تعذر الحفظ");
      return false;
    }
    setRates((prev) => ({ ...prev, [currency]: Number(value) }));
    return true;
  };

  const saveSarPerUsd = async (value: number | string | boolean | null) => {
    const result = await saveUsdSarRate(Number(value));
    if (!result.success) {
      flash(result.message || "تعذر الحفظ");
      return false;
    }
    setRates((prev) => ({ ...prev, USD_SAR: Number(value) }));
    return true;
  };

  const usdEgp = rates.USD || 0;
  const sarEgp = rates.SAR || 0;
  const sarPerUsd = rates.USD_SAR > 0 ? rates.USD_SAR : 3.75;
  const impliedSarPerUsd = usdEgp > 0 && sarEgp > 0 ? usdEgp / sarEgp : 0;
  const rateMismatch =
    impliedSarPerUsd > 0 && Math.abs(impliedSarPerUsd - sarPerUsd) / sarPerUsd > 0.02;

  return (
    <div className="border-t border-slate-200 p-4">
      {/* العروض */}
      <div>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-black text-[#07152E]">العروض والخصومات</h3>
          <div className="flex items-center gap-2">
            <a
              href="/admin/prices"
              className="inline-flex h-8 items-center rounded-lg bg-[#07152E] px-3 text-xs font-black text-white hover:bg-[#F7B548] hover:text-[#07152E]"
            >
              فتح جدول الأسعار
            </a>
            <button
              type="button"
              onClick={addOffer}
              className="inline-flex h-8 items-center gap-1 rounded-lg bg-slate-100 px-2.5 text-xs font-bold"
            >
              <Plus className="h-3.5 w-3.5" /> عرض جديد
            </button>
          </div>
        </div>
        <p className="mb-2 text-[11px] font-bold text-slate-400">
          الأرقام محسوبة لفترة كل عرض (من تاريخ البداية للنهاية): الدخل من الدفعات المسجّلة، ومصروفات الإعلانات = نصيب أيام العرض
          من مصروف الإعلانات المدفوعة في كل شهر. الترتيب حسب الربح. تواريخ العرض هي نفسها في جدول الأسعار.
        </p>
        {/* ارتفاع محدود + رأس ثابت: أسماء الأعمدة تظهر أثناء النزول في الجدول */}
        <div className="max-h-[70vh] overflow-auto rounded-xl border border-slate-100">
        <table className="w-full min-w-[1100px] text-right">
          <thead className="sticky top-0 z-10 bg-slate-50 shadow-[0_1px_0_rgba(15,23,42,0.08)]">
            <tr className="border-b border-slate-200 text-[11px] font-black text-slate-500">
              <th className="px-1 py-2">اسم العرض</th>
              <th className="px-1 py-2">الخصم %</th>
              <th className="px-1 py-2">بداية العرض</th>
              <th className="px-1 py-2">نهاية العرض</th>
              <th className="px-1 py-2 text-center">المشتركون</th>
              <th className="px-1 py-2 text-center">الكورسات</th>
              <th className="px-1 py-2 text-center">الدخل (جنيه)</th>
              <th className="px-1 py-2 text-center">الإعلانات المدفوعة (جنيه)</th>
              <th className="px-1 py-2 text-center">الربح (جنيه)</th>
              <th className="px-1 py-2 text-center">الترتيب</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {offers.map((o) => {
              const perf = performance.get(o.id);
              return (
              <tr key={o.id} className="border-b border-slate-100">
                <td className="px-1 py-1">
                  <EditableCell
                    value={o.name}
                    width={240}
                    onSave={(v) => saveOfferField(o, { name: String(v ?? "") })}
                  />
                </td>
                <td className="px-1 py-1">
                  <EditableCell
                    value={o.discount_percent}
                    type="number"
                    width={70}
                    onSave={(v) => saveOfferPercent(o, v)}
                  />
                </td>
                <td className="px-1 py-1">
                  <EditableCell
                    value={riyadhDate(o.starts_at)}
                    type="date"
                    width={130}
                    onSave={(v) => saveOfferDate(o, "starts_at", v)}
                  />
                </td>
                <td className="px-1 py-1">
                  <EditableCell
                    value={riyadhDate(o.ends_at)}
                    type="date"
                    width={130}
                    onSave={(v) => saveOfferDate(o, "ends_at", v)}
                  />
                </td>
                <td className="px-1 py-1 text-center text-xs font-bold tabular-nums">{perf ? perf.students : ""}</td>
                <td className="px-1 py-1 text-center text-xs font-bold tabular-nums">{perf ? perf.courses : ""}</td>
                <td className="px-1 py-1 text-center text-xs font-bold tabular-nums">{perf ? money(perf.income) : ""}</td>
                <td
                  className="px-1 py-1 text-center text-xs font-bold tabular-nums text-rose-700"
                  title={
                    perf?.adItems.length
                      ? perf.adItems.map((a) => `${a.payee}: ${money(a.egp)}`).join("\n")
                      : undefined
                  }
                >
                  {perf ? money(perf.adSpend) : ""}
                  {perf?.adItems.length ? (
                    <span className="block text-[10px] font-semibold text-slate-400">
                      {perf.adItems.length} إعلان
                    </span>
                  ) : null}
                </td>
                <td
                  className={`px-1 py-1 text-center text-xs font-black tabular-nums ${
                    perf ? (perf.profit >= 0 ? "text-emerald-700" : "text-red-600") : ""
                  }`}
                >
                  {perf ? money(perf.profit) : ""}
                </td>
                <td className="px-1 py-1 text-center">
                  {perf?.rank ? (
                    <span
                      className={`inline-flex h-6 min-w-6 items-center justify-center rounded-full px-1.5 text-[11px] font-black ${
                        perf.rank === 1 ? "bg-[#F7B548] text-[#07152E]" : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {perf.rank}
                    </span>
                  ) : null}
                </td>
                <td className="px-1">
                  <button type="button" onClick={() => removeOffer(o.id)} className="text-slate-300 hover:text-red-600">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </td>
              </tr>
              );
            })}
          </tbody>
        </table>
        </div>

        <h3 className="mb-2 mt-6 text-sm font-black text-[#07152E]">أسعار الصرف</h3>
        <div className="grid gap-3 sm:grid-cols-3">
          {(
            [
              { key: "USD", from: "1 دولار", to: "جنيه", value: rates.USD, save: (v: number | string | boolean | null) => saveRate("USD", v) },
              { key: "SAR", from: "1 ريال", to: "جنيه", value: rates.SAR, save: (v: number | string | boolean | null) => saveRate("SAR", v) },
              { key: "USD_SAR", from: "1 دولار", to: "ريال", value: sarPerUsd, save: saveSarPerUsd },
            ] as const
          ).map((r) => (
            <div key={r.key} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div className="flex items-center gap-2 text-xs font-black text-[#07152E]">
                <span>{r.from} =</span>
                <EditableCell value={r.value} type="number" width={80} onSave={r.save} />
                <span>{r.to}</span>
              </div>
              <p className="mt-1 text-[10px] font-bold text-slate-400">
                {r.key === "USD"
                  ? `يُستخدم لتحويل أي مبلغ بالدولار إلى الجنيه (1 جنيه = ${usdEgp ? (1 / usdEgp).toFixed(4) : "—"} دولار)`
                  : r.key === "SAR"
                    ? `يُستخدم لتحويل أي مبلغ بالريال إلى الجنيه (1 جنيه = ${sarEgp ? (1 / sarEgp).toFixed(4) : "—"} ريال)`
                    : `يُستخدم للتحويل بين الريال والدولار، مثل أسعار الدولار في جدول الأسعار (1 ريال = ${(1 / sarPerUsd).toFixed(4)} دولار)`}
              </p>
            </div>
          ))}
        </div>
        {rateMismatch ? (
          <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-[11px] font-bold text-amber-800">
            تنبيه: حسب أسعار الجنيه، 1 دولار = {impliedSarPerUsd.toFixed(2)} ريال، بينما سعر الدولار/الريال المكتوب {sarPerUsd}.
            لو عايزة الثلاثة متطابقين عدّلي أحد الأسعار.
          </p>
        ) : null}
      </div>

    </div>
  );
}
