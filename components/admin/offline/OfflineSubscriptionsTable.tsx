"use client";

import { BellRing, Check, Loader2, Pause, Play, RefreshCw, Save, Search, Unlink, X } from "lucide-react";
import { Fragment, useMemo, useState, useTransition } from "react";

import {
  activateOfflineSubscription,
  dismissOfflineRequest,
  saveOfflineSubscription,
  stopOfflineSubscription,
  unbindOfflineDevice,
  type OfflineAdminRow,
  type OfflineSubscriptionInput,
} from "@/lib/actions/admin/offline-subscriptions";

/*
 * جدول الاشتراكات الأوفلاين (منى 31/12/2026):
 * - نوع التفعيل: كورس كامل (مستوى واحد) أو 10 محاضرات من كورسات متنوعة.
 * - في «10 محاضرات» عمود الكورس فلتر للمحاضرات بس؛ المحاضرات المختارة بتفضل فوق القائمة حتى لو الفلتر اتغير.
 * - الجهاز: موبايل أو كمبيوتر، وأول جهاز من النوع ده بيتربط لوحده (وفيه «إلغاء ربط الجهاز»).
 * - التفعيل / التجديد = 30 يوم، والدفعة بتتسجل دخل منفصل في المالية.
 */
const DEFAULT_PRICE: Record<string, number> = { SAR: 30, EGP: 200 };
const STATUS_LABEL: Record<string, { label: string; className: string }> = {
  active: { label: "مفعّل", className: "bg-emerald-100 text-emerald-800" },
  expired: { label: "منتهي", className: "bg-amber-100 text-amber-800" },
  stopped: { label: "موقوف", className: "bg-red-100 text-red-700" },
  inactive: { label: "غير مفعّل", className: "bg-slate-100 text-slate-500" },
};
const MAX_LESSONS = 10;

const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Riyadh" }).format(new Date());
const fmtDate = (value: string) => new Intl.DateTimeFormat("ar-EG", { day: "numeric", month: "short", year: "numeric" }).format(new Date(value));
const inputClass = "h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs text-[#07152E] outline-none focus:border-[#F7B548]";

type Draft = OfflineSubscriptionInput;

function initialDraft(row: OfflineAdminRow): Draft {
  const sub = row.subscription;
  const currency = sub?.currency ?? "SAR";
  return {
    mode: sub?.mode ?? "course",
    courseKey: sub?.courseKey ?? row.options[0]?.value ?? null,
    lessonIds: sub?.lessonIds ?? [],
    deviceKind: sub?.deviceKind ?? "mobile",
    amount: sub?.amount ?? DEFAULT_PRICE[currency] ?? null,
    currency,
    paidOn: sub?.paidOn ?? today(),
  };
}

function Row({ row }: { row: OfflineAdminRow }) {
  const [draft, setDraft] = useState<Draft>(() => initialDraft(row));
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [isPending, startTransition] = useTransition();
  const status = row.subscription?.status ?? "inactive";
  const lessonLabel = useMemo(() => new Map(row.lessons.map((lesson) => [lesson.id, lesson])), [row.lessons]);
  const optionLabel = useMemo(() => new Map(row.options.map((option) => [option.value, option.label])), [row.options]);

  const set = (patch: Partial<Draft>) => {
    setMessage(null);
    setDraft((value) => ({ ...value, ...patch }));
  };

  const run = (action: () => Promise<{ success: boolean; message?: string }>, done: string) =>
    startTransition(async () => {
      const result = await action();
      setMessage(result.success ? { ok: true, text: done } : { ok: false, text: result.message ?? "تعذّر الحفظ" });
    });

  const toggleLesson = (id: string) => {
    const selected = draft.lessonIds.includes(id);
    if (!selected && draft.lessonIds.length >= MAX_LESSONS) {
      setMessage({ ok: false, text: "الحد الأقصى 10 محاضرات." });
      return;
    }
    set({ lessonIds: selected ? draft.lessonIds.filter((x) => x !== id) : [...draft.lessonIds, id] });
  };

  const courseLessonsCount = row.lessons.filter((lesson) => lesson.courseKey === draft.courseKey).length;
  const filtered = row.lessons.filter((lesson) => lesson.courseKey === draft.courseKey && !draft.lessonIds.includes(lesson.id));

  return (
    <Fragment>
      <tr className="border-b border-slate-100 align-top">
        <td className={`sticky right-0 z-10 min-w-52 px-3 py-3 ${row.request ? "bg-amber-50" : "bg-white"}`}>
          <p className="text-sm font-black text-[#07152E]">
            {row.name}
            {row.isTeam ? <span className="mr-1 rounded bg-slate-100 px-1.5 py-0.5 text-[9px] font-black text-slate-500">فريق</span> : null}
          </p>
          <p className="text-[11px] text-slate-500">{row.email}</p>
          {row.request ? (
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 rounded-full bg-[#F7B548] px-2 py-0.5 text-[10px] font-black text-[#07152E]">
                <BellRing className="h-3 w-3" /> طلب تفعيل · {fmtDate(row.request.at)}
              </span>
              <button
                type="button"
                disabled={isPending}
                onClick={() => run(() => dismissOfflineRequest(row.userId), "اتجاهل الطلب ✓")}
                className="inline-flex items-center gap-0.5 rounded-full border border-slate-300 bg-white px-2 py-0.5 text-[10px] font-black text-slate-600 hover:border-red-300 hover:text-red-600 disabled:opacity-50"
              >
                <X className="h-3 w-3" /> تجاهل الطلب
              </button>
            </div>
          ) : null}
        </td>
        <td className="px-2 py-3">
          <select value={draft.mode} onChange={(e) => set({ mode: e.target.value as Draft["mode"] })} className={inputClass}>
            <option value="course">كورس كامل</option>
            <option value="lectures">10 محاضرات</option>
          </select>
        </td>
        <td className="px-2 py-3">
          <select value={draft.courseKey ?? ""} onChange={(e) => set({ courseKey: e.target.value })} className={`${inputClass} max-w-56`}>
            {row.options.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          {draft.mode === "lectures" ? <p className="mt-1 text-[10px] font-bold text-slate-400">فلتر لاختيار المحاضرات</p> : null}
        </td>
        <td className="px-2 py-3">
          {draft.mode === "course" ? (
            <span className="text-[11px] font-bold text-slate-600">كل محاضرات المستوى ({courseLessonsCount})</span>
          ) : (
            <button
              type="button"
              onClick={() => setOpen((value) => !value)}
              className={`rounded-lg border px-3 py-1.5 text-[11px] font-black ${open ? "border-[#F7B548] bg-amber-50" : "border-slate-200 bg-white"} text-[#07152E]`}
            >
              اختيار المحاضرات ({draft.lessonIds.length}/{MAX_LESSONS})
            </button>
          )}
        </td>
        <td className="px-2 py-3">
          <select value={draft.deviceKind} onChange={(e) => set({ deviceKind: e.target.value as Draft["deviceKind"] })} className={inputClass}>
            <option value="mobile">موبايل</option>
            <option value="desktop">كمبيوتر</option>
          </select>
          {row.device ? (
            <div className="mt-1 flex items-center gap-1 text-[10px] font-bold text-slate-500">
              مربوط: {row.device.label ?? (row.device.kind === "mobile" ? "موبايل" : "كمبيوتر")}
              <button
                type="button"
                disabled={isPending}
                onClick={() => run(() => unbindOfflineDevice(row.userId), "اتلغى ربط الجهاز ✓")}
                title="إلغاء ربط الجهاز"
                className="text-red-500 hover:text-red-700"
              >
                <Unlink className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <p className="mt-1 text-[10px] font-bold text-slate-400">لم يُربط جهاز بعد</p>
          )}
        </td>
        <td className="px-2 py-3">
          <div className="flex gap-1">
            <input
              type="number"
              min={0}
              value={draft.amount ?? ""}
              onChange={(e) => set({ amount: e.target.value === "" ? null : Number(e.target.value) })}
              className={`${inputClass} w-20`}
            />
            <select
              value={draft.currency}
              onChange={(e) => set({ currency: e.target.value, amount: DEFAULT_PRICE[e.target.value] ?? draft.amount })}
              className={inputClass}
            >
              <option value="SAR">ريال</option>
              <option value="EGP">جنيه</option>
              <option value="USD">دولار</option>
            </select>
          </div>
        </td>
        <td className="px-2 py-3">
          <input type="date" value={draft.paidOn ?? ""} onChange={(e) => set({ paidOn: e.target.value })} className={`${inputClass} w-36`} />
        </td>
        <td className="min-w-52 px-2 py-3">
          <span className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-black ${STATUS_LABEL[status].className}`}>
            {STATUS_LABEL[status].label}
          </span>
          {row.subscription?.expiresAt && status !== "inactive" ? (
            <p className="mt-1 text-[10px] font-bold text-slate-500">ينتهي {fmtDate(row.subscription.expiresAt)}</p>
          ) : null}
          <div className="mt-2 flex flex-wrap gap-1">
            {status === "active" ? (
              <>
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => run(() => activateOfflineSubscription(row.userId, draft, "renew"), "اتجدد الاشتراك 30 يوم ✓")}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#07152E] px-2 py-1 text-[11px] font-black text-[#F7B548] disabled:opacity-50"
                >
                  <RefreshCw className="h-3.5 w-3.5" /> تجديد
                </button>
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => run(() => stopOfflineSubscription(row.userId), "اتوقف الاشتراك ✓")}
                  className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2 py-1 text-[11px] font-black text-red-600 disabled:opacity-50"
                >
                  <Pause className="h-3.5 w-3.5" /> إيقاف
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={isPending}
                onClick={() => run(() => activateOfflineSubscription(row.userId, draft, "activate"), "اتفعّل الاشتراك 30 يوم ✓")}
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2 py-1 text-[11px] font-black text-white disabled:opacity-50"
              >
                <Play className="h-3.5 w-3.5" /> تفعيل
              </button>
            )}
            <button
              type="button"
              disabled={isPending}
              onClick={() => run(() => saveOfflineSubscription(row.userId, draft), "اتحفظ ✓")}
              title="حفظ الاختيارات من غير تغيير التواريخ"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-black text-slate-600 disabled:opacity-50"
            >
              {isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />} حفظ
            </button>
          </div>
          {message ? (
            <p className={`mt-1 text-[10px] font-black ${message.ok ? "text-emerald-700" : "text-red-600"}`}>{message.text}</p>
          ) : null}
        </td>
      </tr>

      {draft.mode === "lectures" && open ? (
        <tr className="border-b border-slate-100 bg-amber-50/30">
          <td colSpan={8} className="px-5 py-3">
            <div className="sticky right-5 max-w-3xl rounded-xl border border-[#F7B548]/40 bg-white p-3">
              <p className="text-xs font-black text-[#07152E]">
                المحاضرات المختارة ({draft.lessonIds.length}/{MAX_LESSONS})
              </p>
              {draft.lessonIds.length ? (
                <ul className="mt-2 space-y-1">
                  {draft.lessonIds.map((id) => {
                    const lesson = lessonLabel.get(id);
                    return (
                      <li key={id} className="flex items-center gap-2 rounded-lg bg-emerald-50 px-2 py-1 text-xs font-bold text-[#07152E]">
                        <input type="checkbox" checked onChange={() => toggleLesson(id)} className="h-4 w-4 accent-emerald-600" />
                        <span>{lesson?.label ?? "محاضرة"}</span>
                        <span className="text-[10px] text-slate-500">— {lesson ? optionLabel.get(lesson.courseKey) : ""}</span>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="mt-1 text-[11px] font-bold text-slate-400">لم يتم اختيار محاضرات بعد.</p>
              )}

              <p className="mt-3 flex items-center gap-1 text-xs font-black text-[#07152E]">
                <Search className="h-3.5 w-3.5" /> محاضرات {draft.courseKey ? optionLabel.get(draft.courseKey) : ""}
                <span className="text-[10px] font-bold text-slate-400">(غيّر الكورس من عمود «الكورس»)</span>
              </p>
              <ul className="mt-2 max-h-72 space-y-1 overflow-y-auto">
                {filtered.map((lesson) => (
                  <li key={lesson.id}>
                    <label className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1 text-xs font-bold text-slate-700 hover:bg-slate-50">
                      <input type="checkbox" checked={false} onChange={() => toggleLesson(lesson.id)} className="h-4 w-4 accent-emerald-600" />
                      {lesson.label}
                    </label>
                  </li>
                ))}
                {filtered.length === 0 ? <li className="text-[11px] font-bold text-slate-400">كل محاضرات الكورس ده مختارة.</li> : null}
              </ul>
              <p className="mt-2 flex items-center gap-1 text-[10px] font-bold text-slate-500">
                <Check className="h-3 w-3" /> بعد الاختيار اضغط «حفظ» أو «تفعيل» / «تجديد» في نفس الصف.
              </p>
            </div>
          </td>
        </tr>
      ) : null}
    </Fragment>
  );
}

export default function OfflineSubscriptionsTable({ rows }: { rows: OfflineAdminRow[] }) {
  const [query, setQuery] = useState("");
  const shown = rows.filter((row) => !query.trim() || `${row.name} ${row.email}`.toLowerCase().includes(query.trim().toLowerCase()));

  return (
    <div className="rounded-3xl border border-slate-200 bg-white shadow-sm">
      <div className="border-b border-slate-100 p-4">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="ابحث بالاسم أو الإيميل"
          className="h-9 w-full max-w-sm rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-[#F7B548]"
        />
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[1100px] text-right">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-black text-slate-500">
              <th className="sticky right-0 z-10 bg-slate-50 px-3 py-2">الطالب</th>
              <th className="px-2 py-2">نوع التفعيل</th>
              <th className="px-2 py-2">الكورس</th>
              <th className="px-2 py-2">المحاضرات</th>
              <th className="px-2 py-2">الجهاز</th>
              <th className="px-2 py-2">قيمة الدفع</th>
              <th className="px-2 py-2">تاريخ الدفع</th>
              <th className="px-2 py-2">الحالة والإجراء</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((row) => (
              <Row key={row.userId} row={row} />
            ))}
            {shown.length === 0 ? (
              <tr>
                <td colSpan={8} className="p-6 text-center text-sm font-bold text-slate-400">
                  لا يوجد طلاب.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </div>
  );
}
