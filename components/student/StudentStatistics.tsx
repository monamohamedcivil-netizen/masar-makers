"use client";

import Image from "next/image";
import { useState } from "react";
import {
  Award,
  BarChart3,
  ChevronDown,
  GraduationCap,
} from "lucide-react";
import StatisticGroup from "@/components/student/StatisticGroup";
import type { StudentStatisticsData } from "@/components/student/mockStatistics";

type StudentStatisticsProps = {
  data: StudentStatisticsData;
  currentLevel?: string | null;
  nextLevel?: string | null;
  progressPercent?: number;
  pointsToNextLevel?: number;
  locale?: "ar" | "en";
  /** حساب مدرب: شارة «مدرب» مميزة بجوار شارة المستوى. */
  isTrainer?: boolean;
  /** حساب MM Team: بادج MM Team جنب بادج المستوى. */
  isMmTeam?: boolean;
  /** تكريم 2026: البادج الذهبي أو البادج البرونزي. */
  honorTier?: "gold" | "bronze" | null;
};

export default function StudentStatistics({
  data,
  currentLevel,
  nextLevel,
  progressPercent = 0,
  pointsToNextLevel = 0,
  locale = "ar",
  isTrainer = false,
  isMmTeam = false,
  honorTier = null,
}: StudentStatisticsProps) {
  const isArabic = locale === "ar";
  const [statisticsOpen, setStatisticsOpen] =
    useState(false);

  const levelMeta = {
    Explorer: {
      label: "Explorer",
      badge: "/images/badges/explorer.png",
    },
    Professional: {
      label: "Professional",
      badge: "/images/badges/professional.png",
    },
    Expert: {
      label: "Expert",
      badge: "/images/badges/expert.png",
    },
    Mentor: {
      label: "Mentor",
      badge: "/images/badges/mentor.png",
    },
  } as const;

  const resolvedLevel =
    currentLevel && currentLevel in levelMeta
      ? (currentLevel as keyof typeof levelMeta)
      : "Explorer";

  const safeProgress = Math.round(
  Math.max(0, Math.min(100, progressPercent))
);

  return (
    <section className="border-b border-[#DCE2EA] bg-[#CDD8E6] pb-1.5">
      {/* Full-width Level Bar */}
<div
  className={`w-full bg-[#07152E] ${
    isTrainer
      ? "border-t-[3px] border-[#F7B548] bg-[radial-gradient(ellipse_at_center,rgba(247,181,72,0.16),transparent_65%)]"
      : ""
  }`}
>
  <div
    dir={isArabic ? "rtl" : "ltr"}
    className="
      mx-auto
      grid max-w-[1680px]
      grid-cols-[1fr_auto_1fr]
      items-center
      gap-2
      px-3 py-2
      text-white

      sm:gap-5
      sm:px-6 sm:py-1

      lg:gap-8
      lg:px-8
    "
  >
    {/* Current level */}
    <div className={`min-w-0 ${isArabic ? "text-right" : "text-left"}`}>
      <p className="text-[9px] font-bold text-white/65 sm:text-[11px] lg:text-[12px]">
        {isArabic ? "مستواك الحالي" : "Your Current Level"}
      </p>

      <p className="mt-0.5 truncate text-[14px] font-black text-[#F7B548] sm:text-[18px] lg:text-[22px]">
        {levelMeta[resolvedLevel].label}
      </p>

      {nextLevel ? (
        <p className="mt-0.5 text-[8px] font-bold leading-tight text-white/65 sm:text-[10px] lg:text-[12px]">
          {isArabic ? `المستوى التالي: ${nextLevel}` : `Next Level: ${nextLevel}`}
        </p>
      ) : (
        <p className="mt-0.5 text-[8px] font-bold text-emerald-300 sm:text-[10px] lg:text-[12px]">
          {isArabic ? "وصلت إلى أعلى مستوى" : "You reached the highest level"}
        </p>
      )}
    </div>

    {/* Level badge (+ trainer emblem) */}
    <div className="flex items-center justify-center gap-5 sm:gap-8 lg:gap-12">
      <div
        className="
          relative
          h-[64px] w-[64px]

          sm:h-[85px] sm:w-[85px]

          lg:h-[105px] lg:w-[105px]
          xl:h-[115px] xl:w-[115px]
        "
      >
        <Image
          src={levelMeta[resolvedLevel].badge}
          alt={`شارة مستوى ${levelMeta[resolvedLevel].label}`}
          fill
          sizes="(max-width: 640px) 64px, 115px"
          className="object-contain drop-shadow-[0_6px_10px_rgba(0,0,0,0.24)]"
          priority
        />
      </div>

      {isTrainer ? (
        <div
          className="
            relative order-first
            h-[64px] w-[64px]
            sm:h-[85px] sm:w-[85px]
            lg:h-[105px] lg:w-[105px]
            xl:h-[115px] xl:w-[115px]
          "
          title={isArabic ? "مدرب معتمد في Masar Makers" : "Masar Makers certified trainer"}
        >
          <Image
            src="/images/badges/certified-trainer.png"
            alt={isArabic ? "شعار مدرب معتمد" : "Certified Trainer badge"}
            fill
            sizes="(max-width: 640px) 64px, 115px"
            className="object-contain drop-shadow-[0_6px_10px_rgba(0,0,0,0.24)]"
          />
        </div>
      ) : null}

      {isMmTeam ? (
        // البادج عريض (درع وأكاليل)، فالمربع أعرض من ارتفاعه (منى 24/12/2026).
        <div
          className="
            relative order-first
            h-[52px] w-[70px]
            sm:h-[70px] sm:w-[95px]
            lg:h-[86px] lg:w-[117px]
            xl:h-[94px] xl:w-[128px]
          "
          title="MM Team — Masar Makers Team"
        >
          <Image
            src="/images/badges/mm-team.webp"
            alt="MM Team badge"
            fill
            sizes="(max-width: 640px) 70px, 128px"
            className="object-contain drop-shadow-[0_6px_10px_rgba(0,0,0,0.24)]"
          />
        </div>
      ) : null}

      {honorTier ? (
        // أصغر من بادج المستوى بحوالي 18% علشان صورة البادج نفسها مليانة أكتر (منى 21/12/2026).
        <div
          className="
            relative
            h-[52px] w-[52px]
            sm:h-[70px] sm:w-[70px]
            lg:h-[86px] lg:w-[86px]
            xl:h-[94px] xl:w-[94px]
          "
          title={
            honorTier === "gold"
              ? isArabic ? "البادج الذهبي" : "Gold badge"
              : isArabic ? "البادج البرونزي" : "Bronze badge"
          }
        >
          <Image
            src={honorTier === "gold" ? "/images/badges/gold-badge.webp" : "/images/badges/bronze-badge.webp"}
            alt={
              honorTier === "gold"
                ? isArabic ? "البادج الذهبي" : "Gold badge"
                : isArabic ? "البادج البرونزي" : "Bronze badge"
            }
            fill
            sizes="(max-width: 640px) 64px, 115px"
            className="object-contain drop-shadow-[0_6px_10px_rgba(0,0,0,0.24)]"
          />
        </div>
      ) : null}
    </div>

    {/* Progress */}
    <div
      className="
        min-w-0
        w-full
        max-w-[120px]
        justify-self-end

        sm:max-w-[210px]
        lg:w-[300px]
        lg:max-w-none
      "
      dir={isArabic ? "rtl" : "ltr"}
    >
      <div className="mb-1 flex items-center justify-between gap-1 sm:gap-3">
        <span className="text-[8px] font-black leading-tight text-white/85 sm:text-[10px] lg:text-[12px]">
          {isArabic ? "التقدم للمستوى التالي" : "Progress to the Next Level"}
        </span>

        <span className="text-[9px] font-black text-[#F7B548] sm:text-[11px] lg:text-[13px]">
          {safeProgress}%
        </span>
      </div>

      <div className="h-1.5 w-full overflow-hidden bg-white/15 lg:h-2">
        <div
          className="h-full bg-[#F7B548] transition-all duration-500"
          style={{
            width: `${safeProgress}%`,
          }}
        />
      </div>

      <p className="mt-1 text-left text-[7px] font-black text-white/80 sm:text-[9px] lg:mt-1.5 lg:text-[11px]">
        {nextLevel
          ? isArabic
            ? `${pointsToNextLevel} نقطة متبقية`
            : `${pointsToNextLevel} points remaining`
          : isArabic
            ? "استمر في إنجاز المزيد"
            : "Keep completing more journeys"}
      </p>
    </div>
  </div>
</div>

     {/* One compact toggle for all statistics */}
  
   <div
  className="
    mx-auto
    max-w-[1680px]
    px-3
    sm:px-6
    lg:px-8
  "
  dir={isArabic ? "rtl" : "ltr"}
>
  <div
    className="
     flex
items-center
justify-start
py-1.5
    "
  >
    <button
      type="button"
      onClick={() =>
        setStatisticsOpen(
          (current) => !current,
        )
      }
      aria-expanded={statisticsOpen}
      className="
        inline-flex
        translate-y-[2px]
        items-center
        gap-2
bg-transparent
px-0
py-0
        text-[#07152E]
        transition-colors
        hover:text-[#D49319]
      "
    >
      <BarChart3
        size={18}
        strokeWidth={2}
        className="
          shrink-0
          text-[#D49319]
          sm:h-[20px]
          sm:w-[20px]
        "
      />

      <span
        className="
          text-[12px]
font-black

sm:text-[14px]
        "
      >
        {isArabic ? "إحصائيات رحلاتي التعليمية" : "My Learning Journey Statistics"}
      </span>

      <ChevronDown
        size={16}
        strokeWidth={2}
        className={[
          "shrink-0 transition-transform duration-300",
          statisticsOpen
            ? "rotate-180"
            : "rotate-0",
        ].join(" ")}
      />
    </button>
  </div>

  <div
    className={[
      "grid transition-all duration-300 ease-in-out",
      statisticsOpen
        ? "mt-2 grid-rows-[1fr] opacity-100"
        : "grid-rows-[0fr] opacity-0",
    ].join(" ")}
  >
        <div
          className={[
            "grid transition-all duration-300 ease-in-out",
            statisticsOpen
              ? "mt-2 grid-rows-[1fr] opacity-100"
              : "grid-rows-[0fr] opacity-0",
          ].join(" ")}
        >
          <div className="overflow-hidden">
            <div className="space-y-1 sm:space-y-1.5">
              <StatisticGroup
                title="إحصائيات رحلاتي التعليمية"
                icon={GraduationCap}
                items={data.learning}
                locale={locale}
              />

              <StatisticGroup
                title={isArabic ? "إحصائيات الإنجاز" : "Achievement Statistics"}
                icon={Award}
                items={data.achievements}
                locale={locale}
              />
            </div>
          </div>
        </div>
      </div>
       </div>
    </section>
  );
}