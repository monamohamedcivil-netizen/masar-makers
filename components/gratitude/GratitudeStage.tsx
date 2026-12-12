"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Lock } from "lucide-react";

import type { GratitudeMember, GratitudeView } from "@/lib/gratitude/types";

import { MedalBadge, PrizeIcon } from "./GratitudeIcons";

/*
 * عرض جوائز الامتنان: ظرف ذهبي غني فوق، وتحته رسالتين ملفوفتين (ذهبية فاتحة وبرونزية).
 * الضغط على الرسالة يفردها وتظهر الأسماء، وتطير الجوائز من الرسالة وتستقر جنب كل اسم.
 * الضغط على الظرف يفتحه ويطلع منه كارت أبيض بتصميم ذهبي باسم الفائز وبلده، وتطير جوائزه تحته.
 */

const EASE = [0.22, 1, 0.36, 1] as const;

function prizeEmoji(label: string) {
  if (label.includes("خصم") || label.includes("%")) return "🏷️";
  if (label.includes("موضوع") || label.includes("كورس")) return "🎯";
  return "🎁";
}

/* ---------------- الرسالة الملفوفة ---------------- */

const SCROLL_THEME = {
  gold: {
    paper: "linear-gradient(180deg,#FFFBEA 0%,#FFF3C9 55%,#F8E6A8 100%)",
    roller: "linear-gradient(180deg,#F6DA8A 0%,#E2B649 45%,#B8862A 100%)",
    knob: "#9A6B17",
    ink: "#5B3C05",
    title: "#7A5208",
    seal: "linear-gradient(135deg,#F7D774,#C8921F)",
    glow: "0 18px 50px rgba(247,200,90,0.35)",
  },
  bronze: {
    paper: "linear-gradient(180deg,#FBEFE4 0%,#F2D9C2 55%,#E6BE9A 100%)",
    roller: "linear-gradient(180deg,#E3A876 0%,#B87333 45%,#7E4719 100%)",
    knob: "#6A3A14",
    ink: "#4A2610",
    title: "#7E4719",
    seal: "linear-gradient(135deg,#E3A876,#8C4F1F)",
    glow: "0 18px 50px rgba(184,115,51,0.32)",
  },
} as const;

function Roller({ tier }: { tier: "gold" | "bronze" }) {
  const t = SCROLL_THEME[tier];
  return (
    <div className="relative -mx-[9px] h-5 w-[calc(100%+18px)] rounded-full shadow-md" style={{ background: t.roller }}>
      <span className="absolute -left-1 top-1/2 h-6 w-3 -translate-y-1/2 rounded-full" style={{ background: t.knob }} />
      <span className="absolute -right-1 top-1/2 h-6 w-3 -translate-y-1/2 rounded-full" style={{ background: t.knob }} />
    </div>
  );
}

function NameRow({
  member,
  index,
  prizes,
  tier,
  animate,
}: {
  member: GratitudeMember;
  index: number;
  prizes: string[];
  tier: "gold" | "bronze";
  animate: boolean;
}) {
  const t = SCROLL_THEME[tier];
  const base = 0.55 + index * 0.16;
  return (
    <motion.li
      initial={animate ? { opacity: 0, y: 10 } : false}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: animate ? base : 0, duration: 0.45, ease: EASE }}
      className="flex items-center justify-between gap-2 border-b border-black/5 py-1.5 last:border-0"
    >
      <span className="min-w-0 text-right">
        <span className="block truncate text-[14px] font-black" style={{ color: t.ink }}>
          {member.name}
        </span>
        {member.country ? (
          <span className="block text-[11px] font-bold opacity-60" style={{ color: t.ink }}>
            {member.country}
          </span>
        ) : null}
      </span>
      <span className="flex shrink-0 items-center gap-1">
        {prizes.map((p, i) => (
          <motion.span
            key={p}
            title={p}
            initial={animate ? { opacity: 0, scale: 0.2, y: -90 - index * 14, x: (i % 2 ? -1 : 1) * 60, rotate: i % 2 ? 160 : -160 } : false}
            animate={{ opacity: 1, scale: 1, y: 0, x: 0, rotate: 0 }}
            transition={{ delay: animate ? base + 0.2 + i * 0.12 : 0, duration: 0.8, ease: EASE }}
            className="inline-flex drop-shadow"
          >
            <PrizeIcon label={p} tier={tier} size={24} />
          </motion.span>
        ))}
      </span>
    </motion.li>
  );
}

function ScrollCard({
  tier,
  title,
  caption,
  prizes,
  members,
  count,
  open,
  animate,
  canOpen,
  onOpen,
}: {
  tier: "gold" | "bronze";
  title: string;
  caption: string;
  prizes: string[];
  members: GratitudeMember[];
  count: number;
  open: boolean;
  animate: boolean;
  canOpen: boolean;
  onOpen: () => void;
}) {
  const t = SCROLL_THEME[tier];
  return (
    <div className="flex flex-col">
      <button
        type="button"
        onClick={() => !open && canOpen && onOpen()}
        disabled={open || !canOpen}
        aria-expanded={open}
        className={`group relative w-full text-center ${!open && canOpen ? "cursor-pointer" : "cursor-default"}`}
      >
        <motion.div
          whileHover={!open && canOpen ? { y: -3, rotate: tier === "gold" ? -0.6 : 0.6 } : undefined}
          className="relative px-3"
          style={{ filter: `drop-shadow(${t.glow})` }}
        >
          <Roller tier={tier} />
          <AnimatePresence initial={false}>
            {open ? (
              <motion.div
                key="paper"
                initial={animate ? { height: 0 } : false}
                animate={{ height: "auto" }}
                transition={{ duration: 0.9, ease: EASE }}
                className="overflow-hidden"
                style={{ background: t.paper }}
              >
                <div className="px-4 pb-3 pt-3">
                  <div className="mb-2 flex items-center justify-center gap-2">
                    <MedalBadge tier={tier} size={22} />
                    <span className="text-[15px] font-black" style={{ color: t.title }}>
                      {title}
                    </span>
                  </div>
                  <ul className="text-right">
                    {members.map((m, i) => (
                      <NameRow key={m.id} member={m} index={i} prizes={prizes} tier={tier} animate={animate} />
                    ))}
                  </ul>
                </div>
              </motion.div>
            ) : (
              <motion.div
                key="rolled"
                exit={{ opacity: 0 }}
                className="relative flex h-[104px] flex-col items-center justify-center gap-1.5"
                style={{ background: t.paper }}
              >
                <span className="text-[16px] font-black" style={{ color: t.title }}>
                  {title}
                </span>
                <span
                  className="flex h-9 w-9 items-center justify-center rounded-full text-[12px] font-black text-white shadow-md ring-2 ring-white/70"
                  style={{ background: t.seal }}
                >
                  {canOpen ? "MM" : <Lock size={14} />}
                </span>
                {count ? (
                  <span className="text-[11px] font-bold opacity-70" style={{ color: t.ink }}>
                    {count} اسم
                  </span>
                ) : null}
              </motion.div>
            )}
          </AnimatePresence>
          <Roller tier={tier} />
        </motion.div>
      </button>
      <p className="mt-4 text-center text-[13px] font-bold leading-6 text-white/85">{caption}</p>
      {!open && canOpen ? (
        <p className="mt-1 text-center text-[11px] font-bold text-[#F7D774]">اضغط لفتح الرسالة</p>
      ) : null}
    </div>
  );
}

/* ---------------- الظرف الذهبي ---------------- */

const RICH_GOLD = "linear-gradient(135deg,#6B3F02 0%,#A8700F 22%,#E7B93C 45%,#FCE7A1 52%,#E2AE2E 60%,#9A640B 82%,#5E3601 100%)";

function WinnerCard({ view, animate }: { view: GratitudeView; animate: boolean }) {
  return (
    <motion.div
      initial={animate ? { opacity: 0, y: 70, scale: 0.6 } : false}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ delay: animate ? 0.75 : 0, duration: 0.9, ease: EASE }}
      className="relative mx-auto w-full max-w-[520px] rounded-[22px] bg-white p-1.5 shadow-[0_30px_80px_rgba(0,0,0,0.45)]"
    >
      <div className="rounded-[18px] p-[3px]" style={{ background: RICH_GOLD }}>
        <div className="relative overflow-hidden rounded-[15px] bg-[radial-gradient(circle_at_50%_0%,#FFFDF4,#FFFFFF_60%)] px-5 py-6 text-center">
          <div className="pointer-events-none absolute inset-2 rounded-[12px] border border-[#E7C46A]/70" />
          <span className="pointer-events-none absolute left-3 top-3 text-[#D9A93A]">✦</span>
          <span className="pointer-events-none absolute right-3 top-3 text-[#D9A93A]">✦</span>
          <span className="pointer-events-none absolute bottom-3 left-3 text-[#D9A93A]">✦</span>
          <span className="pointer-events-none absolute bottom-3 right-3 text-[#D9A93A]">✦</span>

          <div className="flex justify-center">
            <MedalBadge tier="gold" size={46} />
          </div>
          <p className="mt-1 text-[13px] font-black tracking-wide text-[#A8700F]">{view.envelopeTitle}</p>
          <motion.h3
            initial={animate ? { opacity: 0, letterSpacing: "0.3em" } : false}
            animate={{ opacity: 1, letterSpacing: "0em" }}
            transition={{ delay: animate ? 1.3 : 0, duration: 0.9 }}
            className="mt-2 bg-clip-text text-[32px] font-black leading-tight text-transparent sm:text-[40px]"
            style={{ backgroundImage: RICH_GOLD }}
          >
            {view.winnerName}
          </motion.h3>
          {view.winnerCountry ? <p className="mt-1 text-[16px] font-black text-[#07152E]">{view.winnerCountry}</p> : null}

          {view.winnerPrizes.length ? (
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
              {view.winnerPrizes.map((p, i) => (
                <motion.span
                  key={p}
                  initial={animate ? { opacity: 0, scale: 0.2, y: 120, x: i % 2 ? -80 : 80, rotate: i % 2 ? -200 : 200 } : false}
                  animate={{ opacity: 1, scale: 1, y: 0, x: 0, rotate: 0 }}
                  transition={{ delay: animate ? 1.9 + i * 0.3 : 0, duration: 0.9, ease: EASE }}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#E7C46A] bg-[#FFF8E1] px-3 py-1.5 text-[13px] font-black text-[#5B3C05] shadow-sm"
                >
                  <span aria-hidden>{prizeEmoji(p)}</span>
                  {p}
                </motion.span>
              ))}
            </div>
          ) : null}
        </div>
      </div>
    </motion.div>
  );
}

function Envelope({
  view,
  open,
  animate,
  canOpen,
  onOpen,
}: {
  view: GratitudeView;
  open: boolean;
  animate: boolean;
  canOpen: boolean;
  onOpen: () => void;
}) {
  return (
    <div className="relative mx-auto w-full max-w-[520px]">
      {open ? (
        <div className="relative">
          <WinnerCard view={view} animate={animate} />
          {animate ? (
            // الظرف وهو بيتفتح ويختفي تحت الكارت
            <motion.div
              initial={{ opacity: 1, y: 0 }}
              animate={{ opacity: 0, y: 90 }}
              transition={{ delay: 0.7, duration: 0.8, ease: EASE }}
              className="pointer-events-none absolute inset-x-0 top-0 aspect-[16/10]"
              style={{ perspective: 900 }}
            >
              <div className="absolute inset-0 rounded-[18px]" style={{ background: RICH_GOLD }} />
              <motion.div
                initial={{ rotateX: 0 }}
                animate={{ rotateX: 180 }}
                transition={{ duration: 0.6, ease: EASE }}
                className="absolute inset-x-0 top-0 h-[58%] origin-top"
                style={{ background: "linear-gradient(180deg,#8E5A08,#D9A43A)", clipPath: "polygon(0 0,100% 0,50% 100%)" }}
              />
            </motion.div>
          ) : null}
        </div>
      ) : (
        <motion.button
          type="button"
          onClick={() => canOpen && onOpen()}
          disabled={!canOpen}
          whileHover={canOpen ? { y: -4, scale: 1.01 } : undefined}
          className={`relative block aspect-[16/10] w-full overflow-hidden rounded-[18px] shadow-[0_24px_70px_rgba(0,0,0,0.5)] ${
            canOpen ? "cursor-pointer" : "cursor-default"
          }`}
          style={{ background: RICH_GOLD }}
          aria-label={view.envelopeTitle}
        >
          {/* لمعة متحركة */}
          <motion.span
            aria-hidden
            className="pointer-events-none absolute inset-y-0 w-1/3 -skew-x-12 bg-white/25 blur-md"
            initial={{ x: "-150%" }}
            animate={{ x: "350%" }}
            transition={{ repeat: Infinity, duration: 3.2, ease: "easeInOut", repeatDelay: 1.2 }}
          />
          {/* خطوط الظرف */}
          <span
            className="absolute inset-x-0 bottom-0 h-[60%]"
            style={{ background: "linear-gradient(0deg,rgba(94,54,1,0.35),transparent)", clipPath: "polygon(0 100%,50% 20%,100% 100%)" }}
          />
          <span
            className="absolute inset-x-0 top-0 h-[58%]"
            style={{ background: "linear-gradient(180deg,#8E5A08,#D9A43A)", clipPath: "polygon(0 0,100% 0,50% 100%)" }}
          />
          {/* ختم الشمع */}
          <span className="absolute left-1/2 top-[50%] flex h-16 w-16 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-[radial-gradient(circle_at_35%_30%,#B3261E,#6E0F0A)] text-[15px] font-black text-[#FCE7A1] shadow-lg ring-4 ring-[#6E0F0A]/30">
            {canOpen ? "MM" : <Lock size={18} />}
          </span>
          <span className="absolute inset-x-0 bottom-[9%] text-center text-[19px] font-black text-[#3B2200] drop-shadow-[0_1px_0_rgba(255,240,190,0.8)] sm:text-[22px]">
            {view.envelopeTitle}
          </span>
        </motion.button>
      )}

      {view.envelopeReasons.length ? (
        <ol className="relative mx-auto mt-4 max-w-[520px] space-y-1 text-right">
          {view.envelopeReasons.map((r, i) => (
            <li key={r} className="flex gap-2 text-[13px] font-bold leading-6 text-white/90">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#F7D774] text-[12px] font-black text-[#07152E]">
                {i + 1}
              </span>
              <span>{r}</span>
            </li>
          ))}
        </ol>
      ) : null}
      {!open && canOpen ? <p className="mt-2 text-center text-[11px] font-bold text-[#F7D774]">اضغط على الظرف لفتحه</p> : null}
    </div>
  );
}

/* ---------------- المسرح كامل ---------------- */

export default function GratitudeStage({ view, resetKey = 0 }: { view: GratitudeView; resetKey?: number }) {
  const startOpen = view.revealed;
  const [goldOpen, setGoldOpen] = useState(startOpen);
  const [bronzeOpen, setBronzeOpen] = useState(startOpen);
  const [envOpen, setEnvOpen] = useState(startOpen);
  // الحركة تشتغل بس لما الفتح يحصل قدامك (مش لما تكون مكشوفة من الأول).
  const [animated, setAnimated] = useState({ gold: false, bronze: false, env: false });

  useEffect(() => {
    setGoldOpen(startOpen);
    setBronzeOpen(startOpen);
    setEnvOpen(startOpen);
    setAnimated({ gold: false, bronze: false, env: false });
  }, [resetKey, startOpen]);

  const gold = view.members.filter((m) => m.tier === "gold");
  const bronze = view.members.filter((m) => m.tier === "bronze");
  const locked = !view.canOpen && !view.revealed;

  return (
    <div dir="rtl" className="mx-auto w-full max-w-[940px] px-1 pb-4">
      <div className="mb-5 text-center">
        <p className="text-[12px] font-black tracking-wide text-[#F7D774]">صناع المسار · {view.season}</p>
        <h2 className="mt-1 text-[22px] font-black text-white sm:text-[26px]">🏅 جوائز الامتنان</h2>
        {locked ? (
          <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[12px] font-bold text-white/85">
            <Lock size={13} /> تُفتح الرسائل والظرف وقت الإعلان
          </p>
        ) : null}
      </div>

      <Envelope
        view={view}
        open={envOpen}
        animate={animated.env}
        canOpen={view.canOpen}
        onOpen={() => {
          setAnimated((a) => ({ ...a, env: true }));
          setEnvOpen(true);
        }}
      />

      <div className="mt-8 grid gap-8 sm:grid-cols-2 sm:gap-6">
        <ScrollCard
          tier="gold"
          title={view.goldTitle}
          caption={view.goldCaption}
          prizes={view.goldPrizes}
          members={gold}
          count={view.goldCount}
          open={goldOpen}
          animate={animated.gold}
          canOpen={view.canOpen}
          onOpen={() => {
            setAnimated((a) => ({ ...a, gold: true }));
            setGoldOpen(true);
          }}
        />
        <ScrollCard
          tier="bronze"
          title={view.bronzeTitle}
          caption={view.bronzeCaption}
          prizes={view.bronzePrizes}
          members={bronze}
          count={view.bronzeCount}
          open={bronzeOpen}
          animate={animated.bronze}
          canOpen={view.canOpen}
          onOpen={() => {
            setAnimated((a) => ({ ...a, bronze: true }));
            setBronzeOpen(true);
          }}
        />
      </div>
    </div>
  );
}
