"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, Eye, Plus, RotateCcw, Save, Trash2, X } from "lucide-react";

import GratitudeStage from "@/components/gratitude/GratitudeStage";
import {
  addGratitudeMember,
  removeGratitudeMember,
  reorderGratitudeMembers,
  saveGratitudeSettings,
  updateGratitudeMember,
} from "@/lib/actions/admin/gratitude";
import {
  GRATITUDE_STATUS_HINT,
  GRATITUDE_STATUS_LABEL,
  toView,
  type GratitudeAward,
  type GratitudeMember,
  type GratitudeStatus,
  type GratitudeTier,
} from "@/lib/gratitude/types";

const STATUSES: GratitudeStatus[] = ["draft", "closed", "live", "revealed"];

const inputCls =
  "h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-[13px] font-semibold text-[#07152E] outline-none focus:border-[#F7B548]";
const areaCls =
  "w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-[13px] font-semibold leading-6 text-[#07152E] outline-none focus:border-[#F7B548]";

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-[12px] font-black text-[#07152E]">{label}</span>
      {children}
      {hint ? <span className="mt-1 block text-[11px] font-bold text-slate-400">{hint}</span> : null}
    </label>
  );
}

function MemberRow({
  member,
  first,
  last,
  onMove,
  busy,
  run,
}: {
  member: GratitudeMember;
  first: boolean;
  last: boolean;
  onMove: (dir: -1 | 1) => void;
  busy: boolean;
  run: (fn: () => Promise<{ success: boolean; message?: string }>) => void;
}) {
  const [name, setName] = useState(member.name);
  const [country, setCountry] = useState(member.country);
  const [tier, setTier] = useState<GratitudeTier>(member.tier);
  const dirty = name !== member.name || country !== member.country || tier !== member.tier;

  useEffect(() => {
    setName(member.name);
    setCountry(member.country);
    setTier(member.tier);
  }, [member]);

  return (
    <li className="flex flex-wrap items-center gap-2 rounded-xl bg-slate-50 p-2">
      <div className="flex flex-col">
        <button type="button" disabled={first || busy} onClick={() => onMove(-1)} className="cursor-pointer rounded p-0.5 text-slate-400 hover:text-[#07152E] disabled:opacity-30" aria-label="لأعلى">
          <ArrowUp size={14} />
        </button>
        <button type="button" disabled={last || busy} onClick={() => onMove(1)} className="cursor-pointer rounded p-0.5 text-slate-400 hover:text-[#07152E] disabled:opacity-30" aria-label="لأسفل">
          <ArrowDown size={14} />
        </button>
      </div>
      <input value={name} onChange={(e) => setName(e.target.value)} className={`${inputCls} min-w-[150px] flex-1`} placeholder="الاسم" />
      <input value={country} onChange={(e) => setCountry(e.target.value)} className={`${inputCls} w-[120px]`} placeholder="البلد" />
      <select value={tier} onChange={(e) => setTier(e.target.value as GratitudeTier)} className={`${inputCls} w-[110px]`}>
        <option value="gold">الذهبية</option>
        <option value="bronze">البرونزية</option>
      </select>
      {member.userId ? (
        <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-black text-emerald-700" title="مربوط بحساب طالب">
          حساب ✓
        </span>
      ) : null}
      <button
        type="button"
        disabled={!dirty || busy}
        onClick={() => run(() => updateGratitudeMember({ id: member.id, name, country, tier }))}
        className="flex h-9 cursor-pointer items-center gap-1 rounded-xl bg-[#07152E] px-3 text-[12px] font-black text-white disabled:opacity-30"
      >
        <Save size={14} /> حفظ
      </button>
      <button
        type="button"
        disabled={busy}
        onClick={() => {
          if (window.confirm(`شيل «${member.name}» من القائمة؟`)) run(() => removeGratitudeMember(member.id));
        }}
        className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl text-red-600 hover:bg-red-50"
        aria-label="شيل الاسم"
      >
        <Trash2 size={15} />
      </button>
    </li>
  );
}

function MemberList({
  awardId,
  tier,
  title,
  members,
  busy,
  run,
}: {
  awardId: string;
  tier: GratitudeTier;
  title: string;
  members: GratitudeMember[];
  busy: boolean;
  run: (fn: () => Promise<{ success: boolean; message?: string }>, after?: () => void) => void;
}) {
  const [name, setName] = useState("");
  const [country, setCountry] = useState("");
  const [email, setEmail] = useState("");

  const move = (index: number, dir: -1 | 1) => {
    const ids = members.map((m) => m.id);
    const j = index + dir;
    if (j < 0 || j >= ids.length) return;
    [ids[index], ids[j]] = [ids[j], ids[index]];
    run(() => reorderGratitudeMembers(ids));
  };

  return (
    <div className={`rounded-2xl border p-4 ${tier === "gold" ? "border-amber-200 bg-amber-50/40" : "border-orange-200 bg-orange-50/40"}`}>
      <h3 className="mb-3 text-[15px] font-black text-[#07152E]">
        {tier === "gold" ? "🟡" : "🟤"} {title} <span className="text-slate-400">({members.length})</span>
      </h3>
      <ul className="space-y-2">
        {members.map((m, i) => (
          <MemberRow key={m.id} member={m} first={i === 0} last={i === members.length - 1} onMove={(d) => move(i, d)} busy={busy} run={run} />
        ))}
      </ul>
      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-black/5 pt-3">
        <input value={name} onChange={(e) => setName(e.target.value)} className={`${inputCls} min-w-[140px] flex-1`} placeholder="اسم جديد" />
        <input value={country} onChange={(e) => setCountry(e.target.value)} className={`${inputCls} w-[110px]`} placeholder="البلد" />
        <input value={email} onChange={(e) => setEmail(e.target.value)} dir="ltr" className={`${inputCls} w-[190px]`} placeholder="إيميل الحساب (اختياري)" />
        <button
          type="button"
          disabled={busy || !name.trim()}
          onClick={() =>
            run(
              () => addGratitudeMember({ awardId, tier, name, country, email }),
              () => {
                setName("");
                setCountry("");
                setEmail("");
              },
            )
          }
          className="flex h-10 cursor-pointer items-center gap-1 rounded-xl bg-[#F7B548] px-3 text-[12px] font-black text-[#07152E] disabled:opacity-40"
        >
          <Plus size={14} /> إضافة
        </button>
      </div>
    </div>
  );
}

export default function GratitudeAwardsManager({
  award,
  missing,
  winnerImage,
}: {
  award: GratitudeAward | null;
  missing: boolean;
  winnerImage: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewKey, setPreviewKey] = useState(0);

  const [form, setForm] = useState(() => ({
    status: (award?.status ?? "draft") as GratitudeStatus,
    envelopeTitle: award?.envelopeTitle ?? "",
    envelopeReasons: (award?.envelopeReasons ?? []).join("\n"),
    winnerName: award?.winnerName ?? "",
    winnerCountry: award?.winnerCountry ?? "",
    winnerPrizes: (award?.winnerPrizes ?? []).join("\n"),
    goldTitle: award?.goldTitle ?? "",
    goldCaption: award?.goldCaption ?? "",
    goldPrizes: (award?.goldPrizes ?? []).join("\n"),
    bronzeTitle: award?.bronzeTitle ?? "",
    bronzeCaption: award?.bronzeCaption ?? "",
    bronzePrizes: (award?.bronzePrizes ?? []).join("\n"),
  }));
  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  const run = (fn: () => Promise<{ success: boolean; message?: string }>, after?: () => void) => {
    setMessage(null);
    startTransition(async () => {
      const res = await fn();
      if (res.success) {
        setMessage({ ok: true, text: "اتحفظ ✓" });
        after?.();
        router.refresh();
      } else {
        setMessage({ ok: false, text: res.message ?? "حصل خطأ" });
      }
    });
  };

  // المعاينة: نفس العرض اللي هيشوفه الطلاب، ببيانات الفورم الحالية (حتى قبل الحفظ)، والفتح متاح دايمًا.
  const previewView = useMemo(() => {
    if (!award) return null;
    const lines = (v: string) => v.split("\n").map((x) => x.trim()).filter(Boolean);
    return toView(
      {
        ...award,
        envelopeTitle: form.envelopeTitle || "جائزة الوفاء والامتنان",
        envelopeReasons: lines(form.envelopeReasons),
        winnerName: form.winnerName,
        winnerCountry: form.winnerCountry,
        winnerPrizes: lines(form.winnerPrizes),
        goldTitle: form.goldTitle,
        goldCaption: form.goldCaption,
        goldPrizes: lines(form.goldPrizes),
        bronzeTitle: form.bronzeTitle,
        bronzeCaption: form.bronzeCaption,
        bronzePrizes: lines(form.bronzePrizes),
      },
      { full: true, canOpen: true, revealed: false, winnerImage },
    );
  }, [award, form, winnerImage]);

  useEffect(() => {
    if (!previewOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [previewOpen]);

  if (missing || !award) {
    return (
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-[14px] font-bold text-amber-900">
        جدول جوائز الامتنان لسه مش موجود. شغّلي ملف <code dir="ltr">20261212_gratitude_awards.sql</code> في Supabase وبعدين افتحي الصفحة تاني.
      </div>
    );
  }

  const gold = award.members.filter((m) => m.tier === "gold");
  const bronze = award.members.filter((m) => m.tier === "bronze");

  return (
    <div className="space-y-5">
      {/* الحالة */}
      <section className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-100">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-[17px] font-black text-[#07152E]">🏅 جوائز الامتنان · موسم {award.season}</h2>
            <p className="mt-1 text-[12px] font-bold text-slate-500">الحالة المحفوظة الآن: {GRATITUDE_STATUS_LABEL[award.status]}</p>
          </div>
          <button
            type="button"
            onClick={() => {
              setPreviewKey((k) => k + 1);
              setPreviewOpen(true);
            }}
            className="flex h-11 cursor-pointer items-center gap-2 rounded-xl bg-[#07152E] px-4 text-[13px] font-black text-white"
          >
            <Eye size={16} /> تجربة العرض (محدش يشوفها غيرك)
          </button>
        </div>

        <div className="mt-4 grid gap-2 sm:grid-cols-4">
          {STATUSES.map((s) => (
            <label
              key={s}
              className={`cursor-pointer rounded-xl border p-3 text-[12px] font-black transition ${
                form.status === s ? "border-[#F7B548] bg-amber-50 text-[#07152E]" : "border-slate-200 text-slate-600 hover:bg-slate-50"
              }`}
            >
              <input type="radio" name="g-status" value={s} checked={form.status === s} onChange={set("status")} className="sr-only" />
              {GRATITUDE_STATUS_LABEL[s]}
            </label>
          ))}
        </div>
        <p className="mt-2 text-[12px] font-bold leading-6 text-slate-500">{GRATITUDE_STATUS_HINT[form.status]}</p>
      </section>

      {/* الظرف */}
      <section className="grid gap-4 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-100 lg:grid-cols-2">
        <div className="space-y-3">
          <h3 className="text-[15px] font-black text-[#07152E]">✉️ الظرف الذهبي</h3>
          <Field label="المكتوب على الظرف">
            <input value={form.envelopeTitle} onChange={set("envelopeTitle")} className={inputCls} />
          </Field>
          <p className="rounded-xl bg-amber-50 p-3 text-[12px] font-bold leading-6 text-amber-900">
            الظرف (المقفول والمفتوح) والكارت اللي جواه صور من تصميمك، والأسباب واسم الفائز مكتوبين فيها. الحقول اللي هنا بتتحفظ للإشعارات والإيميلات، ولو غيّرتي التصميم ابعتيلي الصور الجديدة.
          </p>
          <Field label="الأسباب" hint="كل سبب في سطر لوحده.">
            <textarea value={form.envelopeReasons} onChange={set("envelopeReasons")} rows={6} className={areaCls} />
          </Field>
        </div>
        <div className="space-y-3">
          <h3 className="text-[15px] font-black text-[#07152E]">🏆 الكارت اللي بيطلع من الظرف</h3>
          <Field label="اسم الفائز">
            <input value={form.winnerName} onChange={set("winnerName")} className={inputCls} />
          </Field>
          <Field label="البلد">
            <input value={form.winnerCountry} onChange={set("winnerCountry")} className={inputCls} />
          </Field>
          <Field label="جوائزه (بتطير من الظرف)" hint="كل جائزة في سطر.">
            <textarea value={form.winnerPrizes} onChange={set("winnerPrizes")} rows={3} className={areaCls} />
          </Field>
        </div>
      </section>

      {/* عناوين القوائم */}
      <section className="grid gap-4 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-100 lg:grid-cols-2">
        <div className="space-y-3">
          <h3 className="text-[15px] font-black text-[#07152E]">📜 الرسالة الذهبية</h3>
          <Field label="العنوان">
            <input value={form.goldTitle} onChange={set("goldTitle")} className={inputCls} />
          </Field>
          <Field label="السبب تحت الرسالة">
            <input value={form.goldCaption} onChange={set("goldCaption")} className={inputCls} />
          </Field>
          <Field label="الجوائز اللي بتطير جنب كل اسم" hint="كلمة «شهادة» تظهر أيقونة شهادة، و«بادج» تظهر البادج.">
            <textarea value={form.goldPrizes} onChange={set("goldPrizes")} rows={2} className={areaCls} />
          </Field>
        </div>
        <div className="space-y-3">
          <h3 className="text-[15px] font-black text-[#07152E]">📜 الرسالة البرونزية</h3>
          <Field label="العنوان">
            <input value={form.bronzeTitle} onChange={set("bronzeTitle")} className={inputCls} />
          </Field>
          <Field label="السبب تحت الرسالة">
            <input value={form.bronzeCaption} onChange={set("bronzeCaption")} className={inputCls} />
          </Field>
          <Field label="الجوائز اللي بتطير جنب كل اسم">
            <textarea value={form.bronzePrizes} onChange={set("bronzePrizes")} rows={2} className={areaCls} />
          </Field>
        </div>
      </section>

      <div className="sticky bottom-3 z-10 flex flex-wrap items-center gap-3 rounded-2xl bg-white/95 p-3 shadow-lg ring-1 ring-slate-200 backdrop-blur">
        <button
          type="button"
          disabled={pending}
          onClick={() => {
            if (form.status !== "draft" && form.status !== award.status) {
              const ok = window.confirm(`تغيير الحالة لـ «${GRATITUDE_STATUS_LABEL[form.status]}»؟ ${GRATITUDE_STATUS_HINT[form.status]}`);
              if (!ok) return;
            }
            run(() => saveGratitudeSettings({ id: award.id, ...form }));
          }}
          className="flex h-11 cursor-pointer items-center gap-2 rounded-xl bg-[#F7B548] px-5 text-[14px] font-black text-[#07152E] disabled:opacity-50"
        >
          <Save size={16} /> {pending ? "جاري الحفظ…" : "حفظ الإعدادات"}
        </button>
        {message ? (
          <span className={`text-[13px] font-black ${message.ok ? "text-emerald-700" : "text-red-700"}`}>{message.text}</span>
        ) : null}
      </div>

      {/* القوائم */}
      <section className="grid gap-4 lg:grid-cols-2">
        <MemberList awardId={award.id} tier="gold" title={form.goldTitle || "القائمة الذهبية"} members={gold} busy={pending} run={run} />
        <MemberList awardId={award.id} tier="bronze" title={form.bronzeTitle || "القائمة البرونزية"} members={bronze} busy={pending} run={run} />
      </section>

      {previewOpen && previewView
        ? createPortal(
            <div className="fixed inset-0 z-[500] overflow-y-auto bg-[#07152E]/90 p-3 backdrop-blur-sm sm:p-6" dir="rtl">
              <div className="fixed left-3 right-3 top-3 z-10 flex items-center justify-between gap-2">
                <span className="rounded-full bg-amber-400 px-3 py-1 text-[12px] font-black text-[#07152E]">وضع التجربة · لا يراه أحد غيرك</span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setPreviewKey((k) => k + 1)}
                    className="flex h-10 cursor-pointer items-center gap-1 rounded-full bg-white px-3 text-[12px] font-black text-[#07152E]"
                  >
                    <RotateCcw size={14} /> اقفل الكل تاني
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewOpen(false)}
                    className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full bg-white text-[#07152E]"
                    aria-label="إغلاق"
                  >
                    <X size={18} />
                  </button>
                </div>
              </div>
              <div className="pt-14">
                <GratitudeStage key={previewKey} view={previewView} />
              </div>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
