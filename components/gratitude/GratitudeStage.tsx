"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Lock } from "lucide-react";

import type { GratitudeMember, GratitudeView } from "@/lib/gratitude/types";

import { CertificateIcon } from "./GratitudeIcons";

/*
 * عرض جوائز الامتنان بصور التصميم:
 * - الظرف المقفول ← يتبدل بنعومة بالظرف المفتوح (فيه شهادة الفائز)، وتطير منه الجائزتين وتستقر مكانها.
 * - الرسالة الذهبية المقفولة ← تتبدل بالرسالة المفتوحة، والأسماء من قاعدة البيانات، وتطير منها الشهادة والبادج الذهبي.
 * - الرسالة البرونزية ← نفس الفكرة، ويطير منها البادج البرونزي.
 */

const IMG = {
  envelopeClosed: "/images/gratitude/envelope-closed.webp",
  prizeLeft: "/images/gratitude/prize-left.webp",
  prizeRight: "/images/gratitude/prize-right.webp",
  certificate: "/images/gratitude/certificate-gold.webp",
  badge: { gold: "/images/gratitude/badge-gold.webp", bronze: "/images/gratitude/badge-bronze.webp" },
  closed: { gold: "/images/gratitude/scroll-gold-closed.webp", bronze: "/images/gratitude/scroll-bronze-closed.webp" },
  top: { gold: "/images/gratitude/scroll-gold-top.webp", bronze: "/images/gratitude/scroll-bronze-top.webp" },
  mid: { gold: "/images/gratitude/scroll-gold-mid.webp", bronze: "/images/gratitude/scroll-bronze-mid.webp" },
  bottom: { gold: "/images/gratitude/scroll-gold-bottom.webp", bronze: "/images/gratitude/scroll-bronze-bottom.webp" },
} as const;

/* أماكن الجائزتين على صورة الظرف المفتوح (نسبة من عرض/ارتفاع الصورة). */
const PRIZE_POS = {
  left: { left: "0%", top: "7.12%", width: "21.55%" },
  right: { left: "78.45%", top: "7.12%", width: "21.55%" },
} as const;

const EASE = [0.22, 1, 0.36, 1] as const;

const THEME = {
  gold: { ink: "#3B2A0E", soft: "#7A5A22", title: "#8A5A0B", line: "rgba(138,90,11,0.22)" },
  bronze: { ink: "#3D1F0C", soft: "#7A4A2A", title: "#7E4719", line: "rgba(126,71,25,0.22)" },
} as const;

/* ---------------- الظرف ---------------- */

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
  const showOpen = open && !!view.winnerImage;
  return (
    <div className="relative mx-auto w-full max-w-[560px]">
      {/* مساحة ثابتة بنسبة الظرف المفتوح علشان الصفحة ما تتنططش وقت التبديل */}
      <div className="relative w-full" style={{ aspectRatio: "1000 / 715" }}>
        <AnimatePresence initial={false}>
          {!showOpen ? (
            <motion.button
              key="closed"
              type="button"
              onClick={() => canOpen && onOpen()}
              disabled={!canOpen}
              exit={{ opacity: 0, scale: 0.92, filter: "blur(4px)" }}
              transition={{ duration: 0.7, ease: EASE }}
              whileHover={canOpen ? { y: -4, scale: 1.01 } : undefined}
              className={`absolute inset-x-[4%] top-[3%] block ${canOpen ? "cursor-pointer" : "cursor-default"}`}
              aria-label={view.envelopeTitle}
            >
              <img
                src={IMG.envelopeClosed}
                alt={view.envelopeTitle}
                className="w-full rounded-[14px] shadow-[0_24px_70px_rgba(0,0,0,0.5)]"
                draggable={false}
              />
              {!canOpen ? (
                <span className="absolute left-3 top-3 flex h-9 w-9 items-center justify-center rounded-full bg-[#07152E]/80 text-[#F7D774]">
                  <Lock size={16} />
                </span>
              ) : null}
            </motion.button>
          ) : (
            <motion.div
              key="open"
              initial={animate ? { opacity: 0, scale: 0.88, y: 20 } : false}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              transition={{ duration: 0.9, ease: EASE, delay: animate ? 0.25 : 0 }}
              className="absolute inset-0"
            >
              <img
                src={view.winnerImage}
                alt={`${view.envelopeTitle}: ${view.winnerName}`}
                className="h-full w-full object-contain drop-shadow-[0_24px_50px_rgba(0,0,0,0.45)]"
                draggable={false}
              />
              {(["left", "right"] as const).map((side, i) => (
                <motion.img
                  key={side}
                  src={side === "left" ? IMG.prizeLeft : IMG.prizeRight}
                  alt={view.winnerPrizes[i] ?? ""}
                  draggable={false}
                  initial={
                    animate
                      ? { opacity: 0, scale: 0.25, x: side === "left" ? "120%" : "-120%", y: "150%", rotate: side === "left" ? 25 : -25 }
                      : false
                  }
                  animate={{ opacity: 1, scale: 1, x: 0, y: 0, rotate: 0 }}
                  transition={{ delay: animate ? 1.15 + i * 0.35 : 0, duration: 1.1, ease: EASE }}
                  className="absolute drop-shadow-[0_10px_18px_rgba(0,0,0,0.35)]"
                  style={PRIZE_POS[side]}
                />
              ))}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      {!open && canOpen ? <p className="mt-1 text-center text-[12px] font-bold text-[#F7D774]">اضغط على الظرف لفتحه</p> : null}
    </div>
  );
}

/* ---------------- الرسالة ---------------- */

function NameRow({ member, index, tier, animate }: { member: GratitudeMember; index: number; tier: "gold" | "bronze"; animate: boolean }) {
  const t = THEME[tier];
  return (
    <motion.li
      initial={animate ? { opacity: 0, x: 18 } : false}
      animate={{ opacity: 1, x: 0 }}
      transition={{ delay: animate ? 0.75 + index * 0.13 : 0, duration: 0.45, ease: EASE }}
      className="flex items-center gap-2 py-[5px]"
      style={{ borderBottom: `1px solid ${t.line}` }}
    >
      <span className="flex shrink-0 items-center gap-1">
        {tier === "gold" ? (
          <CertificateIcon size={17} title="شهادة الوفاء والامتنان" />
        ) : (
          <img src={IMG.badge.bronze} alt="بادج التشجيع" width={16} height={17} className="object-contain" draggable={false} />
        )}
        <span className="w-4 text-center text-[12px] font-black" style={{ color: t.soft }}>
          {index + 1}
        </span>
      </span>
      <span className="min-w-0 flex-1 truncate text-[14px] font-black" style={{ color: t.ink }}>
        {member.name}
      </span>
      {member.country ? (
        <span className="shrink-0 text-[11px] font-bold" style={{ color: t.soft }}>
          {member.country}
        </span>
      ) : null}
    </motion.li>
  );
}

function Flyer({
  src,
  alt,
  className,
  from,
  delay,
  rotate = 0,
  animate,
}: {
  src: string;
  alt: string;
  className: string;
  from: { x: string; y: string };
  delay: number;
  rotate?: number;
  animate: boolean;
}) {
  return (
    <motion.img
      src={src}
      alt={alt}
      draggable={false}
      initial={animate ? { opacity: 0, scale: 0.2, x: from.x, y: from.y, rotate: rotate * -3 } : false}
      animate={{ opacity: 1, scale: 1, x: 0, y: 0, rotate }}
      transition={{ delay: animate ? delay : 0, duration: 1.1, ease: EASE }}
      className={`pointer-events-none absolute z-10 drop-shadow-[0_14px_24px_rgba(0,0,0,0.45)] ${className}`}
    />
  );
}

function Scroll({
  tier,
  title,
  caption,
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
  members: GratitudeMember[];
  count: number;
  open: boolean;
  animate: boolean;
  canOpen: boolean;
  onOpen: () => void;
}) {
  const t = THEME[tier];
  return (
    <div className="relative mx-auto w-full max-w-[440px]">
      <AnimatePresence initial={false} mode="wait">
        {!open ? (
          <motion.button
            key="closed"
            type="button"
            onClick={() => canOpen && onOpen()}
            disabled={!canOpen}
            exit={{ opacity: 0, scale: 0.9, filter: "blur(3px)" }}
            transition={{ duration: 0.45, ease: EASE }}
            whileHover={canOpen ? { y: -4, rotate: tier === "gold" ? -1 : 1 } : undefined}
            className={`relative mx-auto block w-full max-w-[330px] ${canOpen ? "cursor-pointer" : "cursor-default"}`}
            aria-label={title}
          >
            <img src={IMG.closed[tier]} alt={title} className="w-full drop-shadow-[0_18px_30px_rgba(0,0,0,0.4)]" draggable={false} />
            {/* الوصف تحت «شركاء نجاحنا» من قاعدة البيانات */}
            <span
              className="absolute inset-x-[17%] top-[84%] flex h-[13%] items-center justify-center text-center text-[12px] font-black leading-[1.35] sm:text-[13px]"
              style={{ color: t.title }}
            >
              {caption}
            </span>
            {!canOpen ? (
              <span className="absolute left-[10%] top-[6%] flex h-8 w-8 items-center justify-center rounded-full bg-[#07152E]/80 text-[#F7D774]">
                <Lock size={14} />
              </span>
            ) : null}
          </motion.button>
        ) : (
          <motion.div
            key="open"
            initial={animate ? { opacity: 0, scale: 0.94 } : false}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.5, ease: EASE }}
            className="relative mx-auto w-full max-w-[350px]"
          >
            <img src={IMG.top[tier]} alt="" className="block w-full" draggable={false} />
            <motion.div
              initial={animate ? { height: 0 } : false}
              animate={{ height: "auto" }}
              transition={{ duration: 1, ease: EASE, delay: animate ? 0.15 : 0 }}
              className="-mt-px overflow-hidden"
              style={{ backgroundImage: `url(${IMG.mid[tier]})`, backgroundSize: "100% 100%" }}
            >
              <div className="px-[18%] pb-2 text-center">
                <p className="text-[13px] font-black leading-6" style={{ color: t.ink }}>
                  {caption}
                </p>
                <p className="mt-2 flex items-center justify-center gap-2 text-[13px] font-black" style={{ color: t.title }}>
                  <span className="h-px w-7" style={{ background: t.title }} />
                  <img src={IMG.badge[tier]} alt="" width={15} height={16} className="object-contain" draggable={false} />
                  {title}
                  <span className="h-px w-7" style={{ background: t.title }} />
                </p>
                <ul className="mt-1 text-right">
                  {members.map((m, i) => (
                    <NameRow key={m.id} member={m} index={i} tier={tier} animate={animate} />
                  ))}
                </ul>
              </div>
            </motion.div>
            <img src={IMG.bottom[tier]} alt="" className="-mt-px block w-full" draggable={false} />
          </motion.div>
        )}
      </AnimatePresence>

      {/* الجوائز اللي بتطير من الرسالة وتستقر جنبها */}
      {open ? (
        tier === "gold" ? (
          <>
            <Flyer
              src={IMG.certificate}
              alt="شهادة الوفاء والامتنان"
              className="left-0 top-[8%] w-[38%]"
              from={{ x: "60%", y: "40%" }}
              delay={1.2}
              rotate={-8}
              animate={animate}
            />
            <Flyer
              src={IMG.badge.gold}
              alt="بادج الامتنان"
              className="right-0 top-[19%] w-[22%]"
              from={{ x: "-120%", y: "40%" }}
              delay={1.5}
              rotate={6}
              animate={animate}
            />
          </>
        ) : (
          <Flyer
            src={IMG.badge.bronze}
            alt="بادج التشجيع"
            className="right-0 top-[19%] w-[22%]"
            from={{ x: "-120%", y: "40%" }}
            delay={1.2}
            rotate={6}
            animate={animate}
          />
        )
      ) : null}

      {!open ? (
        <p className="mt-2 text-center text-[12px] font-bold text-white/80">
          {canOpen ? <span className="text-[#F7D774]">اضغط لفتح {title}</span> : `${title}${count ? ` · ${count} اسم` : ""}`}
        </p>
      ) : null}
    </div>
  );
}

/* ---------------- المسرح كامل ---------------- */

export default function GratitudeStage({ view }: { view: GratitudeView }) {
  const startOpen = view.revealed;
  const [goldOpen, setGoldOpen] = useState(startOpen);
  const [bronzeOpen, setBronzeOpen] = useState(startOpen);
  const [envOpen, setEnvOpen] = useState(startOpen);
  // الحركة تشتغل بس لما الفتح يحصل قدامك (مش لما تكون مكشوفة من الأول).
  const [animated, setAnimated] = useState({ gold: false, bronze: false, env: false });

  const gold = view.members.filter((m) => m.tier === "gold");
  const bronze = view.members.filter((m) => m.tier === "bronze");
  const locked = !view.canOpen && !view.revealed;

  return (
    <div dir="rtl" className="mx-auto w-full max-w-[940px] overflow-x-hidden px-1 pb-6">
      <div className="mb-4 text-center">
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

      <div className="mt-6 grid items-start gap-8 sm:grid-cols-2 sm:gap-4">
        <Scroll
          tier="gold"
          title={view.goldTitle}
          caption={view.goldCaption}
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
        <Scroll
          tier="bronze"
          title={view.bronzeTitle}
          caption={view.bronzeCaption}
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
