"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Briefcase, FileText, FlaskConical, Pencil, Plus, Search, Send, UserRoundCheck, X } from "lucide-react";

import { getContractUrl, saveHire, searchPlatformUsers, sendHire, setHireStatus } from "@/lib/admin/emails/hires";
import { HIRE_STATUS_LABEL, type HireKind, type HireRow, type HireStatus } from "@/lib/admin/emails/hire-shared";

type Props = { rows: HireRow[]; missing: boolean; kind?: HireKind };

/* نفس الجدول للتوظيف ولملحق عقود الكورسات — بس العناوين والإيميل بيختلفوا. */
const KIND_TEXT = {
  hire: {
    title: "التوظيف — المدربين والموظفين الجدد",
    hint: "خطاب انضمام رسمي بالإنجليزي من careers@، والعقد PDF مرفق للتوقيع. نسخة دايمًا لك ولـ info@present-trade.com، والرد بيوصل للاتنين.",
    add: "موظف جديد",
    formNew: "موظف / مدرب جديد",
    jobTitle: "المسمى الوظيفي (بالإنجليزي — مثال: Civil 3D Instructor)",
    specialty: "المجال / الكورسات (بالإنجليزي)",
    start: "بداية العقد",
    end: "نهاية العقد",
    file: "عقد العمل (PDF) — بيتبعت مرفق مع الإيميل",
    jobColumn: "المسمى الوظيفي",
    contractColumn: "العقد",
    empty: "لسه مفيش موظفين — اضغطي «موظف جديد».",
    mail: "إيميل التوظيف",
  },
  annex: {
    title: "ملحق عقود الكورسات",
    hint: "إيميل رسمي بالإنجليزي من careers@ والملحق PDF مرفق للتوقيع. نسخة دايمًا لك ولـ info@present-trade.com، والرد بيوصل للاتنين.",
    add: "ملحق جديد",
    formNew: "ملحق عقد كورس جديد",
    jobTitle: "الكورس (بالإنجليزي — مثال: Civil 3D Advanced Journey)",
    specialty: "تفاصيل الملحق (بالإنجليزي)",
    start: "بداية الملحق",
    end: "نهاية الملحق",
    file: "ملحق العقد (PDF) — بيتبعت مرفق مع الإيميل",
    jobColumn: "الكورس",
    contractColumn: "الملحق",
    empty: "لسه مفيش ملاحق — اضغطي «ملحق جديد».",
    mail: "إيميل ملحق العقد",
  },
} as const;

/** لو الموقع اتحدّث والصفحة مفتوحة من قبلها، أوامر الحفظ القديمة بترفض. */
const STALE_PAGE = "ما اتحفظش — غالبًا الموقع اتحدّث والصفحة مفتوحة من قبلها. اعملي تحديث للصفحة (Refresh) وجربي تاني.";

type PlatformUser = Awaited<ReturnType<typeof searchPlatformUsers>>[number];

/* اختيار حد مسجل على المنصة: بيملا البيانات في الفورم، وكل خانة تفضل قابلة للتعديل. */
function PlatformUserPicker({
  onPick,
  instructors = false,
}: {
  onPick: (user: PlatformUser) => void;
  /** ملحق العقود: قايمة المدربين بتظهر على طول من غير بحث. */
  instructors?: boolean;
}) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<PlatformUser[]>([]);
  const [loading, setLoading] = useState(false);
  const [picked, setPicked] = useState<string>("");
  const [instructorList, setInstructorList] = useState<PlatformUser[]>([]);

  useEffect(() => {
    if (!instructors) return;
    let cancelled = false;
    void searchPlatformUsers("", { instructors: true }).then((list) => {
      if (!cancelled) setInstructorList(list);
    });
    return () => {
      cancelled = true;
    };
  }, [instructors]);

  useEffect(() => {
    const term = query.trim();
    if (term.length < 2) {
      setResults([]);
      return;
    }
    let cancelled = false;
    setLoading(true);
    const timer = window.setTimeout(async () => {
      const found = await searchPlatformUsers(term);
      if (!cancelled) {
        setResults(found);
        setLoading(false);
      }
    }, 300);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query]);

  return (
    <div className="rounded-xl border border-[#F7B548]/50 bg-[#FFFBF2] p-3">
      <p className="mb-2 flex items-center gap-1.5 text-[11px] font-black text-[#07152E]">
        <UserRoundCheck size={14} className="text-[#C88712]" />
        {instructors
          ? "اختاري المدرب من القايمة، أو ابحثي عن أي حد مسجل — بياناته هتتملا لوحدها وتقدري تعدّليها"
          : "اختاري حد مسجل على المنصة (اختياري) — بياناته هتتملا لوحدها وتقدري تعدّليها"}
      </p>
      <label className="relative block">
        <Search size={13} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="ابحثي بالاسم أو الإيميل..."
          className={`${INPUT} pr-8`}
        />
      </label>
      {picked ? <p className="mt-2 text-[10px] font-bold text-emerald-700">اتملت بيانات: {picked}</p> : null}
      {instructors && query.trim().length < 2 && !picked ? (
        <div className="mt-2 max-h-56 overflow-y-auto rounded-xl border border-slate-200 bg-white">
          <p className="border-b border-slate-100 bg-slate-50 px-3 py-1.5 text-[10px] font-black text-slate-500">
            المدربين المسجلين على المنصة ({instructorList.length})
          </p>
          {instructorList.length === 0 ? (
            <p className="px-3 py-2 text-[11px] font-bold text-slate-400">مفيش مدربين متسجلين بدور «مدرب».</p>
          ) : null}
          {instructorList.map((user) => (
            <button
              key={user.id}
              type="button"
              onClick={() => {
                onPick(user);
                setPicked(user.fullNameAr || user.email);
              }}
              className="flex w-full items-center justify-between gap-3 border-b border-slate-100 px-3 py-2 text-right last:border-b-0 hover:bg-[#FFF4DF]"
            >
              <span>
                <span className="block text-[12px] font-black text-[#07152E]">{user.fullNameAr || "—"}</span>
                <span className="block text-[10px] font-semibold text-slate-400" dir="ltr">
                  {user.email}
                </span>
              </span>
              <span className="shrink-0 text-[10px] font-bold text-slate-500">{user.country}</span>
            </button>
          ))}
        </div>
      ) : null}
      {query.trim().length >= 2 ? (
        <div className="mt-2 max-h-56 overflow-y-auto rounded-xl border border-slate-200 bg-white">
          {loading ? <p className="px-3 py-2 text-[11px] font-bold text-slate-400">جاري البحث...</p> : null}
          {!loading && results.length === 0 ? (
            <p className="px-3 py-2 text-[11px] font-bold text-slate-400">مفيش نتايج.</p>
          ) : null}
          {results.map((user) => (
            <button
              key={user.id}
              type="button"
              onClick={() => {
                onPick(user);
                setPicked(user.fullNameAr || user.email);
                setQuery("");
                setResults([]);
              }}
              className="flex w-full items-center justify-between gap-3 border-b border-slate-100 px-3 py-2 text-right last:border-b-0 hover:bg-[#FFF4DF]"
            >
              <span>
                <span className="block text-[12px] font-black text-[#07152E]">{user.fullNameAr || "—"}</span>
                <span className="block text-[10px] font-semibold text-slate-400" dir="ltr">
                  {user.email}
                </span>
              </span>
              <span className="shrink-0 text-[10px] font-bold text-slate-500">
                {[user.country, user.role === "instructor" ? "مدرب" : ""].filter(Boolean).join(" · ")}
              </span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

const INPUT =
  "w-full rounded-xl border border-slate-200 bg-[#FAFBFC] px-3 py-2 text-[12px] font-semibold text-[#07152E] outline-none focus:border-[#F7B548] focus:bg-white";
const CELL = "border-b border-slate-100 px-3 py-2.5 align-middle text-[11px]";

const STATUS_STYLE: Record<HireStatus, string> = {
  draft: "bg-slate-100 text-slate-600 ring-slate-200",
  sent: "bg-amber-50 text-amber-700 ring-amber-200",
  signed: "bg-emerald-50 text-emerald-700 ring-emerald-200",
};

const FIELDS: Array<{ name: keyof HireRow; label: string; type?: string; required?: boolean; ltr?: boolean; wide?: boolean }> = [
  { name: "fullNameAr", label: "الاسم بالعربي", required: true },
  { name: "fullNameEn", label: "الاسم بالإنجليزي (بيتكتب في الإيميل)", ltr: true },
  { name: "email", label: "الإيميل", type: "email", required: true, ltr: true },
  { name: "phone", label: "الموبايل / واتساب", ltr: true },
  { name: "nationality", label: "الجنسية" },
  { name: "country", label: "دولة الإقامة" },
  { name: "jobTitle", label: "المسمى الوظيفي (بالإنجليزي — مثال: Civil 3D Instructor)", required: true, ltr: true },
  { name: "specialty", label: "المجال / الكورسات (بالإنجليزي)", ltr: true },
  { name: "contractStart", label: "بداية العقد", type: "date" },
  { name: "contractEnd", label: "نهاية العقد", type: "date" },
];

export default function HiresManager({ rows, missing, kind = "hire" }: Props) {
  const t = KIND_TEXT[kind];
  const fields = FIELDS.map((field) =>
    field.name === "jobTitle"
      ? { ...field, label: t.jobTitle }
      : field.name === "specialty"
        ? { ...field, label: t.specialty }
        : field.name === "contractStart"
          ? { ...field, label: t.start }
          : field.name === "contractEnd"
            ? { ...field, label: t.end }
            : field,
  );
  const router = useRouter();
  const [editing, setEditing] = useState<HireRow | "new" | null>(rows.length === 0 ? "new" : null);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);

  function fillFromUser(user: PlatformUser) {
    const form = formRef.current;
    if (!form) return;
    const values: Record<string, string> = {
      fullNameAr: user.fullNameAr,
      fullNameEn: user.fullNameEn,
      email: user.email,
      phone: user.phone,
      country: user.country,
    };
    for (const [name, value] of Object.entries(values)) {
      const field = form.elements.namedItem(name);
      if (field instanceof HTMLInputElement && value) field.value = value;
    }
  }

  if (missing) {
    return (
      <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[12px] font-bold text-red-700">
        جدول التوظيف لسه مش موجود — شغّلي ملف 20261221_emails_center.sql في Supabase.
      </p>
    );
  }

  const current = editing && editing !== "new" ? editing : null;

  function submit(form: HTMLFormElement) {
    const data = new FormData(form);
    setBusy("form");
    setFeedback(null);
    startTransition(async () => {
      try {
        const result = await saveHire(data);
        setFeedback({ ok: result.success, text: result.message });
        if (result.success) {
          setEditing(null);
          router.refresh();
        }
      } catch {
        setFeedback({ ok: false, text: STALE_PAGE });
      } finally {
        setBusy(null);
      }
    });
  }

  function send(row: HireRow, test: boolean) {
    if (!test) {
      const contract = row.hasContract ? "ومعاه العقد مرفق" : "من غير عقد مرفق";
      const again = row.emailSentAt ? `\n\nملحوظة: الإيميل اتبعت قبل كده.` : "";
      if (!window.confirm(`هيتبعت ${t.mail} لـ ${row.fullNameAr} (${row.email}) ${contract}، ونسخة لك ولـ Present Trade.${again}\n\nمتابعة؟`)) {
        return;
      }
    }
    setBusy(row.id);
    setFeedback(null);
    startTransition(async () => {
      try {
        const result = await sendHire(row.id, { test });
        setFeedback({ ok: result.success, text: result.message });
        router.refresh();
      } catch {
        setFeedback({ ok: false, text: STALE_PAGE });
      } finally {
        setBusy(null);
      }
    });
  }

  function openContract(row: HireRow) {
    startTransition(async () => {
      const result = await getContractUrl(row.id);
      if (result.success && result.url) window.open(result.url, "_blank", "noopener");
      else setFeedback({ ok: false, text: result.message });
    });
  }

  function changeStatus(row: HireRow, status: HireStatus) {
    setBusy(row.id);
    startTransition(async () => {
      const result = await setHireStatus(row.id, status);
      setBusy(null);
      if (!result.success) setFeedback({ ok: false, text: result.message });
      router.refresh();
    });
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FFF4DF] text-[#C88712]">
          <Briefcase size={17} />
        </span>
        <div className="me-auto">
          <p className="text-[14px] font-black text-[#07152E]">{t.title}</p>
          <p className="text-[11px] font-semibold text-slate-500">{t.hint}</p>
        </div>
        <button
          type="button"
          onClick={() => setEditing("new")}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#07152E] px-4 py-2 text-[12px] font-black text-white"
        >
          <Plus size={14} /> {t.add}
        </button>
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

      {editing ? (
        <form
          ref={formRef}
          key={current?.id ?? "new"}
          onSubmit={(e) => {
            e.preventDefault();
            submit(e.currentTarget);
          }}
          className="space-y-4 rounded-2xl border border-[#F7B548]/50 bg-white p-5"
        >
          <div className="flex items-center justify-between">
            <p className="text-[14px] font-black text-[#07152E]">{current ? `تعديل: ${current.fullNameAr}` : t.formNew}</p>
            <button type="button" onClick={() => setEditing(null)} className="text-slate-400 hover:text-slate-600" aria-label="إغلاق">
              <X size={16} />
            </button>
          </div>
          {current ? <input type="hidden" name="id" value={current.id} /> : null}
          <input type="hidden" name="kind" value={kind} />

          <PlatformUserPicker onPick={fillFromUser} instructors={kind === "annex"} />

          <div className="grid gap-3 md:grid-cols-2">
            {fields.map((field) => (
              <label key={field.name}>
                <span className="mb-1 block text-[10px] font-black text-[#07152E]">
                  {field.label} {field.required ? <span className="text-red-500">*</span> : null}
                </span>
                <input
                  name={field.name}
                  type={field.type ?? "text"}
                  required={field.required}
                  defaultValue={current ? String(current[field.name] ?? "") : ""}
                  dir={field.ltr ? "ltr" : undefined}
                  className={INPUT}
                />
              </label>
            ))}
          </div>

          <label className="block">
            <span className="mb-1 block text-[10px] font-black text-[#07152E]">ملاحظات</span>
            <textarea name="notes" defaultValue={current?.notes ?? ""} className={`${INPUT} min-h-[70px]`} />
          </label>

          <label className="block rounded-xl border border-dashed border-slate-300 bg-[#FAFBFC] p-4">
            <span className="mb-1 block text-[11px] font-black text-[#07152E]">
              {t.file}
            </span>
            {current?.hasContract ? (
              <span className="mb-2 block text-[10px] font-bold text-emerald-700">
                مرفوع: {current.contractFilename} — اختاري ملف جديد لو عايزة تستبدليه
              </span>
            ) : null}
            <input name="contract" type="file" accept="application/pdf,.pdf" className="text-[11px]" />
          </label>

          {feedback && !feedback.ok ? (
            <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[12px] font-bold text-red-700">
              {feedback.text}
            </p>
          ) : null}

          <div className="flex gap-2">
            <button
              type="submit"
              disabled={busy === "form"}
              className="rounded-xl bg-[#F7B548] px-5 py-2 text-[12px] font-black text-[#07152E] disabled:opacity-50"
            >
              {busy === "form" ? "جاري الحفظ..." : "حفظ"}
            </button>
            <button type="button" onClick={() => setEditing(null)} className="rounded-xl bg-white px-4 py-2 text-[12px] font-bold text-slate-500 ring-1 ring-slate-200">
              إلغاء
            </button>
          </div>
        </form>
      ) : null}

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
        <table className="w-full min-w-[1150px] border-collapse text-right">
          <thead className="bg-[#F8FAFC] text-[10px] font-black text-slate-500">
            <tr>
              <th className={CELL}>الاسم</th>
              <th className={CELL}>التواصل</th>
              <th className={CELL}>الجنسية / الإقامة</th>
              <th className={CELL}>{t.jobColumn}</th>
              <th className={CELL}>{t.contractColumn}</th>
              <th className={CELL}>الحالة</th>
              <th className={CELL}>ملاحظات</th>
              <th className={CELL}>إجراءات</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className={busy === row.id ? "opacity-60" : ""}>
                <td className={CELL}>
                  <p className="font-black text-[#07152E]">{row.fullNameAr}</p>
                  {row.fullNameEn ? <p className="text-[10px] text-slate-400" dir="ltr">{row.fullNameEn}</p> : null}
                </td>
                <td className={CELL} dir="ltr">
                  <p className="text-right font-semibold text-[#07152E]">{row.email}</p>
                  {row.phone ? <p className="text-right text-[10px] text-slate-400">{row.phone}</p> : null}
                </td>
                <td className={`${CELL} text-slate-600`}>{[row.nationality, row.country].filter(Boolean).join(" / ") || "—"}</td>
                <td className={CELL}>
                  <p className="font-bold text-[#07152E]">{row.jobTitle}</p>
                  {row.specialty ? <p className="text-[10px] text-slate-500">{row.specialty}</p> : null}
                </td>
                <td className={CELL}>
                  <p className="text-slate-600" dir="ltr">
                    {row.contractStart || "—"} → {row.contractEnd || "—"}
                  </p>
                  {row.hasContract ? (
                    <button type="button" onClick={() => openContract(row)} className="mt-1 inline-flex items-center gap-1 text-[10px] font-black text-[#C88712] hover:underline">
                      <FileText size={11} /> {row.contractFilename || "العقد"}
                    </button>
                  ) : (
                    <p className="mt-1 text-[10px] font-bold text-amber-600">مفيش عقد مرفوع</p>
                  )}
                </td>
                <td className={CELL}>
                  <select
                    value={row.status}
                    onChange={(e) => changeStatus(row, e.target.value as HireStatus)}
                    className={`rounded-lg px-2 py-1 text-[10px] font-black ring-1 ${STATUS_STYLE[row.status]}`}
                  >
                    {(Object.keys(HIRE_STATUS_LABEL) as HireStatus[]).map((s) => (
                      <option key={s} value={s}>
                        {HIRE_STATUS_LABEL[s]}
                      </option>
                    ))}
                  </select>
                  {row.emailSentAt ? (
                    <p className="mt-1 text-[9px] font-bold text-slate-400" dir="ltr">
                      {row.emailSentAt.slice(0, 10)}
                    </p>
                  ) : null}
                </td>
                <td className={`${CELL} max-w-[220px] whitespace-pre-wrap text-slate-600`}>{row.notes || "—"}</td>
                <td className={CELL}>
                  <div className="flex flex-col gap-1">
                    <button
                      type="button"
                      disabled={busy === row.id}
                      onClick={() => send(row, false)}
                      className="inline-flex items-center justify-center gap-1 rounded-lg bg-[#F7B548] px-2.5 py-1.5 text-[10px] font-black text-[#07152E] disabled:opacity-40"
                    >
                      <Send size={11} /> {row.emailSentAt ? "إرسال تاني" : "إرسال الإيميل"}
                    </button>
                    <button
                      type="button"
                      disabled={busy === row.id}
                      onClick={() => send(row, true)}
                      className="inline-flex items-center justify-center gap-1 rounded-lg bg-white px-2.5 py-1 text-[10px] font-bold text-slate-500 ring-1 ring-slate-200 disabled:opacity-40"
                    >
                      <FlaskConical size={11} /> تجربة لي
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditing(row)}
                      className="inline-flex items-center justify-center gap-1 rounded-lg bg-white px-2.5 py-1 text-[10px] font-bold text-[#07152E] ring-1 ring-slate-200"
                    >
                      <Pencil size={11} /> تعديل
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {rows.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-8 text-center text-[12px] font-bold text-slate-400">
                  {t.empty}
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </section>
  );
}
