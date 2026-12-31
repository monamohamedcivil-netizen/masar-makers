"use client";

import { useEffect, useState, useTransition } from "react";
import { Check, Loader2 } from "lucide-react";

import {
  getPaymentInstallments,
  savePaymentInstallments,
  type InstallmentPaymentPatch,
} from "@/lib/actions/admin/installments";
import type { InstallmentItem, PaymentPlan } from "@/lib/finance/installments-shared";
import InstallmentsEditor from "./InstallmentsEditor";

interface Props {
  paymentId: string;
  studentName: string | null;
  onSaved: (payments: InstallmentPaymentPatch[]) => void;
  /** الأقساط بعد الحفظ (لتحديث الملخص على زرار «أقساط»). */
  onItemsSaved?: (items: InstallmentItem[]) => void;
}

/** لوحة الأقساط تحت صف الاشتراك في جدول المدفوعات. */
export default function PaymentInstallmentsPanel({ paymentId, studentName, onSaved, onItemsSaved }: Props) {
  const [loading, setLoading] = useState(true);
  const [plan, setPlan] = useState<PaymentPlan>("full");
  const [items, setItems] = useState<InstallmentItem[]>([]);
  const [total, setTotal] = useState<number | null>(null);
  const [currency, setCurrency] = useState("EGP");
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    let alive = true;
    getPaymentInstallments(paymentId).then((res) => {
      if (!alive) return;
      setLoading(false);
      if (!res.success || !res.data) {
        setError(res.message || "تعذر تحميل الأقساط");
        return;
      }
      setPlan(res.data.plan);
      setItems(res.data.items);
      setTotal(res.data.total || null);
      setCurrency(res.data.currency);
    });
    return () => {
      alive = false;
    };
  }, [paymentId]);

  const save = () => {
    setError("");
    if (plan === "installments" && items.length === 0) {
      setError("أضف الأقساط الأول.");
      return;
    }
    startTransition(async () => {
      const res = await savePaymentInstallments(paymentId, plan, items);
      if (!res.success || !res.data) {
        setError(res.message || "تعذر الحفظ");
        return;
      }
      setItems(res.data.items);
      setSaved(true);
      onSaved(res.data.payments);
      onItemsSaved?.(plan === "installments" ? res.data.items : []);
    });
  };

  if (loading) {
    return (
      <div className="flex items-center gap-2 p-3 text-xs font-bold text-slate-500">
        <Loader2 className="h-4 w-4 animate-spin" /> تحميل الأقساط…
      </div>
    );
  }

  return (
    <div className="max-w-3xl rounded-xl border border-[#F7B548]/40 bg-amber-50/40 p-3">
      <p className="mb-2 text-xs font-black text-[#07152E]">
        نظام الدفع — {studentName ?? "الطالب"}
      </p>
      <InstallmentsEditor
        plan={plan}
        items={items}
        total={total}
        currency={currency}
        disabled={isPending}
        onPlanChange={(p) => {
          setSaved(false);
          setPlan(p);
        }}
        onItemsChange={(next) => {
          setSaved(false);
          setItems(next);
        }}
      />
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={save}
          disabled={isPending}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#07152E] px-4 text-xs font-bold text-[#F7B548] disabled:opacity-60"
        >
          {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
          حفظ
        </button>
        {saved ? <span className="text-xs font-black text-emerald-700">اتحفظ ✓</span> : null}
        {error ? <span className="text-xs font-black text-red-600">{error}</span> : null}
        {plan === "installments" ? (
          <span className="text-[10px] font-bold text-slate-500">
            «المدفوع» وحالة الدفع بيتحسبوا من الأقساط المعلّمة «مدفوع»، وتعليم القسط مدفوع بيقفل إشعارات تأخيره ويرجّع الوصول.
          </span>
        ) : null}
      </div>
    </div>
  );
}
