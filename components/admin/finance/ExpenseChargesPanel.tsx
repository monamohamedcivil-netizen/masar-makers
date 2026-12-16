"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2 } from "lucide-react";

import { deleteExpenseCharge, saveExpenseCharge } from "@/lib/actions/admin/finance";
import type { ExpenseCharge } from "@/lib/finance/shared";

import EditableCell from "./EditableCell";

const fmt = (n: number) =>
  new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(n);

const CURRENCIES = [
  { value: "USD", label: "دولار $" },
  { value: "SAR", label: "ريال SAR" },
  { value: "EGP", label: "جنيه EGP" },
];

const MONTHS = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
const monthLabel = (d: string) => `${MONTHS[Number(d.slice(5, 7)) - 1] ?? d.slice(5, 7)} ${d.slice(0, 4)}`;

const inputClass =
  "h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs text-[#07152E] outline-none focus:border-[#F7B548]";

/**
 * الخصومات الفعلية لمصروف واحد (تحت صفه في جدول المصروفات):
 * كل خصم بتاريخه ومبلغه وعملته وسعر التحويل يوم الخصم. الإجمالي بيتحسب منها.
 */
export default function ExpenseChargesPanel({
  expenseId,
  charges,
  defaultCurrency,
  onError,
}: {
  expenseId: string;
  charges: ExpenseCharge[];
  defaultCurrency: string;
  onError: (message: string) => void;
}) {
  const router = useRouter();
  const [draft, setDraft] = useState({
    charge_date: new Date().toISOString().slice(0, 10),
    amount: "",
    currency: defaultCurrency === "EGP" ? "USD" : defaultCurrency,
    fx_rate: "",
    note: "",
  });
  const [busy, setBusy] = useState(false);

  const update = async (id: string, key: string, value: string | number | null) => {
    const res = await saveExpenseCharge(expenseId, id, { [key]: value });
    if (!res.success) {
      onError(res.message || "تعذر الحفظ");
      return false;
    }
    router.refresh();
    return true;
  };

  const add = async () => {
    setBusy(true);
    const res = await saveExpenseCharge(expenseId, null, draft);
    setBusy(false);
    if (!res.success) {
      onError(res.message || "تعذر الإضافة");
      return;
    }
    setDraft((d) => ({ ...d, amount: "", fx_rate: "", note: "" }));
    router.refresh();
  };

  const remove = async (c: ExpenseCharge) => {
    if (!window.confirm(`حذف خصم ${c.charge_date} (${fmt(c.amount)} ${c.currency})؟`)) return;
    const res = await deleteExpenseCharge(c.id);
    if (!res.success) onError(res.message || "تعذر الحذف");
    else router.refresh();
  };

  const total = charges.reduce((s, c) => s + c.amount_egp, 0);

  return (
    <div className="max-w-4xl rounded-xl border border-slate-200 bg-white p-3">
      <p className="mb-2 text-xs font-black text-[#07152E]">
        الخصومات الفعلية ({charges.length}) — الإجمالي {fmt(total)} جنيه
      </p>
      {charges.length ? (
        <table className="w-full text-right text-xs">
          <thead>
            <tr className="text-[10px] font-black text-slate-500">
              <th className="px-1 py-1">الشهر</th>
              <th className="px-1 py-1">تاريخ الخصم</th>
              <th className="px-1 py-1">المبلغ</th>
              <th className="px-1 py-1">العملة</th>
              <th className="px-1 py-1">سعر التحويل يوم الخصم</th>
              <th className="px-1 py-1">بالجنيه</th>
              <th className="px-1 py-1">ملاحظة</th>
              <th className="px-1 py-1" />
            </tr>
          </thead>
          <tbody>
            {charges.map((c) => (
              <tr key={c.id} className="border-t border-slate-100">
                <td className="whitespace-nowrap px-1 py-1 font-bold text-slate-600">{monthLabel(c.charge_date)}</td>
                <td className="px-1 py-1">
                  <EditableCell value={c.charge_date} type="date" width={130} onSave={(v) => update(c.id, "charge_date", v as string)} />
                </td>
                <td className="px-1 py-1">
                  <EditableCell value={c.amount} type="number" width={80} onSave={(v) => update(c.id, "amount", v as number)} />
                </td>
                <td className="px-1 py-1">
                  <EditableCell value={c.currency} type="select" options={CURRENCIES} width={95} onSave={(v) => update(c.id, "currency", v as string)} />
                </td>
                <td className="px-1 py-1">
                  {c.currency === "EGP" ? (
                    <span className="px-1.5 text-slate-400">—</span>
                  ) : (
                    <EditableCell
                      value={c.fx_rate}
                      type="number"
                      width={80}
                      onSave={(v) => update(c.id, "fx_rate", v === "" ? null : (v as number))}
                    />
                  )}
                </td>
                <td className="whitespace-nowrap px-1 py-1 font-black text-[#07152E]">{fmt(c.amount_egp)}</td>
                <td className="px-1 py-1">
                  <EditableCell value={c.note} width={180} onSave={(v) => update(c.id, "note", v as string)} />
                  {c.source_ref?.startsWith("gmail:") ? (
                    <span className="mt-0.5 inline-block rounded bg-emerald-50 px-1 text-[10px] text-emerald-700">من الإيميل</span>
                  ) : null}
                </td>
                <td className="px-1 py-1">
                  <button type="button" onClick={() => remove(c)} className="text-slate-300 hover:text-red-600" title="حذف الخصم">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="text-[11px] font-bold text-slate-400">
          مفيش خصومات مسجلة. أول ما تضيفي خصم، إجمالي الصف بيتحسب من الخصومات بس.
        </p>
      )}

      <div className="mt-3 flex flex-wrap items-end gap-2 border-t border-slate-100 pt-3">
        <label>
          <span className="mb-1 block text-[10px] font-bold text-slate-500">تاريخ الخصم</span>
          <input type="date" value={draft.charge_date} onChange={(e) => setDraft({ ...draft, charge_date: e.target.value })} className={`${inputClass} w-36`} />
        </label>
        <label>
          <span className="mb-1 block text-[10px] font-bold text-slate-500">المبلغ</span>
          <input type="number" min={0} value={draft.amount} onChange={(e) => setDraft({ ...draft, amount: e.target.value })} className={`${inputClass} w-24`} />
        </label>
        <label>
          <span className="mb-1 block text-[10px] font-bold text-slate-500">العملة</span>
          <select value={draft.currency} onChange={(e) => setDraft({ ...draft, currency: e.target.value })} className={`${inputClass} w-28`}>
            {CURRENCIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </label>
        {draft.currency !== "EGP" ? (
          <label>
            <span className="mb-1 block text-[10px] font-bold text-slate-500">سعر التحويل يوم الخصم</span>
            <input type="number" min={0} value={draft.fx_rate} onChange={(e) => setDraft({ ...draft, fx_rate: e.target.value })} placeholder="فاضي = السعر العام" className={`${inputClass} w-32`} />
          </label>
        ) : null}
        <label>
          <span className="mb-1 block text-[10px] font-bold text-slate-500">ملاحظة</span>
          <input value={draft.note} onChange={(e) => setDraft({ ...draft, note: e.target.value })} className={`${inputClass} w-44`} />
        </label>
        <button
          type="button"
          onClick={add}
          disabled={busy || !draft.amount}
          className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#07152E] px-3 text-xs font-bold text-[#F7B548] disabled:opacity-50"
        >
          <Plus className="h-4 w-4" /> إضافة خصم
        </button>
      </div>
    </div>
  );
}
