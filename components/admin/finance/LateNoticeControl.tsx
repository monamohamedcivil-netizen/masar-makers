"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { BellRing, Loader2, X } from "lucide-react";

import { cancelLateNotices, startLateNotices } from "@/lib/actions/admin/late-notices";
import {
  LATE_FINE_1,
  LATE_FINE_2,
  LATE_FINE_3,
  currencyWord,
  lateFine,
  type LateNoticeState,
  type LatePlan,
} from "@/lib/finance/late-notices-shared";

const fmt = (n: number) => new Intl.NumberFormat("en-US").format(Math.round(n));

const STAGE_LABELS = ["", "التذكير", "التذكير الثاني + غرامة 5%", "الإشعار الأخير + غرامة 10%", "إيقاف مؤقت + إلغاء الخصم أو غرامة 20%"];

function shortDate(iso: string | null) {
  if (!iso) return "";
  return new Date(iso).toLocaleString("ar-EG", {
    weekday: "long",
    day: "numeric",
    month: "long",
    hour: "numeric",
    timeZone: "Asia/Riyadh",
  });
}

/**
 * زر «تفعيل إشعارات التأخير» لدفعة في نظام المتابعة (غير مفعّل افتراضيًا).
 * بعد التفعيل: 4 إشعارات للطالب كل يومين من تاريخ التفعيل، والرابع يوقف الكورس مؤقتًا.
 */
export default function LateNoticeControl({
  paymentId,
  state,
  compact = false,
}: {
  paymentId: string;
  state?: LateNoticeState;
  compact?: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [due, setDue] = useState(String(state?.defaults.dueAmount || ""));
  const [value, setValue] = useState(String(state?.defaults.subscriptionValue || ""));
  const [list, setList] = useState(String(state?.defaults.listValue || state?.defaults.subscriptionValue || ""));
  const [dueDate, setDueDate] = useState(state?.defaults.dueDate ?? "");
  const [plan, setPlan] = useState<LatePlan | "">("");

  if (!state) return null;
  const currency = state.notice?.currency ?? state.defaults.currency;
  const word = currencyWord(currency);
  const notice = state.notice;

  if (notice) {
    const suspended = notice.status === "suspended";
    return (
      <div className="space-y-1">
        <span
          className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-black ${
            suspended ? "bg-red-100 text-red-700" : "bg-amber-100 text-amber-800"
          }`}
        >
          <BellRing className="h-3.5 w-3.5" />
          {suspended
            ? "الكورس موقوف لحد السداد"
            : `إشعارات التأخير: ${notice.stage}/4`}
        </span>
        {!compact && (
          <p className="text-[11px] leading-5 text-slate-500">
            {notice.stage > 0 ? `آخر إشعار: ${STAGE_LABELS[notice.stage]}` : "جاري إرسال الإشعار الأول"}
            {!suspended && notice.next_at ? ` · التالي ${shortDate(notice.next_at)}` : ""}
          </p>
        )}
        <button
          type="button"
          disabled={pending}
          onClick={() => {
            if (!window.confirm(suspended ? "إيقاف الإشعارات وإرجاع وصول الطالب للكورس؟" : "إيقاف إشعارات التأخير لهذا الطالب؟"))
              return;
            start(async () => {
              const r = await cancelLateNotices(notice.id);
              if (!r.success) setError(r.message ?? "تعذر الإيقاف");
              else router.refresh();
            });
          }}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2 py-1 text-[11px] font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-60"
        >
          {pending ? <Loader2 className="h-3 w-3 animate-spin" /> : <X className="h-3 w-3" />}
          {suspended ? "إلغاء ورجوع الوصول" : "إيقاف الإشعارات"}
        </button>
        {error && <p className="text-[11px] font-bold text-red-600">{error}</p>}
      </div>
    );
  }

  if (state.blocked) {
    return <span className="text-[11px] text-slate-400">إشعارات التأخير: {state.blocked}</span>;
  }

  const v = Number(value) || 0;
  const d = Number(due) || 0;
  // أقساط (افتراضي لو المستحق أقل من سعر الاشتراك): الغرامة من القسط.
  // دفعة واحدة: الغرامة من سعر الاشتراك، والرابع الأكبر بين إلغاء الخصم و20%.
  const activePlan: LatePlan = plan || (d > 0 && d < v ? "installments" : "single");
  const base = activePlan === "installments" ? d : v;
  const f1 = lateFine(base, LATE_FINE_1, currency);
  const f2 = lateFine(base, LATE_FINE_2, currency);
  const f3 = lateFine(base, LATE_FINE_3, currency);
  const lv = Number(list) || v;
  const promo = Math.max(0, lv - v);
  const usePromo = activePlan === "single" && promo > 0 && promo >= f3;

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg bg-[#07152E] px-2.5 py-1.5 text-[11px] font-bold text-[#F7B548] hover:bg-[#0B1D3D]"
      >
        <BellRing className="h-3.5 w-3.5" />
        تفعيل إشعارات التأخير
      </button>
    );
  }

  const inputCls =
    "w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-bold text-[#07152E] focus:border-[#F7B548] focus:outline-none";

  return (
    <div className="w-[260px] space-y-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-right">
      <p className="text-[11px] font-black text-[#07152E]">رحلة الـ 4 إشعارات (تبدأ الآن)</p>
      <div className="grid grid-cols-2 gap-1 rounded-lg bg-white/70 p-1 text-[11px] font-black">
        {(["installments", "single"] as const).map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => setPlan(p)}
            className={`rounded-md px-2 py-1.5 ${activePlan === p ? "bg-[#07152E] text-white" : "text-slate-600 hover:bg-white"}`}
          >
            {p === "installments" ? "أقساط" : "دفعة واحدة"}
          </button>
        ))}
      </div>
      <p className="text-[10px] leading-4 text-slate-500">
        {activePlan === "installments"
          ? "الغرامة من القسط المتأخر، والرابع 20% من القسط."
          : "الغرامة من سعر الاشتراك، والرابع الأكبر بين إلغاء الخصم و20%."}
      </p>
      <label className="block text-[11px] font-bold text-slate-600">
        {activePlan === "installments" ? "القسط المتأخر" : "المبلغ المستحق"} ({word})
        <input className={inputCls} type="number" min={0} value={due} onChange={(e) => setDue(e.target.value)} />
      </label>
      <label className="block text-[11px] font-bold text-slate-600">
        قيمة الاشتراك في الكورس ({word}){activePlan === "single" ? " — تُحسب منها الغرامة" : ""}
        <input className={inputCls} type="number" min={0} value={value} onChange={(e) => setValue(e.target.value)} />
      </label>
      <label className="block text-[11px] font-bold text-slate-600">
        السعر الأصلي قبل الخصم ({word}){state.defaults.promoLabel ? ` — ${state.defaults.promoLabel}` : ""}
        <input className={inputCls} type="number" min={0} value={list} onChange={(e) => setList(e.target.value)} />
      </label>
      <label className="block text-[11px] font-bold text-slate-600">
        تاريخ الاستحقاق
        <input className={inputCls} type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
      </label>
      <ul className="space-y-0.5 rounded-lg bg-white/70 p-2 text-[11px] leading-5 text-slate-600">
        <li>1) الآن: تذكير بـ {fmt(d)} {word}</li>
        <li>2) بعد يومين: غرامة 5% = {fmt(f1)} ← المطلوب {fmt(d + f1)}</li>
        <li>3) بعد 4 أيام: إشعار أخير + غرامة 10% = {fmt(f2)} ← {fmt(d + f2)}</li>
        <li>
          4) بعد 6 أيام: إيقاف مؤقت +{" "}
          {usePromo
            ? `إلغاء الخصم (${fmt(promo)}) ← ${fmt(d + promo)}`
            : `غرامة 20% = ${fmt(f3)} ← ${fmt(d + f3)}`}
        </li>
      </ul>
      <p className="text-[10px] leading-4 text-slate-500">
        بعد الإنذار: المحاضرة الثانية من الكورس تبعت الإشعار التالي فورًا، والثالثة تبعت الإشعار الرابع وتوقف الكورس مباشرة (المحاضرات المجانية لا تُحسب).
      </p>
      <div className="flex gap-2">
        <button
          type="button"
          disabled={pending}
          onClick={() =>
            start(async () => {
              setError(null);
              const r = await startLateNotices({
                paymentId,
                dueAmount: d,
                subscriptionValue: v,
                listValue: lv,
                dueDate: dueDate || null,
                plan: activePlan,
              });
              if (!r.success) setError(r.message ?? "تعذر التفعيل");
              else {
                setOpen(false);
                router.refresh();
              }
            })
          }
          className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg bg-[#F7B548] px-3 py-1.5 text-xs font-black text-[#07152E] disabled:opacity-60"
        >
          {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <BellRing className="h-3.5 w-3.5" />}
          ابدأ وأرسل الأول
        </button>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-600"
        >
          إلغاء
        </button>
      </div>
      {error && <p className="text-[11px] font-bold text-red-600">{error}</p>}
    </div>
  );
}
