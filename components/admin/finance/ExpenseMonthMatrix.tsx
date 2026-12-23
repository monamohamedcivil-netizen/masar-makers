"use client";

import { useMemo, useState } from "react";

import {
  EXPENSE_CATEGORY_LABELS,
  type ExpenseCategory,
  type FinanceExpense,
} from "@/lib/finance/shared";

/*
 * المصروفات في كل شهر (جنيه): صف لكل جهة صرف (خدمة / إعلان / مصروف آخر)،
 * مجمّعة حسب التصنيف، مع إجمالي كل صف وكل شهر — لمعرفة سبب الصرف في أي شهر.
 * نفس الأرقام المحسوبة في صفحة المصروفات (by_month).
 */

const fmt = (n: number) =>
  new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(n);

const MONTHS = [
  "يناير",
  "فبراير",
  "مارس",
  "أبريل",
  "مايو",
  "يونيو",
  "يوليو",
  "أغسطس",
  "سبتمبر",
  "أكتوبر",
  "نوفمبر",
  "ديسمبر",
];

const monthLabel = (key: string) => {
  const [y, m] = key.split("-");
  return `${MONTHS[Number(m) - 1] ?? m} ${y}`;
};

const selectClass =
  "rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-bold text-[#07152E] outline-none focus:border-[#F7B548]";

const CATEGORY_ORDER: ExpenseCategory[] = ["ads", "platform", "salary", "other"];

const CATEGORY_BADGE: Record<ExpenseCategory, string> = {
  ads: "bg-rose-50 text-rose-700",
  platform: "bg-sky-50 text-sky-700",
  other: "bg-slate-100 text-slate-600",
  salary: "bg-violet-50 text-violet-700",
};

/* أعمدة جهة الصرف والتصنيف والإجمالي ثابتة على اليمين، والشهور بس اللي بتتحرك بالسكرول. */
const STICKY_1 = "sticky right-0 z-10 w-[170px] min-w-[170px] max-w-[170px]";
const STICKY_2 = "sticky right-[170px] z-10 w-[100px] min-w-[100px] max-w-[100px]";
const STICKY_3 = "sticky right-[270px] z-10 w-[90px] min-w-[90px] max-w-[90px] shadow-[-6px_0_8px_-6px_rgba(7,21,46,0.25)]";
const STICKY_12 = "sticky right-0 z-10 w-[270px] min-w-[270px] max-w-[270px]";

export default function ExpenseMonthMatrix({
  expenses,
}: {
  expenses: FinanceExpense[];
}) {
  const [year, setYear] = useState("all");
  const [month, setMonth] = useState("all");
  const [category, setCategory] = useState<"all" | ExpenseCategory>("all");

  const years = useMemo(() => {
    const set = new Set<string>();
    for (const e of expenses)
      for (const k of Object.keys(e.by_month ?? {})) set.add(k.slice(0, 4));
    return [...set].sort();
  }, [expenses]);

  const model = useMemo(() => {
    const inPeriod = (key: string) =>
      (year === "all" || key.slice(0, 4) === year) &&
      (month === "all" || key.slice(5, 7) === month);

    // صف لكل جهة صرف + تصنيف (نفس الجهة قد تتكرر في أكثر من سطر مصروفات).
    const grid = new Map<string, Map<string, number>>();
    const meta = new Map<string, { payee: string; category: ExpenseCategory }>();

    for (const e of expenses) {
      if (category !== "all" && e.category !== category) continue;
      const payee = (e.service_name || e.payee || "—").trim();
      const rowKey = `${e.category}|${payee}`;
      for (const [mk, v] of Object.entries(e.by_month ?? {})) {
        if (!v || !inPeriod(mk)) continue;
        meta.set(rowKey, { payee, category: e.category });
        const row = grid.get(rowKey) ?? new Map<string, number>();
        row.set(mk, (row.get(mk) ?? 0) + v);
        grid.set(rowKey, row);
      }
    }

    const rowTotal = (key: string) =>
      [...(grid.get(key)?.values() ?? [])].reduce((s, v) => s + v, 0);

    const rowKeys = [...grid.keys()].sort((a, b) => {
      const ca = CATEGORY_ORDER.indexOf(meta.get(a)!.category);
      const cb = CATEGORY_ORDER.indexOf(meta.get(b)!.category);
      if (ca !== cb) return ca - cb;
      return rowTotal(b) - rowTotal(a); // الأعلى صرفًا أولًا داخل التصنيف
    });

    const monthKeys = [
      ...new Set(rowKeys.flatMap((k) => [...grid.get(k)!.keys()])),
    ].sort();

    const colTotals = new Map<string, number>();
    const categoryTotals = new Map<ExpenseCategory, number>();
    let grand = 0;
    for (const key of rowKeys) {
      const cat = meta.get(key)!.category;
      for (const [mk, v] of grid.get(key)!) {
        colTotals.set(mk, (colTotals.get(mk) ?? 0) + v);
        categoryTotals.set(cat, (categoryTotals.get(cat) ?? 0) + v);
        grand += v;
      }
    }

    const maxCell = Math.max(
      1,
      ...rowKeys.flatMap((k) => [...grid.get(k)!.values()]),
    );

    return { grid, meta, rowKeys, rowTotal, monthKeys, colTotals, categoryTotals, grand, maxCell };
  }, [expenses, year, month, category]);

  return (
    <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-sm font-black text-[#07152E]">
          المصروفات في كل شهر حسب جهة الصرف (جنيه)
        </h3>

        <div className="flex flex-wrap items-center gap-2">
          <label className="text-xs font-bold text-slate-500">التصنيف</label>
          <select
            className={selectClass}
            value={category}
            onChange={(e) => setCategory(e.target.value as "all" | ExpenseCategory)}
          >
            <option value="all">كل التصنيفات</option>
            {CATEGORY_ORDER.map((c) => (
              <option key={c} value={c}>
                {EXPENSE_CATEGORY_LABELS[c]}
              </option>
            ))}
          </select>

          <label className="text-xs font-bold text-slate-500">السنة</label>
          <select className={selectClass} value={year} onChange={(e) => setYear(e.target.value)}>
            <option value="all">كل السنوات</option>
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>

          <label className="text-xs font-bold text-slate-500">الشهر</label>
          <select className={selectClass} value={month} onChange={(e) => setMonth(e.target.value)}>
            <option value="all">كل الشهور</option>
            {MONTHS.map((m, i) => (
              <option key={m} value={String(i + 1).padStart(2, "0")}>
                {m}
              </option>
            ))}
          </select>
        </div>
      </div>

      {model.rowKeys.length === 0 ? (
        <p className="py-6 text-center text-sm text-slate-400">لا توجد مصروفات في هذه الفترة.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-max text-center text-xs">
            <thead>
              <tr className="text-[11px] font-black text-slate-500">
                {/* أول 3 أعمدة ثابتة والسكرول بين الشهور بس (منى 24/12/2026). */}
                <th className={`${STICKY_1} z-20 bg-white p-2 text-right`}>جهة الصرف</th>
                <th className={`${STICKY_2} z-20 bg-white p-2`}>التصنيف</th>
                <th className={`${STICKY_3} z-20 bg-white p-2`}>الإجمالي</th>
                {model.monthKeys.map((k) => (
                  <th key={k} className="min-w-[90px] p-2">
                    {monthLabel(k)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {model.rowKeys.map((key) => {
                const m = model.meta.get(key)!;
                const row = model.grid.get(key)!;
                return (
                  <tr key={key} className="border-t border-slate-100">
                    <td className={`${STICKY_1} bg-white p-2 text-right font-black text-[#07152E]`}>{m.payee}</td>
                    <td className={`${STICKY_2} bg-white p-2`}>
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-black ${CATEGORY_BADGE[m.category]}`}>
                        {EXPENSE_CATEGORY_LABELS[m.category]}
                      </span>
                    </td>
                    <td className={`${STICKY_3} bg-slate-50 p-2 font-black`}>{fmt(model.rowTotal(key))}</td>
                    {model.monthKeys.map((k) => {
                      const v = row.get(k);
                      return (
                        <td
                          key={k}
                          className="p-2 font-semibold"
                          style={{
                            backgroundColor: v
                              ? `rgba(225,29,72,${0.06 + (v / model.maxCell) * 0.4})`
                              : undefined,
                          }}
                        >
                          {v ? fmt(v) : "—"}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              {category === "all"
                ? CATEGORY_ORDER.filter((c) => model.categoryTotals.get(c)).map((c) => (
                    <tr key={c} className="border-t border-slate-200 text-slate-600">
                      <td className={`${STICKY_12} bg-white p-2 text-right font-bold`} colSpan={2}>
                        إجمالي {EXPENSE_CATEGORY_LABELS[c]}
                      </td>
                      <td className={`${STICKY_3} bg-slate-50 p-2 font-black`}>{fmt(model.categoryTotals.get(c) ?? 0)}</td>
                      {model.monthKeys.map((k) => {
                        const v = model.rowKeys
                          .filter((key) => model.meta.get(key)!.category === c)
                          .reduce((s, key) => s + (model.grid.get(key)!.get(k) ?? 0), 0);
                        return (
                          <td key={k} className="p-2 font-bold">
                            {v ? fmt(v) : "—"}
                          </td>
                        );
                      })}
                    </tr>
                  ))
                : null}
              <tr className="border-t-2 border-slate-200 font-black text-[#07152E]">
                <td className={`${STICKY_12} bg-white p-2 text-right`} colSpan={2}>
                  الإجمالي
                </td>
                <td className={`${STICKY_3} bg-slate-100 p-2`}>{fmt(model.grand)}</td>
                {model.monthKeys.map((k) => {
                  const t = model.colTotals.get(k);
                  return (
                    <td key={k} className="p-2">
                      {t ? fmt(t) : "—"}
                    </td>
                  );
                })}
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </section>
  );
}
