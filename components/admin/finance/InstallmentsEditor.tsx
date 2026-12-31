"use client";

import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";

import {
  addMonths,
  PAYMENT_PLAN_LABELS,
  riyadhDateIso,
  splitInstallments,
  sumInstallments,
  type InstallmentItem,
  type PaymentPlan,
} from "@/lib/finance/installments-shared";

interface Props {
  plan: PaymentPlan;
  items: InstallmentItem[];
  /** قيمة الاشتراك (بعد الخصم) — للتقسيم التلقائي والمقارنة. */
  total: number | null;
  currency: string;
  onPlanChange: (plan: PaymentPlan) => void;
  onItemsChange: (items: InstallmentItem[]) => void;
  disabled?: boolean;
}

const fmt = (v: number) => new Intl.NumberFormat("en-US").format(Math.round(v * 100) / 100);

const LATE_LABEL: Record<number, string> = {
  0: "بدأت إشعارات التأخير",
  1: "تنبيه 1",
  2: "تنبيه 2 (5%)",
  3: "تنبيه 3 (10%)",
  4: "تنبيه 4 — موقوف",
};

const inputClass =
  "h-8 w-full rounded-lg border border-slate-200 bg-white px-2 text-xs text-[#07152E] outline-none focus:border-[#F7B548] disabled:bg-slate-50";

function todayIso() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/**
 * اختيار «دفع كامل / أقساط» + جدول الأقساط (تاريخ وقيمة كل قسط قابلين للتعديل).
 * الأقساط الشهرية المتساوية تتولّد من «العدد + تاريخ أول قسط».
 */
export default function InstallmentsEditor({
  plan,
  items,
  total,
  currency,
  onPlanChange,
  onItemsChange,
  disabled = false,
}: Props) {
  const [count, setCount] = useState(String(items.length || 3));
  const [firstDate, setFirstDate] = useState(items[0]?.due_date || todayIso());

  const generate = () => {
    const n = Number(count);
    if (!total || total <= 0 || !n || !firstDate) return;
    const generated = splitInstallments(total, n, firstDate);
    // الأقساط المدفوعة قبل كده تفضل زي ما هي في أول القائمة.
    const paid = items.filter((i) => i.status === "paid");
    onItemsChange(paid.length ? [...paid, ...generated.slice(paid.length)].map((x, i) => ({ ...x, seq: i + 1 })) : generated);
  };

  const update = (index: number, patch: Partial<InstallmentItem>) =>
    onItemsChange(items.map((it, i) => (i === index ? { ...it, ...patch } : it)));

  const remove = (index: number) =>
    onItemsChange(items.filter((_, i) => i !== index).map((x, i) => ({ ...x, seq: i + 1 })));

  const add = () => {
    const last = items[items.length - 1];
    const next = last ? addMonths(last.due_date, 1) : firstDate;
    onItemsChange([
      ...items,
      { seq: items.length + 1, due_date: next, amount: last?.amount ?? 0, status: "pending" },
    ]);
  };

  const sum = sumInstallments(items);
  const paidSum = sumInstallments(items, "paid");
  const mismatch = plan === "installments" && total != null && total > 0 && items.length > 0 && Math.abs(sum - total) >= 1;

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[11px] font-black text-slate-500">طريقة الدفع</span>
        {(["full", "installments"] as PaymentPlan[]).map((p) => (
          <button
            key={p}
            type="button"
            disabled={disabled}
            onClick={() => onPlanChange(p)}
            className={`rounded-full px-3 py-1 text-[11px] font-black transition ${
              plan === p
                ? "bg-[#07152E] text-white"
                : "border border-slate-200 bg-white text-slate-600 hover:border-[#F7B548]"
            }`}
          >
            {PAYMENT_PLAN_LABELS[p]}
          </button>
        ))}
      </div>

      {plan === "installments" ? (
        <div className="rounded-lg border border-slate-200 bg-white p-2">
          <div className="flex flex-wrap items-end gap-2">
            <label className="w-24">
              <span className="mb-1 block text-[10px] font-bold text-slate-500">عدد الأقساط</span>
              <input
                type="number"
                min={1}
                max={24}
                value={count}
                disabled={disabled}
                onChange={(e) => setCount(e.target.value)}
                className={inputClass}
              />
            </label>
            <label className="w-36">
              <span className="mb-1 block text-[10px] font-bold text-slate-500">تاريخ أول قسط</span>
              <input
                type="date"
                value={firstDate}
                disabled={disabled}
                onChange={(e) => setFirstDate(e.target.value)}
                className={inputClass}
              />
            </label>
            <button
              type="button"
              disabled={disabled || !total}
              onClick={generate}
              title={total ? "" : "حدد سعر الاشتراك الأول"}
              className="h-8 rounded-lg bg-[#F7B548] px-3 text-[11px] font-black text-[#07152E] disabled:opacity-50"
            >
              قسّم {total ? `${fmt(total)} ${currency}` : ""} بالتساوي شهريًا
            </button>
          </div>

          {items.length ? (
            <table className="mt-2 w-full text-right text-xs">
              <thead>
                <tr className="text-[10px] font-black text-slate-500">
                  <th className="px-1 py-1">#</th>
                  <th className="px-1 py-1">تاريخ القسط</th>
                  <th className="px-1 py-1">القيمة ({currency})</th>
                  <th className="px-1 py-1">مدفوع</th>
                  <th className="px-1 py-1">تاريخ الدفع الفعلي</th>
                  <th className="px-1 py-1" />
                </tr>
              </thead>
              <tbody>
                {items.map((it, i) => (
                  <tr key={it.id ?? `n${i}`} className={it.status === "paid" ? "bg-emerald-50/60" : ""}>
                    <td className="px-1 py-1 font-black text-slate-500">{i + 1}</td>
                    <td className="w-36 px-1 py-1">
                      <input
                        type="date"
                        value={it.due_date}
                        disabled={disabled}
                        onChange={(e) => update(i, { due_date: e.target.value })}
                        className={inputClass}
                      />
                    </td>
                    <td className="w-28 px-1 py-1">
                      <input
                        type="number"
                        min={0}
                        value={String(it.amount)}
                        disabled={disabled}
                        onChange={(e) => update(i, { amount: Number(e.target.value) || 0 })}
                        className={inputClass}
                      />
                    </td>
                    <td className="px-1 py-1">
                      <label className="flex items-center gap-1 whitespace-nowrap text-[11px] font-bold text-slate-600">
                        <input
                          type="checkbox"
                          checked={it.status === "paid"}
                          disabled={disabled}
                          onChange={(e) =>
                            update(i, e.target.checked ? { status: "paid", paid_at: it.paid_at || riyadhDateIso() } : { status: "pending", paid_at: null })
                          }
                          className="h-4 w-4 accent-emerald-600"
                        />
                        {it.status === "paid" ? "✓ مدفوع" : "لم يُدفع"}
                      </label>
                      {it.late_stage != null && it.status !== "paid" ? (
                        <span className="mt-0.5 inline-block rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-black text-amber-800">
                          ⚠ {LATE_LABEL[it.late_stage] ?? `تنبيه ${it.late_stage}`}
                        </span>
                      ) : null}
                    </td>
                    <td className="w-36 px-1 py-1">
                      {it.status === "paid" ? (
                        <input
                          type="date"
                          value={String(it.paid_at ?? "").slice(0, 10)}
                          disabled={disabled}
                          onChange={(e) => update(i, { paid_at: e.target.value || riyadhDateIso() })}
                          className={inputClass}
                        />
                      ) : (
                        <span className="text-[11px] font-bold text-slate-300">—</span>
                      )}
                    </td>
                    <td className="px-1 py-1">
                      <button
                        type="button"
                        disabled={disabled}
                        onClick={() => remove(i)}
                        title="إلغاء القسط"
                        className="text-slate-300 hover:text-red-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="mt-2 text-[11px] font-bold text-slate-400">
              اختار العدد وتاريخ أول قسط واضغط «قسّم»، أو أضف الأقساط يدويًا.
            </p>
          )}

          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              disabled={disabled}
              onClick={add}
              className="inline-flex items-center gap-1 text-[11px] font-black text-[#07152E] hover:text-[#A86A12]"
            >
              <Plus className="h-3.5 w-3.5" /> قسط
            </button>
            {items.length ? (
              <span className={`text-[11px] font-black ${mismatch ? "text-amber-700" : "text-slate-500"}`}>
                مجموع الأقساط {fmt(sum)}
                {total ? ` من ${fmt(total)}` : ""} {currency} · المدفوع {fmt(paidSum)}
                {mismatch ? " — مختلف عن قيمة الاشتراك المسجّلة (راجعها لو مش مقصود)" : ""}
              </span>
            ) : null}
          </div>
          <p className="mt-1 text-[10px] font-bold text-slate-400">
            تذكير قبل كل قسط بـ 5 أيام وصباح يومه (إشعار + إيميل). لو القسط ما اتعلّمش «مدفوع» بعد يومين من موعده تبدأ
            إشعارات التأخير: تنبيه، ثم 5% ثم 10% ثم 20% من القسط وإيقاف الكورس.
          </p>
        </div>
      ) : null}
    </div>
  );
}
