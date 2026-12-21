"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { FlaskConical, KeyRound, Search, Send } from "lucide-react";

import { sendLicense, updateLicense } from "@/lib/admin/emails/licenses";
import {
  LICENSE_DAYS,
  LICENSE_STATUS_LABEL,
  addDays,
  type LicenseRow,
  type LicenseStatus,
} from "@/lib/admin/emails/license-shared";

type Props = { rows: LicenseRow[]; missing: boolean };

const STALE_PAGE = "ما اتحفظش — غالبًا الموقع اتحدّث والصفحة مفتوحة من قبلها. اعملي تحديث للصفحة (Refresh) وجربي تاني.";

const STATUS_STYLE: Record<LicenseStatus, string> = {
  active: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  expired: "bg-red-50 text-red-700 ring-red-200",
  not_needed: "bg-slate-100 text-slate-600 ring-slate-200",
  not_sent: "bg-amber-50 text-amber-700 ring-amber-200",
  no_key: "bg-white text-slate-500 ring-slate-200",
};

const CELL = "border-b border-slate-100 px-2.5 py-2 align-middle text-[11px]";
const INPUT =
  "w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[11px] font-semibold text-[#07152E] outline-none focus:border-[#F7B548]";

export default function LicensesTable({ rows, missing }: Props) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<"all" | LicenseStatus>("all");
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: rows.length };
    for (const r of rows) c[r.status] = (c[r.status] ?? 0) + 1;
    return c;
  }, [rows]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return rows.filter(
      (r) =>
        (status === "all" || r.status === status) &&
        (!term ||
          r.name.toLowerCase().includes(term) ||
          r.email.toLowerCase().includes(term) ||
          r.phone.includes(term) ||
          r.country.toLowerCase().includes(term) ||
          r.activationKey.toLowerCase().includes(term)),
    );
  }, [rows, search, status]);

  function save(id: string, patch: Parameters<typeof updateLicense>[1]) {
    setBusyId(id);
    startTransition(async () => {
      try {
        const result = await updateLicense(id, patch);
        if (!result.success) setFeedback({ ok: false, text: result.message });
        router.refresh();
      } catch {
        setFeedback({ ok: false, text: STALE_PAGE });
      } finally {
        setBusyId(null);
      }
    });
  }

  function send(row: LicenseRow, test: boolean) {
    if (!row.activationKey.trim()) {
      setFeedback({ ok: false, text: `اكتبي رمز التفعيل لـ ${row.name} الأول.` });
      return;
    }
    if (!test) {
      const again = row.sentAt ? `\n\nملحوظة: الإيميل اتبعت له قبل كده يوم ${row.sentAt}.` : "";
      const paused = row.suspended ? "\n\n⚠️ تنبيه: اشتراك الطالب ده في CSD موقوف." : "";
      if (
        !window.confirm(
          `هيتبعت إيميل رمز التفعيل لـ ${row.name} (${row.email})، ونسخة لك ولـ Present Trade و Florin و Andrew.${again}${paused}\n\nمتابعة؟`,
        )
      ) {
        return;
      }
    }
    setBusyId(row.id);
    setFeedback(null);
    startTransition(async () => {
      try {
        const result = await sendLicense(row.id, { test });
        setFeedback({ ok: result.success, text: result.message });
        router.refresh();
      } catch {
        setFeedback({ ok: false, text: STALE_PAGE });
      } finally {
        setBusyId(null);
      }
    });
  }

  if (missing) {
    return (
      <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[12px] font-bold text-red-700">
        جدول الرخص لسه مش موجود — شغّلي ملف 20261221_emails_center.sql في Supabase.
      </p>
    );
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-white p-4">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FFF4DF] text-[#C88712]">
          <KeyRound size={17} />
        </span>
        <div className="me-auto">
          <p className="text-[14px] font-black text-[#07152E]">رخص Civil Site Design التعليمية</p>
          <p className="text-[11px] font-semibold text-slate-500">
            أي طالب مشترك في CSD بيظهر هنا لوحده. البداية لو فاضية = تاريخ إرسال الإيميل، والنهاية تلقائي بعد {LICENSE_DAYS} يوم
            (تقدري تعدّلي الاتنين). الإيميل بالإنجليزي وبيتبعت من licenses@ ونسخة لك ولـ Present Trade و Florin و Andrew.
          </p>
        </div>
        <label className="relative">
          <Search size={13} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="بحث بالاسم أو الإيميل أو الرمز"
            className={`${INPUT} w-[230px] pr-8`}
          />
        </label>
      </div>

      <div className="flex flex-wrap gap-2">
        {(["all", "active", "not_sent", "no_key", "expired", "not_needed"] as const).map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => setStatus(key)}
            className={`rounded-lg px-3 py-1.5 text-[11px] font-black ring-1 ${
              status === key ? "bg-[#07152E] text-white ring-[#07152E]" : "bg-white text-[#07152E] ring-slate-200"
            }`}
          >
            {key === "all" ? "الكل" : LICENSE_STATUS_LABEL[key]} ({counts[key] ?? 0})
          </button>
        ))}
      </div>

      {feedback ? (
        <p
          className={`rounded-xl border px-4 py-3 text-[12px] font-bold ${
            feedback.ok ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          {feedback.text}
        </p>
      ) : null}

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
        <table className="w-full min-w-[1450px] border-collapse text-right">
          <thead className="bg-[#F8FAFC] text-[10px] font-black text-slate-500">
            <tr>
              <th className={`${CELL} sticky right-0 z-10 w-[210px] bg-[#F8FAFC]`}>الطالب</th>
              <th className={CELL}>نوع الاشتراك</th>
              <th className={CELL} title="يوم قبول الاشتراك في CSD على المنصة — والطلاب القدام المستوردين من الإكسيل: تاريخهم في الإكسيل">تاريخ تفعيل الكورس</th>
              <th className={`${CELL} w-[260px]`}>رمز التفعيل</th>
              <th className={`${CELL} w-[140px]`}>بداية التفعيل</th>
              <th className={`${CELL} w-[140px]`}>نهاية التفعيل</th>
              <th className={CELL}>إرسال الإيميل</th>
              <th className={CELL}>الحالة</th>
              <th className={`${CELL} w-[200px]`}>ملاحظات</th>
              <th className={CELL}>إرسال</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((row) => (
              <tr key={row.id} className={busyId === row.id ? "opacity-60" : ""}>
                <td className={`${CELL} sticky right-0 z-10 bg-white`}>
                  <p className="flex flex-wrap items-center gap-1.5 font-black text-[#07152E]">
                    {row.name}
                    {row.suspended ? (
                      <span
                        className="rounded-md bg-red-50 px-1.5 py-0.5 text-[9px] font-black text-red-700 ring-1 ring-red-200"
                        title="اشتراكه في CSD موقوف على المنصة"
                      >
                        ⏸ موقوف
                      </span>
                    ) : null}
                  </p>
                  <p className="text-[10px] font-semibold text-slate-400" dir="ltr">
                    {row.email || "—"}
                  </p>
                  {row.country || row.phone ? (
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[10px] font-semibold text-slate-500">
                      {row.country ? <span>{row.country}</span> : null}
                      {row.country && row.phone ? <span className="text-slate-300">·</span> : null}
                      {row.phone ? (
                        <span dir="ltr" className="font-mono">
                          {row.phone}
                        </span>
                      ) : null}
                    </p>
                  ) : null}
                  {!row.hasAccount ? <p className="text-[9px] font-bold text-amber-600">مالوش حساب على المنصة</p> : null}
                </td>
                <td className={`${CELL} font-bold text-[#07152E]`}>{row.subscription}</td>
                <td className={`${CELL} text-slate-600`} dir="ltr">
                  {row.enrolledOn || "—"}
                </td>
                <td className={CELL}>
                  <textarea
                    key={`k-${row.activationKey}`}
                    defaultValue={row.activationKey}
                    rows={row.activationKey.includes("\n") || row.activationKey.includes("&") ? 2 : 1}
                    dir="ltr"
                    placeholder="XXXXX-XXXXX-XXXXX-..."
                    onBlur={(e) => {
                      if (e.target.value.trim() !== row.activationKey.trim()) save(row.id, { activationKey: e.target.value });
                    }}
                    className={`${INPUT} resize-y font-mono`}
                  />
                </td>
                <td className={CELL}>
                  <input
                    key={`s-${row.startsOn}`}
                    type="date"
                    defaultValue={row.startsOn ?? ""}
                    onBlur={(e) => {
                      if ((e.target.value || null) !== row.startsOn) save(row.id, { startsOn: e.target.value || null });
                    }}
                    className={INPUT}
                  />
                  {!row.startsOn ? (
                    <p className="mt-0.5 text-[9px] font-bold text-slate-400">
                      {row.effectiveStart ? `تلقائي: ${row.effectiveStart}` : "تلقائي: يوم الإرسال"}
                    </p>
                  ) : null}
                </td>
                <td className={CELL}>
                  <input
                    key={`e-${row.expiresOn}`}
                    type="date"
                    defaultValue={row.expiresOn ?? ""}
                    onBlur={(e) => {
                      if ((e.target.value || null) !== row.expiresOn) save(row.id, { expiresOn: e.target.value || null });
                    }}
                    className={INPUT}
                  />
                  {row.autoEnd ? (
                    <p className="mt-0.5 text-[9px] font-bold text-slate-400">
                      {row.effectiveEnd
                        ? `تلقائي: ${row.effectiveEnd}`
                        : `تلقائي: بعد ${LICENSE_DAYS} يوم (${addDays(new Date().toISOString().slice(0, 10), LICENSE_DAYS)} لو اتبعت النهارده)`}
                    </p>
                  ) : null}
                </td>
                <td className={`${CELL} text-slate-600`} dir="ltr">
                  {row.sentAt || "—"}
                </td>
                <td className={CELL}>
                  <span className={`inline-block rounded-lg px-2 py-1 text-[10px] font-black ring-1 ${STATUS_STYLE[row.status]}`}>
                    {LICENSE_STATUS_LABEL[row.status]}
                  </span>
                  <label className="mt-1 flex cursor-pointer items-center gap-1 text-[9px] font-bold text-slate-500">
                    <input
                      type="checkbox"
                      checked={row.statusOverride === "not_needed"}
                      onChange={(e) => save(row.id, { notNeeded: e.target.checked })}
                      className="h-3 w-3 accent-[#07152E]"
                    />
                    لا يحتاج
                  </label>
                </td>
                <td className={CELL}>
                  <textarea
                    key={`n-${row.notes}`}
                    defaultValue={row.notes}
                    rows={1}
                    onBlur={(e) => {
                      if (e.target.value.trim() !== row.notes.trim()) save(row.id, { notes: e.target.value });
                    }}
                    className={`${INPUT} resize-y`}
                  />
                </td>
                <td className={CELL}>
                  <div className="flex flex-col gap-1">
                    <button
                      type="button"
                      disabled={busyId === row.id || row.status === "not_needed"}
                      onClick={() => send(row, false)}
                      className="inline-flex items-center justify-center gap-1 rounded-lg bg-[#F7B548] px-2.5 py-1.5 text-[10px] font-black text-[#07152E] hover:bg-[#f0a92e] disabled:opacity-40"
                    >
                      <Send size={11} />
                      {row.sentAt ? "إرسال تاني" : "إرسال الإيميل"}
                    </button>
                    <button
                      type="button"
                      disabled={busyId === row.id}
                      onClick={() => send(row, true)}
                      className="inline-flex items-center justify-center gap-1 rounded-lg bg-white px-2.5 py-1 text-[10px] font-bold text-slate-500 ring-1 ring-slate-200 hover:bg-slate-50 disabled:opacity-40"
                      title="يبعت نفس الإيميل لإيميلك انتي بس، من غير نسخة لحد"
                    >
                      <FlaskConical size={11} />
                      تجربة لي
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={10} className="px-4 py-8 text-center text-[12px] font-bold text-slate-400">
                  مفيش صفوف.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </section>
  );
}
