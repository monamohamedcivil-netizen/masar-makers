"use client";

import { Fragment, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, ChevronLeft, Plus } from "lucide-react";

import { saveExpense, saveSalaryMonth } from "@/lib/actions/admin/finance";
import {
  EXPENSE_CATEGORY_LABELS,
  type ExpenseCategory,
  type FinanceExpense,
  type SalaryMonth,
} from "@/lib/finance/shared";

import EditableCell from "./EditableCell";

const fmt = (n: number) =>
  new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(n);

const CURRENCIES = [
  { value: "EGP", label: "جنيه EGP" },
  { value: "SAR", label: "ريال SAR" },
  { value: "USD", label: "دولار $" },
];

const CATEGORY_OPTIONS = (
  Object.keys(EXPENSE_CATEGORY_LABELS) as ExpenseCategory[]
).map((k) => ({ value: k, label: EXPENSE_CATEGORY_LABELS[k] }));

const MONTHS_AR = [
  "يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو",
  "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر",
];

const monthLabel = (key: string) => {
  const [y, m] = key.split("-");
  return `${MONTHS_AR[Number(m) - 1] ?? m} ${y}`;
};

function currentMonthKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

const STICKY =
  "sticky right-0 z-10 bg-violet-50 shadow-[-6px_0_8px_-6px_rgba(7,21,46,0.25)]";

/**
 * جدول المرتبات: كل صف = شخص (فريق Masar Makers أو مدرب) بفئة «مرتب».
 * السهم يفتح كل الشهور السابقة، وكل خانة قابلة للتعديل.
 * مبلغ الشهر الفارغ = المرتب الأساسي.
 */
export default function SalariesTable({
  rows,
  onError,
}: {
  rows: FinanceExpense[];
  onError: (message: string) => void;
}) {
  const router = useRouter();
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const nowKey = currentMonthKey();

  const done = (result: { success: boolean; message?: string }, fallback: string) => {
    if (!result.success) {
      onError(result.message || fallback);
      return false;
    }
    router.refresh();
    return true;
  };

  const saveRow = async (id: string, key: string, value: string | number | boolean | null) =>
    done(await saveExpense(id, { [key]: value }), "تعذر الحفظ");

  const saveMonth = async (
    id: string,
    month: string,
    key: "amount" | "paid_on" | "notes",
    value: string | number | boolean | null,
  ) =>
    done(
      await saveSalaryMonth(id, month, {
        [key]: value === null || value === "" ? null : key === "amount" ? Number(value) : String(value),
      }),
      "تعذر الحفظ",
    );

  const toggle = async (r: FinanceExpense) =>
    done(await saveExpense(r.id, { is_running: !r.is_running }), "تعذر التغيير");

  const add = async () => {
    const result = await saveExpense(null, {
      payee: "موظف / مدرب جديد",
      category: "salary",
      billing_period: "monthly",
      is_running: true,
      start_month: `${nowKey}-01`,
      monthly_amount: 0,
      currency: "EGP",
      months_count: 1,
    });
    done(result, "تعذر الإضافة");
  };

  const monthOf = (r: FinanceExpense, key: string): SalaryMonth | undefined =>
    r.salary_months?.find((m) => m.month === key);

  // إجمالي مرتبات الشهر الحالي بالجنيه (تقريبيًا بنسبة إجمالي الصف بالجنيه إلى عملته).
  const toEgpRatio = (r: FinanceExpense) =>
    r.total_amount > 0 ? r.total_egp / r.total_amount : r.currency === "EGP" ? 1 : 0;
  const currentTotalEgp = rows.reduce((sum, r) => {
    const m = monthOf(r, nowKey);
    return sum + (m ? m.amount * toEgpRatio(r) : 0);
  }, 0);
  const grandEgp = rows.reduce((s, r) => s + r.total_egp, 0);

  const headers = [
    "",
    "الاسم",
    "الوظيفة",
    `مرتب ${monthLabel(nowKey)}`,
    "تاريخ الدفع",
    "المرتب الأساسي",
    "العملة",
    "بداية العمل",
    "الحالة",
    "الفئة",
    "عدد الشهور",
    "الإجمالي",
    "الإجمالي (جنيه)",
    "ملاحظات",
  ];

  return (
    <section
      id="salaries"
      className="scroll-mt-4 overflow-hidden rounded-2xl border border-violet-200 bg-white shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-violet-100 bg-violet-50/60 p-3">
        <div>
          <p className="text-sm font-black text-[#07152E]">
            جدول المرتبات ({rows.length}) — فريق Masar Makers والمدربين
          </p>
          <p className="mt-0.5 text-[11px] font-semibold text-slate-500">
            مرتبات {monthLabel(nowKey)}: {fmt(currentTotalEgp)} جنيه · الإجمالي كله:{" "}
            {fmt(grandEgp)} جنيه. أي مصروف تغيّري فئته إلى «مرتب» ينتقل هنا تلقائيًا.
          </p>
        </div>
        <button
          type="button"
          onClick={add}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#07152E] px-3 py-2 text-xs font-bold text-[#F7B548]"
        >
          <Plus className="h-4 w-4" />
          إضافة موظف / مدرب
        </button>
      </div>

      <div className="overflow-auto">
        <table className="w-max min-w-full text-right">
          <thead className="bg-slate-50">
            <tr className="border-b border-slate-200 text-[11px] font-black text-slate-500">
              {headers.map((h, i) => (
                <th
                  key={`${h}-${i}`}
                  className={`whitespace-nowrap px-2 py-3 ${
                    h === "الاسم" ? `${STICKY} !bg-slate-50` : ""
                  }`}
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={headers.length} className="p-8 text-center text-sm text-slate-400">
                  لا توجد مرتبات بعد. اضغطي «إضافة موظف / مدرب» أو غيّري فئة مصروف إلى «مرتب».
                </td>
              </tr>
            ) : (
              rows.map((r) => {
                const isOpen = Boolean(open[r.id]);
                const cur = monthOf(r, nowKey);
                const months = r.salary_months ?? [];
                return (
                  <Fragment key={r.id}>
                    <tr className="border-b border-white bg-violet-50 hover:bg-violet-100/70">
                      <td className="px-2 py-1">
                        <button
                          type="button"
                          onClick={() => setOpen((o) => ({ ...o, [r.id]: !o[r.id] }))}
                          className="rounded-md p-1 text-violet-700 hover:bg-violet-200"
                          title="عرض كل الشهور"
                          aria-expanded={isOpen}
                        >
                          {isOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
                        </button>
                      </td>
                      <td className={`px-1 py-1 ${STICKY}`}>
                        <EditableCell value={r.payee} width={200} onSave={(v) => saveRow(r.id, "payee", v)} />
                      </td>
                      <td className="px-1 py-1">
                        <EditableCell
                          value={r.job_title ?? ""}
                          width={150}
                          placeholder="الوظيفة"
                          onSave={(v) => saveRow(r.id, "job_title", v)}
                        />
                      </td>
                      <td className="px-1 py-1">
                        {cur ? (
                          <EditableCell
                            value={cur.amount}
                            type="number"
                            width={100}
                            className={cur.custom ? "font-black" : ""}
                            onSave={(v) => saveMonth(r.id, nowKey, "amount", v)}
                          />
                        ) : (
                          <span className="block px-1.5 text-xs text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-1 py-1">
                        {cur ? (
                          <EditableCell
                            value={cur.paid_on}
                            type="date"
                            width={130}
                            onSave={(v) => saveMonth(r.id, nowKey, "paid_on", v)}
                          />
                        ) : (
                          <span className="block px-1.5 text-xs text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-1 py-1">
                        <EditableCell
                          value={r.monthly_amount}
                          type="number"
                          width={100}
                          onSave={(v) => saveRow(r.id, "monthly_amount", v)}
                        />
                      </td>
                      <td className="px-1 py-1">
                        <EditableCell
                          value={r.currency}
                          type="select"
                          options={CURRENCIES}
                          width={105}
                          onSave={(v) => saveRow(r.id, "currency", v)}
                        />
                      </td>
                      <td className="px-1 py-1">
                        <EditableCell
                          value={r.start_month}
                          type="date"
                          width={130}
                          onSave={(v) => saveRow(r.id, "start_month", v)}
                        />
                      </td>
                      <td className="px-2 py-1">
                        <button
                          type="button"
                          onClick={() => toggle(r)}
                          className={`whitespace-nowrap rounded-full px-3 py-1 text-[11px] font-black ${
                            r.is_running
                              ? "bg-emerald-100 text-emerald-800 hover:bg-emerald-200"
                              : "bg-slate-200 text-slate-600 hover:bg-slate-300"
                          }`}
                          title="اضغطي للتبديل بين مستمر ومتوقف"
                        >
                          {r.is_running ? "● مستمر" : "■ متوقف"}
                        </button>
                      </td>
                      <td className="px-1 py-1">
                        <EditableCell
                          value={r.category}
                          type="select"
                          options={CATEGORY_OPTIONS}
                          width={120}
                          onSave={(v) => saveRow(r.id, "category", v)}
                        />
                      </td>
                      <td className="px-2 py-1 text-xs font-semibold text-slate-600">{months.length}</td>
                      <td className="whitespace-nowrap px-2 py-1 text-xs font-bold text-[#07152E]">
                        {fmt(r.total_amount)} {r.currency}
                      </td>
                      <td className="px-2 py-1 text-xs font-black text-[#07152E]">{fmt(r.total_egp)}</td>
                      <td className="px-1 py-1">
                        <EditableCell value={r.notes} width={180} onSave={(v) => saveRow(r.id, "notes", v)} />
                      </td>
                    </tr>

                    {isOpen && (
                      <tr className="border-b border-violet-100 bg-white">
                        <td />
                        <td colSpan={headers.length - 1} className="px-2 py-2">
                          <table className="w-max text-right">
                            <thead>
                              <tr className="text-[11px] font-black text-slate-500">
                                <th className="px-2 py-1.5">الشهر</th>
                                <th className="px-2 py-1.5">المبلغ ({r.currency})</th>
                                <th className="px-2 py-1.5">تاريخ الدفع</th>
                                <th className="px-2 py-1.5">الحالة</th>
                                <th className="px-2 py-1.5">ملاحظات</th>
                              </tr>
                            </thead>
                            <tbody>
                              {months.length === 0 ? (
                                <tr>
                                  <td colSpan={5} className="px-2 py-3 text-xs text-slate-400">
                                    حددي تاريخ بداية العمل لتظهر الشهور.
                                  </td>
                                </tr>
                              ) : (
                                months.map((m) => (
                                  <tr key={m.month} className="border-t border-slate-100">
                                    <td className="whitespace-nowrap px-2 py-1 text-xs font-bold text-[#07152E]">
                                      {monthLabel(m.month)}
                                    </td>
                                    <td className="px-1 py-1">
                                      <EditableCell
                                        value={m.amount}
                                        type="number"
                                        width={100}
                                        placeholder={String(r.monthly_amount)}
                                        className={m.custom ? "font-black" : ""}
                                        onSave={(v) => saveMonth(r.id, m.month, "amount", v)}
                                      />
                                    </td>
                                    <td className="px-1 py-1">
                                      <EditableCell
                                        value={m.paid_on}
                                        type="date"
                                        width={130}
                                        onSave={(v) => saveMonth(r.id, m.month, "paid_on", v)}
                                      />
                                    </td>
                                    <td className="px-2 py-1">
                                      <span
                                        className={`whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-black ${
                                          m.paid_on
                                            ? "bg-emerald-100 text-emerald-800"
                                            : "bg-amber-100 text-amber-800"
                                        }`}
                                      >
                                        {m.paid_on ? "تم الدفع" : "لم يُدفع"}
                                      </span>
                                    </td>
                                    <td className="px-1 py-1">
                                      <EditableCell
                                        value={m.notes}
                                        width={200}
                                        onSave={(v) => saveMonth(r.id, m.month, "notes", v)}
                                      />
                                    </td>
                                  </tr>
                                ))
                              )}
                            </tbody>
                          </table>
                          <p className="mt-1 px-2 text-[10px] text-slate-400">
                            امسحي مبلغ أي شهر ليرجع للمرتب الأساسي. المبلغ الغامق = مكتوب يدويًا لهذا الشهر.
                          </p>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
