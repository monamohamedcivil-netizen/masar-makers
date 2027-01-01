"use client";

import Link from "next/link";
import { BellRing, Download, MonitorDown, Smartphone, WifiOff, X, type LucideIcon } from "lucide-react";
import { useState, type ReactNode } from "react";

import { installSteps } from "@/components/pwa/InstallAppPrompt";
import { offlineRequestWhatsappHref, recordOfflineRequest, useOfflineStatus } from "@/lib/offline/status-client";
import { usePushOffer } from "@/lib/pwa/push-offer";
import { dismissInstallOffer, runInstall, useInstallOffer } from "@/lib/pwa/install-offer";

/*
 * صف «خطوات مهمة» تحت الإشعارات في صفحة الطالب (منى 1/1/2027):
 * كروت صغيرة جنب بعض، كل كارت بيختفي لوحده لما الطالب يخلّصه أو يقفله، والصف كله بيختفي لو مفيش حاجة.
 * 1) تفعيل الإشعارات  2) تثبيت التطبيق  3) المحاضرات دون اتصال (مخفية عن الطلاب مؤقتًا).
 */
const BTN_DARK =
  "shrink-0 rounded-lg bg-[#07152E] px-3 py-1.5 text-[11px] font-black text-white transition hover:bg-[#F7B548] hover:text-[#07152E] disabled:opacity-60";
const BTN_GOLD =
  "shrink-0 rounded-lg bg-[#F7B548] px-3 py-1.5 text-[11px] font-black text-[#07152E] transition hover:brightness-95";

function StepCard({
  icon: Icon,
  title,
  text,
  action,
  onClose,
  closeLabel,
  gold = false,
}: {
  icon: LucideIcon;
  title: string;
  text: string;
  action: ReactNode;
  onClose?: () => void;
  closeLabel: string;
  gold?: boolean;
}) {
  return (
    <div
      className={`mm-step flex min-w-0 items-center gap-2.5 rounded-2xl border px-3 py-2.5 md:flex-1 ${
        gold ? "border-[#F7B548]/60 bg-[#FFF8E7]" : "border-slate-200 bg-white"
      }`}
    >
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FFF3D6] text-[#A86A12]">
        <Icon className="h-[18px] w-[18px]" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[13px] font-black text-[#07152E]">{title}</p>
        <p className="line-clamp-2 text-[11px] font-bold leading-4 text-slate-500">{text}</p>
      </div>
      {action}
      {onClose ? (
        <button type="button" onClick={onClose} aria-label={closeLabel} className="shrink-0 rounded-full p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600">
          <X className="h-3.5 w-3.5" />
        </button>
      ) : null}
    </div>
  );
}

function PushStep({ isArabic }: { isArabic: boolean }) {
  const push = usePushOffer(isArabic);
  if (!push.visible) return null;
  return (
    <StepCard
      icon={BellRing}
      title={isArabic ? "فعّل الإشعارات" : "Turn on notifications"}
      text={push.message ?? (isArabic ? "ليصلك كل تذكير وشهادة وعرض جديد فورًا." : "Get reminders, certificates and offers instantly.")}
      closeLabel={isArabic ? "إغلاق" : "Close"}
      onClose={push.close}
      action={
        <button type="button" disabled={push.busy} onClick={() => void push.enable()} className={BTN_DARK}>
          {push.busy ? (isArabic ? "جارٍ التفعيل..." : "Turning on...") : isArabic ? "تفعيل" : "Turn on"}
        </button>
      }
    />
  );
}

function InstallStep({ isArabic }: { isArabic: boolean }) {
  const mode = useInstallOffer();
  const [showSteps, setShowSteps] = useState(false);
  if (!mode) return null;
  const onComputer = mode === "desktop" || mode === "mac";
  const oneClick = mode === "android" || mode === "desktop";
  const steps = installSteps(mode, !isArabic);
  return (
    <StepCard
      icon={onComputer ? MonitorDown : Smartphone}
      title={
        isArabic
          ? onComputer
            ? "ثبّت المنصة على جهازك"
            : "ثبّت التطبيق على هاتفك"
          : onComputer
            ? "Install on your computer"
            : "Install the app on your phone"
      }
      text={
        showSteps
          ? steps.map((step, index) => `${index + 1}. ${step}`).join("  ")
          : isArabic
            ? onComputer
              ? "افتحها بضغطة واحدة من سطح المكتب."
              : "افتح محاضراتك بضغطة واحدة."
            : onComputer
              ? "Open it in one click from your desktop."
              : "Open your lectures in one click."
      }
      closeLabel={isArabic ? "إغلاق" : "Close"}
      onClose={dismissInstallOffer}
      action={
        oneClick ? (
          <button type="button" onClick={() => void runInstall()} className={BTN_DARK}>
            <Download className="-mt-0.5 me-1 inline h-3.5 w-3.5" />
            {isArabic ? "تثبيت" : "Install"}
          </button>
        ) : (
          <button type="button" onClick={() => setShowSteps((value) => !value)} className={BTN_DARK}>
            {isArabic ? "كيف؟" : "How?"}
          </button>
        )
      }
    />
  );
}

function OfflineStep({ isArabic, userId }: { isArabic: boolean; userId?: string }) {
  const state = useOfflineStatus(userId);
  if (!state?.enabled) return null;
  const active = state.status === "active";
  return (
    <StepCard
      gold
      icon={WifiOff}
      title={isArabic ? "المحاضرات دون اتصال" : "Offline lectures"}
      text={isArabic ? "نزّل محاضراتك وشاهدها دون إنترنت." : "Download your lectures and watch without internet."}
      closeLabel={isArabic ? "إغلاق" : "Close"}
      action={
        active ? (
          <Link href="/dashboard?panel=career&tab=offline-lectures" className={BTN_DARK}>
            {isArabic ? "محاضراتي" : "My lectures"}
          </Link>
        ) : (
          <a
            href={offlineRequestWhatsappHref(state)}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => {
              if (!userId) recordOfflineRequest();
            }}
            className={BTN_GOLD}
          >
            {isArabic ? "اطلب التفعيل" : "Request"}
          </a>
        )
      }
    />
  );
}

/** readOnly + previewUserId: عرض الأدمن لصفحة الطالب (الإشعارات والتثبيت بتوع جهاز الأدمن فمش بيظهروا). */
export default function StudentActionsRow({
  isArabic,
  readOnly = false,
  previewUserId,
}: {
  isArabic: boolean;
  readOnly?: boolean;
  previewUserId?: string;
}) {
  return (
    <section dir={isArabic ? "rtl" : "ltr"} className="mx-auto mt-3 w-full max-w-6xl px-4 [&:not(:has(.mm-step))]:hidden">
      <div className="flex flex-col gap-2.5 md:flex-row">
        {!readOnly ? <PushStep isArabic={isArabic} /> : null}
        {!readOnly ? <InstallStep isArabic={isArabic} /> : null}
        <OfflineStep isArabic={isArabic} userId={readOnly ? previewUserId : undefined} />
      </div>
    </section>
  );
}
