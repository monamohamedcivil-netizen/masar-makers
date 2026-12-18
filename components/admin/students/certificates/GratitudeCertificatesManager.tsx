"use client";

import { useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, ImageUp, Loader2, Send } from "lucide-react";

import {
  issueGratitudeCertificates,
  setActiveGratitudeTemplate,
  updateGratitudeReason,
  uploadGratitudeTemplate,
  type GratitudeIssuedRow,
  type GratitudeTemplateRow,
} from "@/lib/actions/admin/certificate-images";
import { toWebp } from "@/lib/certificates/to-webp";

/*
 * «شهادات الامتنان»: جدول بمن صدرت لهم + صورة الشهادة (قابلة للتغيير) + إصدار شهادات جديدة.
 * الاسم الإنجليزي والتاريخ ورقم الشهادة والـ QR بيتكتبوا أوتوماتيك في نفس أماكنهم على أي صورة.
 */

const STATUS = {
  issued: { label: "صادرة", cls: "bg-emerald-50 text-emerald-700" },
  scheduled: { label: "مجدولة", cls: "bg-amber-50 text-amber-800" },
  held: { label: "موقوفة لحين السداد", cls: "bg-red-50 text-red-700" },
} as const;

function fmtDate(value: string | null) {
  if (!value) return "—";
  return new Date(value).toLocaleString("ar-EG", {
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Asia/Riyadh",
  });
}

function ReasonCell({ row }: { row: GratitudeIssuedRow }) {
  const router = useRouter();
  const [value, setValue] = useState(row.reason ?? "");
  const [pending, start] = useTransition();
  const dirty = value.trim() !== (row.reason ?? "").trim();
  return (
    <div className="flex min-w-[260px] items-center gap-2">
      <input
        value={value}
        onChange={(e) => setValue(e.target.value)}
        className="h-9 flex-1 rounded-lg border border-slate-200 bg-white px-2 text-[12px] font-bold text-[#07152E] outline-none focus:border-[#F7B548]"
      />
      {dirty ? (
        <button
          type="button"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const r = await updateGratitudeReason(row.id, value);
              if (r.success) router.refresh();
              else window.alert(r.message);
            })
          }
          className="h-9 rounded-lg bg-[#07152E] px-3 text-[11px] font-black text-white disabled:opacity-60"
        >
          حفظ
        </button>
      ) : null}
    </div>
  );
}

function TemplatesPanel({ templates }: { templates: GratitudeTemplateRow[] }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [name, setName] = useState("");
  const [preview, setPreview] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const active = templates.find((t) => t.isActive) ?? null;

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-lg font-black text-[#07152E]">🖼️ صورة شهادة الامتنان</h3>
          <p className="mt-1 text-[12px] font-bold leading-6 text-slate-500">
            ارفعي الصورة فاضية من الاسم والتاريخ. السيستم بيكتب الاسم الإنجليزي والتاريخ ورقم الشهادة والـ QR في نفس أماكنهم.
            الصورة الجديدة بتتستخدم في الإصدارات الجاية بس، والشهادات القديمة بتفضل بصورتها.
          </p>
          <p className="mt-2 text-sm font-black text-[#07152E]">
            المستخدمة دلوقتي: <span className="text-[#B87808]">{active?.name ?? "—"}</span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="اسم الصورة (مثال: امتنان 2027)"
            className="h-10 w-[220px] rounded-xl border border-slate-200 px-3 text-sm font-bold outline-none focus:border-[#F7B548]"
          />
          <button
            type="button"
            disabled={pending}
            onClick={() => input.current?.click()}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#F7B548] px-4 text-sm font-black text-[#07152E] disabled:opacity-60"
          >
            {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImageUp className="h-4 w-4" />}
            رفع صورة جديدة
          </button>
          <input
            ref={input}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (!file) return;
              setMessage(null);
              start(async () => {
                try {
                  const webp = await toWebp(file);
                  const fd = new FormData();
                  fd.set("name", name);
                  fd.set("file", webp);
                  const r = await uploadGratitudeTemplate(fd);
                  if (!r.success) throw new Error(r.message);
                  setName("");
                  setMessage({ ok: true, text: `اترفعت (${Math.round(webp.size / 1024)} KB) وبقت هي المستخدمة ✓` });
                  router.refresh();
                } catch (err) {
                  setMessage({ ok: false, text: err instanceof Error ? err.message : "تعذر الرفع" });
                }
              });
            }}
          />
        </div>
      </div>
      {message ? (
        <p className={`mt-2 text-sm font-black ${message.ok ? "text-emerald-700" : "text-red-600"}`}>{message.text}</p>
      ) : null}

      <ul className="mt-4 divide-y divide-slate-100 rounded-xl border border-slate-100">
        {templates.map((t) => (
          <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
            <span className="text-sm font-black text-[#07152E]">
              {t.name}{" "}
              {t.isActive ? (
                <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] text-emerald-700">المستخدمة</span>
              ) : null}
            </span>
            <span className="flex gap-2">
              <button
                type="button"
                onClick={() => setPreview(preview === t.previewUrl ? null : t.previewUrl)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-[12px] font-black text-slate-600"
              >
                <Eye className="h-3.5 w-3.5" /> عرض
              </button>
              {!t.isActive ? (
                <button
                  type="button"
                  disabled={pending}
                  onClick={() =>
                    start(async () => {
                      const r = await setActiveGratitudeTemplate(t.id);
                      if (r.success) router.refresh();
                      else window.alert(r.message);
                    })
                  }
                  className="rounded-lg bg-[#07152E] px-3 py-1.5 text-[12px] font-black text-white disabled:opacity-60"
                >
                  استخدميها
                </button>
              ) : null}
            </span>
          </li>
        ))}
      </ul>
      {preview ? (
        // الصورة بتتحمّل بس لما تدوسي «عرض».
        // eslint-disable-next-line @next/next/no-img-element
        <img src={preview} alt="" className="mt-4 w-full max-w-3xl rounded-xl border border-slate-100" />
      ) : null}
    </section>
  );
}

function IssuePanel() {
  const router = useRouter();
  const [emails, setEmails] = useState("");
  const [reason, setReason] = useState("");
  const [pending, start] = useTransition();
  const [result, setResult] = useState<{ ok: boolean; lines: string[] } | null>(null);

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5">
      <h3 className="text-lg font-black text-[#07152E]">✉️ إصدار شهادات امتنان جديدة</h3>
      <p className="mt-1 text-[12px] font-bold leading-6 text-slate-500">
        كل طالب هياخد دلوقتي: الشهادة بالصورة المستخدمة، والبادج الذهبي، وإشعار تهنئة، وإيميل «تم إصدار شهادة الامتنان».
      </p>
      <div className="mt-4 grid gap-3 lg:grid-cols-2">
        <label className="block text-sm font-black text-[#07152E]">
          إيميلات الطلاب (إيميل في كل سطر)
          <textarea
            value={emails}
            onChange={(e) => setEmails(e.target.value)}
            rows={4}
            dir="ltr"
            className="mt-2 w-full rounded-xl border border-slate-200 p-3 text-sm font-bold outline-none focus:border-[#F7B548]"
          />
        </label>
        <label className="block text-sm font-black text-[#07152E]">
          سبب الإصدار (بيظهر في الجدول وفي الإشعار)
          <textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            rows={4}
            placeholder="مثال: تقديرًا لالتزامك المميز في رحلات مسار تصميم الطرق"
            className="mt-2 w-full rounded-xl border border-slate-200 p-3 text-sm font-bold outline-none focus:border-[#F7B548]"
          />
        </label>
      </div>
      <button
        type="button"
        disabled={pending || !emails.trim() || !reason.trim()}
        onClick={() => {
          const count = emails.split(/[\s,;]+/).filter(Boolean).length;
          if (!window.confirm(`إصدار شهادة امتنان وإرسال إشعار وإيميل لـ ${count} طالب دلوقتي؟`)) return;
          setResult(null);
          start(async () => {
            const r = await issueGratitudeCertificates({ emails, reason });
            if (!r.success) {
              setResult({ ok: false, lines: [r.message ?? "تعذر الإصدار"] });
              return;
            }
            setResult({
              ok: true,
              lines: [
                ...(r.issued ?? []).map((x) => `✓ ${x}`),
                ...(r.skipped ?? []).map((x) => `✗ ${x}`),
              ],
            });
            setEmails("");
            router.refresh();
          });
        }}
        className="mt-3 inline-flex items-center gap-2 rounded-xl bg-[#07152E] px-5 py-3 text-sm font-black text-white disabled:opacity-50"
      >
        {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
        إصدار وإرسال
      </button>
      {result ? (
        <ul className={`mt-3 space-y-1 text-sm font-bold ${result.ok ? "text-slate-700" : "text-red-600"}`}>
          {result.lines.map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}

export default function GratitudeCertificatesManager({
  rows,
  templates,
  missing,
}: {
  rows: GratitudeIssuedRow[];
  templates: GratitudeTemplateRow[];
  missing: boolean;
}) {
  if (missing) {
    return (
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm font-bold text-amber-900">
        شغّلي ملف <code dir="ltr">20261213_certificate_images.sql</code> في Supabase وبعدين افتحي الصفحة تاني.
      </div>
    );
  }

  return (
    <div dir="rtl" className="space-y-5">
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <div className="border-b border-slate-100 px-5 py-4">
          <h3 className="text-lg font-black text-[#07152E]">🏅 شهادات الامتنان ({rows.length})</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1000px] text-right text-sm">
            <thead className="bg-slate-50 text-[12px] font-black text-slate-500">
              <tr>
                <th className="px-4 py-3">الطالب</th>
                <th className="px-4 py-3">رقم الشهادة</th>
                <th className="px-4 py-3">الحالة</th>
                <th className="px-4 py-3">تاريخ الإصدار</th>
                <th className="px-4 py-3">سبب الإصدار</th>
                <th className="px-4 py-3">الصورة</th>
                <th className="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="px-4 py-3">
                    <p className="font-black text-[#07152E]">{r.name}</p>
                    <p className="text-[11px] font-bold text-slate-400" dir="ltr">
                      {r.email}
                    </p>
                  </td>
                  <td className="px-4 py-3 font-black text-[#07152E]" dir="ltr">
                    {r.certificateNumber ?? "—"}
                  </td>
                  <td className="px-4 py-3">
                    <span className={`rounded-full px-2.5 py-1 text-[11px] font-black ${STATUS[r.status].cls}`}>
                      {STATUS[r.status].label}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-[12px] font-bold text-slate-600">{fmtDate(r.date)}</td>
                  <td className="px-4 py-3">
                    <ReasonCell row={r} />
                  </td>
                  <td className="px-4 py-3 text-[12px] font-bold text-slate-500">{r.templateName ?? "—"}</td>
                  <td className="px-4 py-3">
                    {r.status === "issued" ? (
                      <Link
                        href={`/certificates/${r.id}`}
                        target="_blank"
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-[12px] font-black text-slate-600 hover:bg-slate-50"
                      >
                        <Eye className="h-3.5 w-3.5" /> عرض
                      </Link>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <TemplatesPanel templates={templates} />
      <IssuePanel />
    </div>
  );
}
