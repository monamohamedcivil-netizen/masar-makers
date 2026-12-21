"use client";

import AccordionPanel from "@/components/admin/common/AccordionPanel";
import { FormEvent, useEffect, useMemo, useState, useTransition } from "react";
import {
  ArrowDown,
  ArrowUp,
  CalendarClock,
  CheckCircle2,
  Copy,
  Edit3,
  Megaphone,
  Plus,
  Power,
  Save,
  Trash2,
  X,
} from "lucide-react";

import {
  createPlatformAnnouncement,
  deletePlatformAnnouncement,
  reorderPlatformAnnouncements,
  togglePlatformAnnouncement,
  updatePlatformAnnouncement,
  type PlatformAnnouncement,
  type PlatformAnnouncementType,
} from "@/lib/admin/platform-announcements";
import DestinationPicker from "@/components/admin/announcements/DestinationPicker";
import OfferPopupFields from "@/components/admin/announcements/OfferPopupFields";
import {
  buildHref,
  parseLinkConfig,
  type LinkConfig,
  type PageOption,
} from "@/lib/links/destinations";
import {
  EMPTY_OFFER_POPUP,
  parseOfferPopup,
  type OfferPopupConfig,
} from "@/lib/offers/types";
import {
  broadcastAnnouncement,
  getBroadcastAudienceCount,
} from "@/lib/admin/announcement-broadcast";
import {
  AUDIENCE_SEGMENT_LABEL,
  toAudienceSegment,
  type AudienceSegment,
} from "@/lib/admin/audience-segments";

type Props = {
  initialAnnouncements: PlatformAnnouncement[];
  pageOptions: PageOption[];
  chatCourses: Array<{ id: string; label: string }>;
};

type FormState = {
  type: PlatformAnnouncementType;
  title: string;
  titleEn: string;
  description: string;
  descriptionEn: string;
  buttonText: string;
  buttonTextEn: string;
  href: string;
  opensChat: boolean;
  chatReply: string;
  chatReplyEn: string;
  /** الكورس الذي يفتح الشات تفاصيله (فارغ = الرسالة الترحيبية). */
  chatCourseId: string;
  chatOptions: "main" | "course";
  isActive: boolean;
  displayOrder: number;
  startsAt: string;
  endsAt: string;
  notifyStudents: boolean;
  emailStudents: boolean;
  /** وجهة الزر المختارة من القائمة (null = رابط قديم مكتوب يدويًا). */
  linkConfig: LinkConfig | null;
  offerPopup: OfferPopupConfig;
};

const EMPTY_FORM: FormState = {
  type: "news",
  title: "",
  titleEn: "",
  description: "",
  descriptionEn: "",
  buttonText: "التفاصيل",
  buttonTextEn: "Details",
  href: "#",
  opensChat: false,
  chatReply: "",
  chatReplyEn: "",
  chatCourseId: "",
  chatOptions: "main",
  isActive: true,
  displayOrder: 0,
  startsAt: "",
  endsAt: "",
  notifyStudents: false,
  emailStudents: false,
  linkConfig: null,
  offerPopup: EMPTY_OFFER_POPUP,
};

const TYPE_LABELS: Record<PlatformAnnouncementType, string> = {
  offer: "عرض",
  course: "كورس / رحلة",
  news: "خبر",
  achievement: "إنجاز",
  alert: "تنبيه",
};

/** يحوّل قيمة datetime-local (بتوقيت جهاز الأدمن) إلى ISO بتوقيت UTC قبل الإرسال للسيرفر،
 *  وإلا يفسّرها السيرفر (UTC) كأنها بتوقيته فتتأخر بفارق التوقيت (3 ساعات للسعودية). */
function localInputToIso(value: string) {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toISOString();
}

function toInputDate(value: string | null) {
  if (!value) return "";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "";
  }

  const local = new Date(
    date.getTime() -
      date.getTimezoneOffset() * 60_000,
  );

  return local.toISOString().slice(0, 16);
}

/** الحالة الفعلية: مفعّل لكن انتهى تاريخه ≠ نشط (لا يظهر في شريط المنصة). */
function effectiveStatus(item: PlatformAnnouncement, now: number) {
  if (!item.is_active) return "stopped" as const;
  if (item.ends_at && new Date(item.ends_at).getTime() <= now) return "ended" as const;
  if (item.starts_at && new Date(item.starts_at).getTime() > now) return "scheduled" as const;
  return "live" as const;
}

const STATUS_BADGE = {
  live: { label: "نشط", className: "bg-emerald-50 text-emerald-700" },
  ended: { label: "منتهي", className: "bg-red-50 text-red-600" },
  scheduled: { label: "مجدول", className: "bg-sky-50 text-sky-700" },
  stopped: { label: "متوقف", className: "bg-slate-100 text-slate-500" },
} as const;

export default function AnnouncementsManager({
  initialAnnouncements,
  pageOptions,
  chatCourses,
}: Props) {
  const [announcements, setAnnouncements] =
    useState(initialAnnouncements);

  const [form, setForm] =
    useState<FormState>(EMPTY_FORM);

  // جمهور الإرسال: الطلاب فقط / الطلاب والمدربين / الجميع.
  const [segment, setSegment] =
    useState<AudienceSegment>("everyone");

  const [editingId, setEditingId] =
    useState<string | null>(null);

  const [templateTitle, setTemplateTitle] =
    useState<string | null>(null);

  const [message, setMessage] =
    useState("");

  const [openNew, setOpenNew] = useState(false);
  const [openPrevious, setOpenPrevious] = useState(false);

  // عند تعديل إعلان أو نسخه كقالب يُفتح شريط «إعلان جديد» تلقائيًا.
  useEffect(() => {
    if (editingId || templateTitle) setOpenNew(true);
  }, [editingId, templateTitle]);

  const [error, setError] =
    useState("");

  const [isPending, startTransition] =
    useTransition();

  const activeCount = useMemo(() => {
    const now = Date.now();
    return announcements.filter(
      (item) => effectiveStatus(item, now) === "live",
    ).length;
  }, [announcements]);

  const [now] = useState(() => Date.now());

  function moveAnnouncement(index: number, delta: -1 | 1) {
    const target = index + delta;
    if (target < 0 || target >= announcements.length) return;

    const next = [...announcements];
    [next[index], next[target]] = [next[target], next[index]];
    const renumbered = next.map((item, position) => ({
      ...item,
      display_order: (position + 1) * 10,
    }));
    const changed = renumbered
      .filter((item) => announcements.find((old) => old.id === item.id)?.display_order !== item.display_order)
      .map((item) => ({ id: item.id, displayOrder: item.display_order }));

    const previous = announcements;
    setAnnouncements(renumbered);
    setError("");
    setMessage("");

    startTransition(async () => {
      const result = await reorderPlatformAnnouncements(changed);
      if (!result.success) {
        setAnnouncements(previous);
        setError(result.message);
        return;
      }
      setMessage(result.message);
    });
  }

  function resetForm() {
    setEditingId(null);
    setTemplateTitle(null);
    setForm(EMPTY_FORM);
    setError("");
    setMessage("");
  }

  // استخدام إعلان قديم كقالب: تُنسخ بياناته إلى النموذج لإنشاء إعلان جديد
  // دون المساس بالإعلان الأصلي.
  function copyAsTemplate(
    item: PlatformAnnouncement,
  ) {
    setEditingId(null);
    setTemplateTitle(item.title);
    setForm({
      type: item.type,
      title: item.title,
      titleEn: item.title_en ?? "",
      description:
        item.description ?? "",
      descriptionEn:
        item.description_en ?? "",
      buttonText:
        item.button_text || "التفاصيل",
      buttonTextEn:
        item.button_text_en || "Details",
      href: item.href || "#",
      opensChat: Boolean(item.opens_chat),
      chatReply: item.chat_reply ?? "",
      chatReplyEn: item.chat_reply_en ?? "",
      chatCourseId: item.chat_course_id ?? "",
      chatOptions: item.chat_options === "course" || (!item.chat_options && item.chat_course_id) ? "course" : "main",
      isActive: true,
      displayOrder:
        item.display_order ?? 0,
      startsAt: "",
      endsAt: "",
      notifyStudents: false,
      emailStudents: false,
      linkConfig: parseLinkConfig(item.link_config),
      offerPopup: parseOfferPopup(item.offer_popup),
    });

    setError("");
    setMessage("");

    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  }

  function editAnnouncement(
    item: PlatformAnnouncement,
  ) {
    setTemplateTitle(null);
    setEditingId(item.id);
    setForm({
      type: item.type,
      title: item.title,
      titleEn:
        item.title_en ?? "",
      description:
        item.description ?? "",
      descriptionEn:
        item.description_en ?? "",
      buttonText:
        item.button_text || "التفاصيل",
      buttonTextEn:
        item.button_text_en || "Details",
      href: item.href || "#",
      opensChat: Boolean(item.opens_chat),
      chatReply: item.chat_reply ?? "",
      chatReplyEn: item.chat_reply_en ?? "",
      chatCourseId: item.chat_course_id ?? "",
      chatOptions: item.chat_options === "course" || (!item.chat_options && item.chat_course_id) ? "course" : "main",
      isActive: item.is_active,
      displayOrder:
        item.display_order ?? 0,
      startsAt: toInputDate(
        item.starts_at,
      ),
      endsAt: toInputDate(
        item.ends_at,
      ),
      notifyStudents: false,
      emailStudents: false,
      linkConfig: parseLinkConfig(item.link_config),
      offerPopup: parseOfferPopup(item.offer_popup),
    });

    setError("");
    setMessage("");

    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  }

  function handleSubmit(
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    setError("");
    setMessage("");

    startTransition(async () => {
      const input = {
        type: form.type,
        title: form.title,
        titleEn: form.titleEn,
        description: form.description,
        descriptionEn: form.descriptionEn,
        buttonText: form.buttonText,
        buttonTextEn: form.buttonTextEn,
        href: form.href,
        opensChat: form.opensChat,
        chatReply: form.chatReply,
        chatReplyEn: form.chatReplyEn,
        chatCourseId: form.chatCourseId,
        ...(form.opensChat ? { chatOptions: form.chatOptions } : {}),
        isActive: form.isActive,
        displayOrder:
          form.displayOrder,
        startsAt: localInputToIso(form.startsAt),
        endsAt: localInputToIso(form.endsAt),
        // الرابط النهائي يُبنى من الوجهة المختارة؛ والإعدادان الجديدان يُحفظان للتعديل لاحقًا.
        ...(form.linkConfig && !form.opensChat
          ? { href: buildHref(form.linkConfig), linkConfig: form.linkConfig }
          : {}),
        offerPopup: form.offerPopup,
      };

      const wantsBroadcast =
        !editingId &&
        (form.notifyStudents ||
          form.emailStudents);

      if (wantsBroadcast) {
        // تأكيد قبل أي إرسال جماعي (الإيميل لا يمكن التراجع عنه).
        let audienceCount = 0;
        let teamCount = 0;
        let emailWarning = "";

        try {
          const audience =
            await getBroadcastAudienceCount(segment);

          audienceCount = audience.count;
          teamCount = audience.teamCount;

          if (form.emailStudents) {
            if (!audience.emailConfigured) {
              emailWarning =
                "\n\nتنبيه: خدمة الإيميل (Brevo) غير مفعّلة بعد، فلن يُرسل الإيميل وسيُرسل الإشعار داخل المنصة فقط.";
            } else if (
              audience.count > audience.emailCap
            ) {
              emailWarning = `\n\nملاحظة: عدد الطلاب أكبر من الحد اليومي للإيميل (${audience.emailCap})، فسيُرسل الإيميل لأكثر الطلاب نشاطًا فقط، والباقون يصلهم الإشعار داخل المنصة.`;
            }
          }
        } catch {
          setError(
            "تعذر حساب عدد الطلاب. لم يتم حفظ الإعلان.",
          );
          return;
        }

        const channels = [
          form.notifyStudents
            ? "إشعار داخل المنصة"
            : "",
          form.emailStudents
            ? "إيميل"
            : "",
        ]
          .filter(Boolean)
          .join(" + ");

        if (
          !window.confirm(
            `سيتم حفظ الإعلان وإرساله الآن إلى ${audienceCount} حساب (${channels}).${teamCount > 0 ? `\n(منهم ${teamCount} من حسابات الفريق، ولا يشمل الحسابات الموقوفة.)` : "\n(لا يشمل الحسابات الموقوفة.)"}\nالإيميل لا يمكن التراجع عنه بعد إرساله.${emailWarning}\n\nهل تريد المتابعة؟`,
          )
        ) {
          return;
        }
      }

      const result = editingId
        ? await updatePlatformAnnouncement(
            editingId,
            input,
          )
        : await createPlatformAnnouncement(
            input,
          );

      if (!result.success) {
        setError(result.message);
        return;
      }

      if (wantsBroadcast && result.id) {
        const broadcast =
          await broadcastAnnouncement(
            result.id,
            {
              notify: form.notifyStudents,
              email: form.emailStudents,
              segment,
            },
          );

        window.alert(
          `${result.message}\n${broadcast.message}`,
        );
        window.location.reload();
        return;
      }

      setMessage(result.message);
      window.location.reload();
    });
  }

  function handleToggle(
    item: PlatformAnnouncement,
  ) {
    setError("");
    setMessage("");

    startTransition(async () => {
      const result =
        await togglePlatformAnnouncement(
          item.id,
          !item.is_active,
        );

      if (!result.success) {
        setError(result.message);
        return;
      }

      setAnnouncements((current) =>
        current.map((announcement) =>
          announcement.id === item.id
            ? {
                ...announcement,
                is_active:
                  !item.is_active,
              }
            : announcement,
        ),
      );

      setMessage(result.message);
    });
  }

  function handleDelete(
    item: PlatformAnnouncement,
  ) {
    if (
      !window.confirm(
        `هل تريد حذف إعلان "${item.title}" نهائيًا؟`,
      )
    ) {
      return;
    }

    setError("");
    setMessage("");

    startTransition(async () => {
      const result =
        await deletePlatformAnnouncement(
          item.id,
        );

      if (!result.success) {
        setError(result.message);
        return;
      }

      setAnnouncements((current) =>
        current.filter(
          (announcement) =>
            announcement.id !==
            item.id,
        ),
      );

      if (editingId === item.id) {
        resetForm();
      }

      setMessage(result.message);
    });
  }

  return (
    <div
      dir="rtl"
      className="space-y-5"
    >
      <section className="grid gap-3 sm:grid-cols-3">
        <Stat
          title="إجمالي الإعلانات"
          value={announcements.length}
        />
        <Stat
          title="الإعلانات النشطة"
          value={activeCount}
        />
        <Stat
          title="غير النشطة"
          value={
            announcements.length -
            activeCount
          }
        />
      </section>

      <AccordionPanel
        title={editingId ? "تعديل إعلان" : "إعلان جديد"}
        hint="أضيفي إعلانًا جديدًا إلى شريط المنصة"
        open={openNew}
        onToggle={() => setOpenNew((v) => !v)}
      >
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <header className="flex items-center justify-between gap-4 border-b border-slate-200 bg-[#F8FAFC] px-5 py-4">
          <div>
            <p className="text-[10px] font-black text-[#C88712]">
              {editingId
                ? "تعديل الإعلان"
                : "إعلان جديد"}
            </p>
            <h2 className="mt-0.5 text-[18px] font-black text-[#07152E]">
              {editingId
                ? "تعديل بيانات الإعلان"
                : "إضافة إعلان إلى شريط المنصة"}
            </h2>
            {templateTitle ? (
              <p className="mt-1 text-[11px] font-bold text-emerald-700">
                نموذج منسوخ من «{templateTitle}» — عدّل ما تريد ثم انشر؛ الإعلان القديم يبقى كما هو.
              </p>
            ) : null}
          </div>

          {editingId || templateTitle ? (
            <button
              type="button"
              onClick={resetForm}
              className="inline-flex h-9 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-[10px] font-black text-slate-600"
            >
              <X size={14} />
              {editingId ? "إلغاء التعديل" : "إلغاء القالب"}
            </button>
          ) : (
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FFF4DF] text-[#C88712]">
              <Plus size={18} />
            </span>
          )}
        </header>

        <form
          onSubmit={handleSubmit}
          className="grid gap-4 p-5 md:grid-cols-2"
        >
          <Field label="نوع الإعلان">
            <select
              value={form.type}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  type:
                    event.target
                      .value as PlatformAnnouncementType,
                }))
              }
              className={INPUT}
            >
              {Object.entries(
                TYPE_LABELS,
              ).map(([value, label]) => (
                <option
                  key={value}
                  value={value}
                >
                  {label}
                </option>
              ))}
            </select>
          </Field>

          <Field label="ترتيب الظهور">
            <input
              type="number"
              value={form.displayOrder}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  displayOrder:
                    Number(
                      event.target.value,
                    ),
                }))
              }
              className={INPUT}
            />
          </Field>

          <Field label="عنوان الإعلان بالعربية">
            <input
              value={form.title}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  title: event.target.value,
                }))
              }
              required
              className={INPUT}
              placeholder="مثال: بدأ التسجيل في BIM for Roads"
            />
          </Field>

          <Field label="عنوان الإعلان بالإنجليزية">
            <input
              value={form.titleEn}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  titleEn: event.target.value,
                }))
              }
              dir="ltr"
              className={`${INPUT} text-left`}
              placeholder="Example: Vehicle Tracking registration is now open"
            />
          </Field>

          <Field label="الوصف المختصر بالعربية">
            <textarea
              value={form.description}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  description: event.target.value,
                }))
              }
              rows={2}
              className={`${INPUT} h-auto min-h-[78px] py-3`}
              placeholder="وصف قصير يظهر أسفل عنوان الإعلان"
            />
          </Field>

          <Field label="الوصف المختصر بالإنجليزية">
            <textarea
              value={form.descriptionEn}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  descriptionEn: event.target.value,
                }))
              }
              rows={2}
              dir="ltr"
              className={`${INPUT} h-auto min-h-[78px] py-3 text-left`}
              placeholder="Short description shown below the announcement title"
            />
          </Field>

          <Field label="نص الزر بالعربية">
            <input
              value={form.buttonText}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  buttonText: event.target.value,
                }))
              }
              className={INPUT}
              placeholder="التفاصيل"
            />
          </Field>

          <Field label="نص الزر بالإنجليزية">
            <input
              value={form.buttonTextEn}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  buttonTextEn: event.target.value,
                }))
              }
              dir="ltr"
              className={`${INPUT} text-left`}
              placeholder="Details"
            />
          </Field>

          <Field label="ماذا يفعل الزر؟" className="md:col-span-2">
            <div className="flex flex-wrap gap-2">
              {[
                { value: false, label: "يفتح رابطًا" },
                { value: true, label: "يفتح شات المنصة" },
              ].map((option) => (
                <button
                  key={String(option.value)}
                  type="button"
                  onClick={() =>
                    setForm((current) => ({
                      ...current,
                      opensChat: option.value,
                    }))
                  }
                  className={`rounded-xl border px-4 py-2 text-xs font-black transition ${
                    form.opensChat === option.value
                      ? "border-[#07152E] bg-[#07152E] text-white"
                      : "border-slate-200 bg-white text-[#07152E] hover:border-[#F7B548]"
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </Field>

          {form.opensChat ? (
            <>
              <Field label="رد الشات عند الضغط على الزر" className="md:col-span-2">
                <textarea
                  rows={3}
                  value={form.chatReply}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      chatReply: event.target.value,
                    }))
                  }
                  className={`${INPUT} h-auto min-h-[84px] py-3`}
                  placeholder="مثال: أهلًا بك 👋 التسجيل في رحلة Civil 3D مفتوح الآن. اختر من القائمة لمعرفة التفاصيل والسعر 👇"
                />
              </Field>

              <Field label="الكورس المرتبط بالزر (يفتح الشات تفاصيله مباشرة)" className="md:col-span-2">
                <select
                  value={form.chatCourseId}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      chatCourseId: event.target.value,
                    }))
                  }
                  className={INPUT}
                >
                  <option value="">تلقائي (حسب عنوان الإعلان) أو الرسالة الترحيبية</option>
                  {chatCourses.map((course) => (
                    <option key={course.id} value={course.id}>
                      {course.label}
                    </option>
                  ))}
                </select>
              </Field>

              <Field label="الاختيارات اللي تظهر تحت رسالة الشات" className="md:col-span-2">
                <select
                  value={form.chatOptions}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      chatOptions: event.target.value === "course" ? "course" : "main",
                    }))
                  }
                  className={INPUT}
                >
                  <option value="main">القائمة الرئيسية للشات (للإعلان العام)</option>
                  <option value="course">اختيارات الكورس (للإعلان عن كورس معين)</option>
                </select>
              </Field>

              <Field label="رد الشات بالإنجليزية" className="md:col-span-2">
                <textarea
                  rows={3}
                  value={form.chatReplyEn}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      chatReplyEn: event.target.value,
                    }))
                  }
                  dir="ltr"
                  className={`${INPUT} h-auto min-h-[84px] py-3 text-left`}
                  placeholder="Welcome 👋 Registration for the Civil 3D journey is open. Choose from the menu below 👇"
                />
              </Field>

              <Field label="رابط احتياطي (يُستخدم فقط إذا كان الشات متوقفًا)" className="md:col-span-2">
                <input
                  value={form.href}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      href: event.target.value,
                    }))
                  }
                  dir="ltr"
                  className={`${INPUT} text-left`}
                  placeholder="https://wa.me/..."
                />
              </Field>
            </>
          ) : (
            <Field label="وجهة الزر (اختاري من القائمة)" className="md:col-span-2">
              <DestinationPicker
                allowOffer
                value={
                  form.linkConfig ?? { kind: "custom", url: form.href === "#" ? "" : form.href }
                }
                onChange={(next) =>
                  setForm((current) => ({
                    ...current,
                    linkConfig: next,
                    href: buildHref(next),
                  }))
                }
                pages={pageOptions}
              />
            </Field>
          )}

          <OfferPopupFields
            value={form.offerPopup}
            onChange={(next) =>
              setForm((current) => ({ ...current, offerPopup: next }))
            }
            pages={pageOptions}
          />

          <Field label="يبدأ في">
            <input
              type="datetime-local"
              value={form.startsAt}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  startsAt:
                    event.target.value,
                }))
              }
              className={INPUT}
            />
          </Field>

          <Field label="ينتهي في">
            <input
              type="datetime-local"
              value={form.endsAt}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  endsAt:
                    event.target.value,
                }))
              }
              className={INPUT}
            />
          </Field>

          <label className="flex cursor-pointer items-center gap-3 md:col-span-2">
            <input
              type="checkbox"
              checked={form.isActive}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  isActive:
                    event.target.checked,
                }))
              }
              className="h-4 w-4 accent-[#F7B548]"
            />
            <span className="text-[11px] font-black text-[#07152E]">
              الإعلان نشط ويظهر عند استيفاء فترة العرض
            </span>
          </label>

          {!editingId ? (
            <div className="space-y-3 rounded-xl border border-amber-200 bg-amber-50/60 p-4 md:col-span-2">
              <p className="text-[11px] font-black text-[#07152E]">
                إرسال الإعلان للطلاب عند الحفظ
              </p>

              <label className="block space-y-1">
                <span className="text-[11px] font-bold text-slate-600">إلى من؟</span>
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
              </label>

              <label className="flex cursor-pointer items-center gap-3">
                <input
                  type="checkbox"
                  checked={form.notifyStudents}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      notifyStudents:
                        event.target.checked,
                    }))
                  }
                  className="h-4 w-4 accent-[#F7B548]"
                />
                <span className="text-[11px] font-bold text-[#07152E]">
                  إشعار داخل المنصة للجمهور المختار
                </span>
              </label>

              <label className="flex cursor-pointer items-center gap-3">
                <input
                  type="checkbox"
                  checked={form.emailStudents}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      emailStudents:
                        event.target.checked,
                    }))
                  }
                  className="h-4 w-4 accent-[#F7B548]"
                />
                <span className="text-[11px] font-bold text-[#07152E]">
                  إيميل بتصميم Masar Makers للجمهور المختار
                </span>
              </label>

              <p className="text-[10px] font-bold text-slate-500">
                سيظهر لك تأكيد بعدد الطلاب قبل الإرسال. الخياران غير مفعّلين تلقائيًا: فعّليهما فقط إذا أردتِ إرسال الإعلان للطلاب، وإلا يظهر في شريط المنصة فقط.
              </p>
            </div>
          ) : null}

          {(message || error) && (
            <div className="md:col-span-2">
              {message ? (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-[11px] font-bold text-emerald-700">
                  {message}
                </div>
              ) : null}

              {error ? (
                <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[11px] font-bold text-red-600">
                  {error}
                </div>
              ) : null}
            </div>
          )}

          <div className="flex justify-end md:col-span-2">
            <button
              type="submit"
              disabled={isPending}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#07152E] px-5 text-[11px] font-black text-white transition hover:bg-[#F7B548] hover:text-[#07152E] disabled:opacity-60"
            >
              {editingId ? (
                <Save size={15} />
              ) : (
                <Plus size={15} />
              )}
              {isPending
                ? "جاري الحفظ..."
                : editingId
                  ? "حفظ التعديلات"
                  : "إضافة الإعلان"}
            </button>
          </div>
        </form>
      </section>

      </AccordionPanel>

      <AccordionPanel
        title="الإعلانات السابقة"
        hint="الإعلانات الحالية والسابقة: تعديل، نسخ كقالب، إيقاف"
        open={openPrevious}
        onToggle={() => setOpenPrevious((v) => !v)}
      >
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <header className="flex items-center justify-between border-b border-slate-200 bg-[#F8FAFC] px-5 py-4">
          <div>
            <p className="text-[10px] font-black text-[#C88712]">
              إدارة المحتوى
            </p>
            <h2 className="text-[17px] font-black text-[#07152E]">
              الإعلانات الحالية
            </h2>
          </div>

          <Megaphone
            size={20}
            className="text-[#C88712]"
          />
        </header>

        {!announcements.length ? (
          <div className="px-6 py-16 text-center">
            <Megaphone className="mx-auto h-9 w-9 text-slate-300" />
            <p className="mt-3 text-sm font-black text-[#07152E]">
              لا توجد إعلانات بعد
            </p>
            <p className="mt-1 text-xs font-semibold text-slate-500">
              أضف أول إعلان ليظهر في شريط المنصة.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {announcements.map(
              (item, index) => (
                <article
                  key={item.id}
                  className="grid gap-4 px-5 py-4 lg:grid-cols-[auto_minmax(0,1fr)_170px_auto] lg:items-center"
                >
                  <div className="flex items-center gap-1 lg:flex-col">
                    <button
                      type="button"
                      title="تحريك لأعلى (يظهر أولًا)"
                      aria-label="تحريك لأعلى"
                      disabled={isPending || index === 0}
                      onClick={() => moveAnnouncement(index, -1)}
                      className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 transition hover:border-[#F7B548] hover:text-[#07152E] disabled:cursor-not-allowed disabled:opacity-30"
                    >
                      <ArrowUp size={12} />
                    </button>
                    <button
                      type="button"
                      title="تحريك لأسفل"
                      aria-label="تحريك لأسفل"
                      disabled={isPending || index === announcements.length - 1}
                      onClick={() => moveAnnouncement(index, 1)}
                      className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 transition hover:border-[#F7B548] hover:text-[#07152E] disabled:cursor-not-allowed disabled:opacity-30"
                    >
                      <ArrowDown size={12} />
                    </button>
                  </div>

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-[#FFF4DF] px-2.5 py-1 text-[9px] font-black text-[#A66F09]">
                        {
                          TYPE_LABELS[
                            item.type
                          ]
                        }
                      </span>

                      <span
                        className={`rounded-full px-2.5 py-1 text-[9px] font-black ${STATUS_BADGE[effectiveStatus(item, now)].className}`}
                      >
                        {STATUS_BADGE[effectiveStatus(item, now)].label}
                      </span>

                      <span className="text-[9px] font-bold text-slate-400">
                        ترتيب:
                        {" "}
                        {item.display_order}
                      </span>
                    </div>

                    <h3 className="mt-2 text-[14px] font-black text-[#07152E]">
                      {item.title}
                    </h3>

                    {item.title_en ? (
                      <p
                        dir="ltr"
                        className="mt-1 text-left text-[11px] font-black text-[#C88712]"
                      >
                        {item.title_en}
                      </p>
                    ) : null}

                    {item.description ? (
                      <p className="mt-1 line-clamp-2 text-[10px] font-semibold leading-5 text-slate-500">
                        {item.description}
                      </p>
                    ) : null}

                    {item.description_en ? (
                      <p
                        dir="ltr"
                        className="mt-1 line-clamp-2 text-left text-[10px] font-semibold leading-5 text-slate-400"
                      >
                        {item.description_en}
                      </p>
                    ) : null}
                  </div>

                  <div className="text-[9px] font-bold leading-5 text-slate-500">
                    <p className="flex items-center gap-1.5">
                      <CalendarClock
                        size={12}
                        className="text-[#C88712]"
                      />
                      البداية:
                      {" "}
                      {item.starts_at
                        ? new Date(
                            item.starts_at,
                          ).toLocaleString(
                            "ar-SA",
                          )
                        : "فورًا"}
                    </p>

                    <p className="mt-1 flex items-center gap-1.5">
                      <CalendarClock
                        size={12}
                        className="text-[#C88712]"
                      />
                      النهاية:
                      {" "}
                      {item.ends_at
                        ? new Date(
                            item.ends_at,
                          ).toLocaleString(
                            "ar-SA",
                          )
                        : "بدون تاريخ"}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <ActionButton
                      title="استخدام كقالب لإعلان جديد"
                      onClick={() =>
                        copyAsTemplate(item)
                      }
                    >
                      <Copy size={14} />
                    </ActionButton>

                    <ActionButton
                      title="تعديل"
                      onClick={() =>
                        editAnnouncement(
                          item,
                        )
                      }
                    >
                      <Edit3 size={14} />
                    </ActionButton>

                    <ActionButton
                      title={
                        item.is_active
                          ? "إيقاف"
                          : "تفعيل"
                      }
                      onClick={() =>
                        handleToggle(item)
                      }
                    >
                      {item.is_active ? (
                        <Power
                          size={14}
                        />
                      ) : (
                        <CheckCircle2
                          size={14}
                        />
                      )}
                    </ActionButton>

                    <ActionButton
                      title="حذف"
                      danger
                      onClick={() =>
                        handleDelete(item)
                      }
                    >
                      <Trash2 size={14} />
                    </ActionButton>
                  </div>
                </article>
              ),
            )}
          </div>
        )}
      </section>
      </AccordionPanel>
    </div>
  );
}

const INPUT =
  "h-[42px] w-full rounded-xl border border-slate-200 bg-[#FAFBFC] px-3 text-[11px] font-semibold text-[#07152E] outline-none transition focus:border-[#F7B548] focus:bg-white";

function Field({
  label,
  className = "",
  children,
}: {
  label: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <label className={className}>
      <span className="mb-1.5 block text-[10px] font-black text-[#07152E]">
        {label}
      </span>
      {children}
    </label>
  );
}

function Stat({
  title,
  value,
}: {
  title: string;
  value: number;
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white px-5 py-4">
      <p className="text-[10px] font-bold text-slate-500">
        {title}
      </p>
      <p className="mt-1 text-[24px] font-black text-[#07152E]">
        {value}
      </p>
    </div>
  );
}

function ActionButton({
  title,
  onClick,
  danger = false,
  children,
}: {
  title: string;
  onClick: () => void;
  danger?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={title}
      onClick={onClick}
      className={`flex h-8 w-8 items-center justify-center rounded-lg border transition ${
        danger
          ? "border-red-200 bg-red-50 text-red-600 hover:bg-red-100"
          : "border-slate-200 bg-white text-[#07152E] hover:border-[#F7B548]"
      }`}
    >
      {children}
    </button>
  );
}