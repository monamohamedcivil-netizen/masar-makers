"use client";

import AccordionPanel from "@/components/admin/common/AccordionPanel";
import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Gift, Mail, Paperclip, Search, Send, X } from "lucide-react";

import { getBroadcastAudienceCount } from "@/lib/admin/announcement-broadcast";
import {
  AUDIENCE_SEGMENT_LABEL,
  toAudienceSegment,
  type AudienceSegment,
} from "@/lib/admin/audience-segments";
import {
  getEmailQuota,
  listEmailPickerStudents,
  sendCustomEmail,
  uploadEmailAttachment,
  type EmailAttachmentRef,
  type EmailCampaignRow,
  type EmailPickerStudent,
} from "@/lib/admin/custom-email";

type Props = {
  recentCampaigns: EmailCampaignRow[];
  /** نوع الإيميل في تبويب «الإيميلات»: إعلان (news@) أو هدية/مكافأة (rewards@). */
  kind?: "announcement" | "reward";
};

const KIND_TEXT = {
  announcement: {
    eyebrow: "إيميل إعلان — من news@masarmakers.com",
    title: "إرسال إعلان (إيميل و/أو إشعار) لكل الطلاب أو لطلاب محددين",
    hint: "إرسال إعلان (إيميل و/أو إشعار) لكل الطلاب أو لطلاب محددين",
  },
  reward: {
    eyebrow: "إيميل هدية / مكافأة — من rewards@masarmakers.com بتصميم ذهبي",
    title: "إرسال هدية أو مكافأة (إيميل و/أو إشعار) لطلاب محددين أو للكل",
    hint: "هدايا ومكافآت بتصميم ذهبي، مع إمكانية إرفاق ملف",
  },
} as const;

type AudienceMode = "all" | "selected" | "test" | "external";

/* الإيميلات الخارجية: إيميل أو أكتر (سطر لكل إيميل أو مفصولين بفاصلة/مسافة)، والاسم واحد للكل (منى 1/1/2027). */
function parseExternalEmails(text: string) {
  return [...new Set((text.match(/[^\s,;|<>]+@[^\s,;|<>]+\.[^\s,;|<>]+/g) ?? []).map((email) => email.trim().toLowerCase()))];
}

const INPUT =
  "w-full rounded-xl border border-slate-200 bg-[#FAFBFC] px-3 text-[11px] font-semibold text-[#07152E] outline-none transition focus:border-[#F7B548] focus:bg-white";

const AUDIENCE_LABEL: Record<string, string> = {
  all: "كل الطلاب",
  selected: "طلاب محددون",
  test: "تجربة لي فقط",
  external: "إيميلات خارجية",
};

const CHANNEL_LABEL: Record<string, string> = {
  email: "إيميل",
  notify: "إشعار",
  both: "إيميل + إشعار",
};

export default function CustomEmailComposer({ recentCampaigns, kind = "announcement" }: Props) {
  const kindText = KIND_TEXT[kind];
  const [attachments, setAttachments] = useState<EmailAttachmentRef[]>([]);
  const [uploading, setUploading] = useState(false);

  async function addAttachment(file: File | null | undefined) {
    if (!file) return;
    setUploading(true);
    setFeedback(null);
    try {
      const form = new FormData();
      form.append("file", file);
      const result = await uploadEmailAttachment(form);
      if (result.success && result.attachment) {
        setAttachments((current) => [...current, result.attachment!]);
      } else {
        setFeedback({ ok: false, text: result.message });
      }
    } finally {
      setUploading(false);
    }
  }
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [buttonText, setButtonText] = useState("");
  const [buttonUrl, setButtonUrl] = useState("");
  const [mode, setMode] = useState<AudienceMode>("test");
  const [externalText, setExternalText] = useState("");
  const [externalName, setExternalName] = useState("");
  const externalList = useMemo(
    () => parseExternalEmails(externalText).map((email) => ({ email, name: externalName.trim() || null })),
    [externalText, externalName],
  );
  const [segment, setSegment] = useState<AudienceSegment>("everyone");
  const [sendEmailChannel, setSendEmailChannel] = useState(true);
  const [sendNotifyChannel, setSendNotifyChannel] = useState(false);
  const [students, setStudents] = useState<EmailPickerStudent[] | null>(
    null,
  );
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [search, setSearch] = useState("");
  const [quota, setQuota] = useState<{
    remaining: number;
    cap: number;
    configured: boolean;
  } | null>(null);
  const [feedback, setFeedback] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  const [openCampaign, setOpenCampaign] = useState<string | null>(null);
  const [openNew, setOpenNew] = useState(false);
  const [openPrevious, setOpenPrevious] = useState(false);

  function applyTemplate(c: EmailCampaignRow) {
    setOpenNew(true);
    setSubject(c.subject);
    setBody(c.body);
    setButtonText(c.button_text ?? "");
    setButtonUrl(c.button_url ?? "");
    setMode("test");
    setSendEmailChannel(c.channels !== "notify");
    setSendNotifyChannel(c.channels === "notify" || c.channels === "both");
    setFeedback({
      ok: true,
      text: "تم تحميل الإيميل في النموذج. عدّلي ما تريدين ثم اختاري المستلمين وأرسلي.",
    });
    document
      .getElementById("custom-email-composer")
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  useEffect(() => {
    getEmailQuota()
      .then(setQuota)
      .catch(() => setQuota(null));
  }, []);

  useEffect(() => {
    if (mode !== "selected" || students) return;

    listEmailPickerStudents()
      .then(setStudents)
      .catch(() => setStudents([]));
  }, [mode, students]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    const list = students ?? [];

    if (!term) return list;

    return list.filter(
      (s) =>
        s.name.toLowerCase().includes(term) ||
        s.email.toLowerCase().includes(term),
    );
  }, [students, search]);

  const allFilteredSelected =
    filtered.length > 0 && filtered.every((s) => selected.has(s.id));

  function toggleAll() {
    setSelected((current) => {
      const next = new Set(current);

      if (allFilteredSelected) {
        filtered.forEach((s) => next.delete(s.id));
      } else {
        filtered.forEach((s) => next.add(s.id));
      }

      return next;
    });
  }

  function toggle(id: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function submit() {
    setFeedback(null);

    if (!subject.trim() || !body.trim()) {
      setFeedback({ ok: false, text: "اكتبي عنوان الرسالة ونصها أولًا." });
      return;
    }

    if (!sendEmailChannel && !sendNotifyChannel) {
      setFeedback({
        ok: false,
        text: "اختاري طريقة الإرسال: إيميل أو إشعار على المنصة أو الاثنين.",
      });
      return;
    }

    if (mode === "selected" && selected.size === 0) {
      setFeedback({ ok: false, text: "اختاري طالبًا واحدًا على الأقل." });
      return;
    }

    if (mode === "external" && externalList.length === 0) {
      setFeedback({ ok: false, text: "اكتبي إيميل صحيح واحد على الأقل." });
      return;
    }

    let allLabel = "كل الطلاب (لا يشمل الحسابات الموقوفة)";
    if (mode === "all") {
      try {
        const a = await getBroadcastAudienceCount(segment);
        allLabel = `${AUDIENCE_SEGMENT_LABEL[segment]}: ${a.count} حساب${a.teamCount > 0 ? ` (منهم ${a.teamCount} من حسابات الفريق)` : ""}، ولا يشمل الحسابات الموقوفة`;
      } catch {
        /* نستخدم الصياغة العامة */
      }
    }

    const target =
      mode === "all"
        ? allLabel
        : mode === "selected"
          ? `${selected.size} طالب`
          : mode === "external"
            ? `${externalList.length} إيميل خارجي (${externalList.map((r) => r.email).join("، ")})`
            : "حسابك أنتِ فقط (تجربة)";

    if (
      mode !== "test" &&
      !window.confirm(
        `سيتم إرسال هذه الرسالة إلى ${target}، ولا يمكن التراجع بعد الإرسال. هل تريدين المتابعة؟`,
      )
    ) {
      return;
    }

    startTransition(async () => {
      const result = await sendCustomEmail({
        subject,
        body,
        audience: mode,
        segment: mode === "all" ? segment : undefined,
        studentIds: mode === "selected" ? [...selected] : undefined,
        externalRecipients: mode === "external" ? externalList : undefined,
        buttonText,
        buttonUrl,
        channels: {
          email: sendEmailChannel,
          notify: sendNotifyChannel,
        },
        kind,
        attachments,
      });

      setFeedback({ ok: result.success, text: result.message });
      router.refresh();
      getEmailQuota().then(setQuota).catch(() => undefined);

      if (result.success && mode !== "test") {
        setSubject("");
        setBody("");
        setButtonText("");
        setButtonUrl("");
        setSelected(new Set());
        setExternalText("");
        setExternalName("");
        setAttachments([]);
      }
    });
  }

  return (
    <div className="space-y-5">
    <AccordionPanel
      title="إيميل جديد"
      hint={kindText.hint}
      open={openNew}
      onToggle={() => setOpenNew((v) => !v)}
    >
    <section id="custom-email-composer" className="overflow-hidden">
      <header className="flex items-center justify-between gap-4 border-b border-slate-200 bg-[#F8FAFC] px-5 py-4">
        <div>
          <p className="text-[10px] font-black text-[#C88712]">
            {kindText.eyebrow}
          </p>
          <h2 className="mt-0.5 text-[18px] font-black text-[#07152E]">
            {kindText.title}
          </h2>
        </div>
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FFF4DF] text-[#C88712]">
          {kind === "reward" ? <Gift size={18} /> : <Mail size={18} />}
        </span>
      </header>

      <div className="grid gap-4 p-5">
        {quota && (
          <p
            className={`rounded-xl border px-4 py-3 text-[11px] font-bold ${
              quota.configured
                ? "border-slate-200 bg-slate-50 text-slate-600"
                : "border-red-200 bg-red-50 text-red-600"
            }`}
          >
            {quota.configured
              ? `المتبقي اليوم من الحد المجاني للإيميلات: ${quota.remaining} من ${quota.cap}. (الإشعارات داخل المنصة بلا حد.)`
              : "خدمة الإرسال (Brevo) غير مفعّلة بعد، لن يعمل الإرسال حتى تُضاف."}
          </p>
        )}

        <label>
          <span className="mb-1.5 block text-[10px] font-black text-[#07152E]">
            عنوان الرسالة
          </span>
          <input
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            maxLength={150}
            className={`${INPUT} h-[42px]`}
            placeholder="مثال: خصم خاص لطلاب مسار ميكرز"
          />
        </label>

        <label>
          <span className="mb-1.5 block text-[10px] font-black text-[#07152E]">
            نص الرسالة
          </span>
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            maxLength={8000}
            className={`${INPUT} min-h-[140px] py-3`}
            placeholder="اكتبي رسالتك هنا. السطور الجديدة تظهر كما هي. سيظهر اسم كل طالب تلقائيًا في التحية."
          />
        </label>

        <div className="grid gap-4 md:grid-cols-2">
          <label>
            <span className="mb-1.5 block text-[10px] font-black text-[#07152E]">
              نص الزر (اختياري)
            </span>
            <input
              value={buttonText}
              onChange={(e) => setButtonText(e.target.value)}
              className={`${INPUT} h-[42px]`}
              placeholder="مثال: سجّلي الآن"
            />
          </label>
          <label>
            <span className="mb-1.5 block text-[10px] font-black text-[#07152E]">
              رابط الزر (اختياري، بدونه لا يظهر زر)
            </span>
            <input
              value={buttonUrl}
              onChange={(e) => setButtonUrl(e.target.value)}
              className={`${INPUT} h-[42px] text-left`}
              dir="ltr"
              placeholder="https://masarmakers.com/courses"
            />
          </label>
        </div>

        <div className="rounded-xl border border-slate-200 bg-[#FAFBFC] p-4">
          <p className="mb-2 text-[11px] font-black text-[#07152E]">
            مرفقات (اختياري — PDF أو صورة أو أي ملف، الإجمالي حتى 7 ميجا، بتوصل مع الإيميل بس)
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {attachments.map((a) => (
              <span
                key={a.path}
                className="inline-flex items-center gap-1.5 rounded-lg bg-white px-2.5 py-1.5 text-[11px] font-bold text-[#07152E] ring-1 ring-slate-200"
              >
                <Paperclip size={12} />
                {a.name}
                <span className="text-slate-400">({Math.max(1, Math.round(a.size / 1024))}KB)</span>
                <button
                  type="button"
                  onClick={() => setAttachments((current) => current.filter((x) => x.path !== a.path))}
                  className="text-slate-400 hover:text-red-500"
                  aria-label="حذف المرفق"
                >
                  <X size={12} />
                </button>
              </span>
            ))}
            <label
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-black ring-1 ring-[#F7B548] ${
                uploading ? "bg-slate-100 text-slate-400" : "bg-[#FFF4DF] text-[#07152E] hover:bg-[#FDEBC8]"
              }`}
            >
              <Paperclip size={12} />
              {uploading ? "جاري الرفع..." : "إضافة مرفق"}
              <input
                type="file"
                className="hidden"
                disabled={uploading || attachments.length >= 5}
                onChange={(e) => {
                  void addAttachment(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
            </label>
          </div>
        </div>

        <div className="space-y-3 rounded-xl border border-amber-200 bg-amber-50/60 p-4">
          <p className="text-[11px] font-black text-[#07152E]">
            طريقة الإرسال
          </p>

          <label className="flex cursor-pointer items-center gap-3">
            <input
              type="checkbox"
              checked={sendEmailChannel}
              onChange={(e) => setSendEmailChannel(e.target.checked)}
              className="h-4 w-4 accent-[#F7B548]"
            />
            <span className="text-[11px] font-bold text-[#07152E]">
              إيميل
            </span>
          </label>

          <label className="flex cursor-pointer items-center gap-3">
            <input
              type="checkbox"
              checked={sendNotifyChannel}
              onChange={(e) => setSendNotifyChannel(e.target.checked)}
              className="h-4 w-4 accent-[#F7B548]"
            />
            <span className="text-[11px] font-bold text-[#07152E]">
              إشعار على المنصة (يظهر في جرس الإشعارات)
            </span>
          </label>
        </div>

        <div className="space-y-3 rounded-xl border border-amber-200 bg-amber-50/60 p-4">
          <p className="text-[11px] font-black text-[#07152E]">
            إلى من سيُرسل؟
          </p>

          {(["test", "all", "selected", "external"] as AudienceMode[]).map((value) => (
            <label
              key={value}
              className="flex cursor-pointer items-center gap-3"
            >
              <input
                type="radio"
                name="email-audience"
                checked={mode === value}
                onChange={() => setMode(value)}
                className="h-4 w-4 accent-[#F7B548]"
              />
              <span className="text-[11px] font-bold text-[#07152E]">
                {value === "test"
                  ? "تجربة: أرسله لإيميلي أنا فقط (أنصح بالبدء بها)"
                  : value === "all"
                    ? "مجموعة كاملة"
                    : value === "selected"
                      ? "طلاب أحددهم بنفسي"
                      : "إيميلات أكتبها بنفسي (حتى لو أصحابها مالهمش حساب)"}
              </span>
            </label>
          ))}

          {mode === "all" ? (
            <div className="pr-7">
              <select
              value={segment}
              onChange={(event) => setSegment(toAudienceSegment(event.target.value))}
              className="h-9 w-full max-w-xs rounded-lg border border-amber-200 bg-white px-2 text-[11px] font-bold text-[#07152E] outline-none focus:border-[#F7B548]"
              >
              {(Object.keys(AUDIENCE_SEGMENT_LABEL) as AudienceSegment[]).map((key) => (
                <option key={key} value={key}>
                  {AUDIENCE_SEGMENT_LABEL[key]}
                </option>
              ))}
            </select>
            </div>
          ) : null}

          {mode === "external" ? (
            <div className="grid gap-2 pr-7 pt-1 sm:grid-cols-[1fr_200px]">
              <div>
                <p className="mb-1 text-[10px] font-black text-[#07152E]">الإيميلات</p>
                <textarea
                  value={externalText}
                  onChange={(e) => setExternalText(e.target.value)}
                  rows={4}
                  dir="ltr"
                  className={`${INPUT} py-2 text-left leading-6`}
                  placeholder={"name1@gmail.com\nname2@gmail.com"}
                />
              </div>
              <div>
                <p className="mb-1 text-[10px] font-black text-[#07152E]">الاسم في التحية</p>
                <input
                  value={externalName}
                  onChange={(e) => setExternalName(e.target.value)}
                  className={`${INPUT} h-[40px]`}
                  placeholder="مثال: بشمهندس"
                />
                <p className="mt-1 text-[10px] font-bold text-slate-400">بيظهر «أهلًا {externalName.trim() || "الاسم"}» لكل الإيميلات. لو فاضي: «أهلًا شريك النجاح».</p>
              </div>
              <p className="text-[10px] font-bold text-slate-500 sm:col-span-2">
                {externalList.length} إيميل صحيح · سطر لكل إيميل أو افصليهم بفاصلة. الرسالة بتوصلهم على الإيميل بس (مالهمش حساب يوصله إشعار).
              </p>
            </div>
          ) : null}

          {mode === "selected" && (
            <div className="space-y-2 pt-1">
              <div className="relative">
                <Search
                  size={14}
                  className="pointer-events-none absolute right-3 top-3 text-slate-400"
                />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className={`${INPUT} h-[40px] pr-9`}
                  placeholder="ابحثي بالاسم أو الإيميل"
                />
              </div>

              <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-amber-200 bg-white px-3 py-2">
                <input
                  type="checkbox"
                  checked={allFilteredSelected}
                  onChange={toggleAll}
                  disabled={filtered.length === 0}
                  className="h-4 w-4 accent-[#F7B548]"
                />
                <span className="text-[11px] font-black text-[#07152E]">
                  {search.trim()
                    ? `تحديد كل نتائج البحث (${filtered.length})`
                    : `تحديد الكل (${filtered.length})`}
                  {" — ثم أزيلي علامة من لا تريدين الإرسال له"}
                </span>
              </label>

              <div className="max-h-80 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200 bg-white">
                {students === null ? (
                  <p className="p-4 text-[11px] font-bold text-slate-500">
                    جارٍ تحميل الطلاب...
                  </p>
                ) : filtered.length === 0 ? (
                  <p className="p-4 text-[11px] font-bold text-slate-500">
                    لا نتائج.
                  </p>
                ) : (
                  filtered.map((student) => (
                    <label
                      key={student.id}
                      className="flex cursor-pointer items-center gap-3 px-3 py-2 hover:bg-slate-50"
                    >
                      <input
                        type="checkbox"
                        checked={selected.has(student.id)}
                        onChange={() => toggle(student.id)}
                        className="h-4 w-4 accent-[#F7B548]"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[11px] font-black text-[#07152E]">
                          {student.name}
                        </span>
                        <span
                          dir="ltr"
                          className="block truncate text-right text-[10px] font-semibold text-slate-500"
                        >
                          {student.email}
                        </span>
                      </span>
                    </label>
                  ))
                )}
              </div>

              <p className="text-[10px] font-bold text-slate-500">
                المختارون: {selected.size}
                {students ? ` من ${students.length} طالب` : ""}
              </p>
            </div>
          )}
        </div>

        {feedback && (
          <div
            className={`rounded-xl border px-4 py-3 text-[11px] font-bold ${
              feedback.ok
                ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                : "border-red-200 bg-red-50 text-red-600"
            }`}
          >
            {feedback.text}
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="button"
            onClick={submit}
            disabled={pending}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#07152E] px-5 text-[11px] font-black text-white transition hover:bg-[#F7B548] hover:text-[#07152E] disabled:opacity-60"
          >
            <Send size={14} />
            {pending ? "جارٍ الإرسال..." : "إرسال"}
          </button>
        </div>

      </div>
    </section>
    </AccordionPanel>

    <AccordionPanel
      title="الإيميلات السابقة"
      hint="آخر الإيميلات المرسلة، ويمكن استخدام أي منها كقالب"
      open={openPrevious}
      onToggle={() => setOpenPrevious((v) => !v)}
    >
      <div className="p-5">
        {recentCampaigns.length === 0 ? (
          <p className="text-center text-[12px] font-bold text-slate-500">لا توجد إيميلات سابقة.</p>
        ) : (
          <>

          <div className="border-t border-slate-100 pt-4">
            <p className="mb-2 text-[11px] font-black text-[#07152E]">
              آخر الإيميلات المرسلة
            </p>
            <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
              {recentCampaigns.map((c) => (
                <div key={c.id} className="px-3 py-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setOpenCampaign(
                          openCampaign === c.id ? null : c.id,
                        )
                      }
                      className="text-right text-[11px] font-black text-[#07152E] underline-offset-2 hover:underline"
                    >
                      {c.subject}
                    </button>
                    <span className="text-[10px] font-bold text-slate-500">
                      {CHANNEL_LABEL[c.channels ?? "email"] ?? "إيميل"} —{" "}
                      {AUDIENCE_LABEL[c.audience] ?? c.audience} — وصل{" "}
                      {c.sent_count}
                      {c.failed_count > 0
                        ? ` / فشل ${c.failed_count}`
                        : ""}{" "}
                      — {new Date(c.created_at).toLocaleString("ar-EG")}
                    </span>
                  </div>

                  {openCampaign === c.id && (
                    <div className="mt-2 space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
                      <p className="whitespace-pre-wrap text-[11px] font-semibold leading-6 text-[#07152E]">
                        {c.body}
                      </p>
                      {c.button_url && (
                        <p className="text-[10px] font-bold text-slate-500">
                          الزر: {c.button_text || "فتح الرابط"} →{" "}
                          <span dir="ltr">{c.button_url}</span>
                        </p>
                      )}
                      <button
                        type="button"
                        onClick={() => applyTemplate(c)}
                        className="inline-flex h-8 items-center rounded-lg bg-[#07152E] px-3 text-[10px] font-black text-white transition hover:bg-[#F7B548] hover:text-[#07152E]"
                      >
                        استخدام كقالب (تعديل وإرسال)
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        
          </>
        )}
      </div>
    </AccordionPanel>
    </div>
  );
}
