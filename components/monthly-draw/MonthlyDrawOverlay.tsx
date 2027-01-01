"use client";

import {
  BookOpen,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  FileUp,
  Gift,
  Plane,
  PlayCircle,
  RotateCcw,
  Sparkles,
  Star,
  Trophy,
  UserPlus,
  X,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import Link from "next/link";

import { fetchPublicDrawState } from "@/lib/public/monthly-draw-client";
import type { PublicMonthlyDrawState } from "@/lib/public/monthly-draws";
import { createClient } from "@/lib/supabase/client";

type Locale = "ar" | "en";

const LIVE_POLL_MS = 1000;
const COMPLETED_POLL_MS = 60 * 1000;
// No published draw / read error: try again after 30 minutes.
const NO_DRAW_RETRY_MS = 30 * 60 * 1000;
const MAX_TIMER_MS = 2_000_000_000;

/*
 * نافذة نتيجة السحب لا تظهر فور فتح الصفحة،
 * بل بعد لحظات حتى يرى الزائر المنصة أولًا.
 * السحب المباشر (العد التنازلي / الدوران) يظهر فورًا.
 */
const RESULT_POPUP_DELAY_MS = 1800;

function resultSeenKey(drawId: string) {
  return `masar-monthly-draw-result-seen:${drawId}`;
}

function liveDismissedKey(drawId: string) {
  return `masar-monthly-draw-live-dismissed:${drawId}`;
}

function safeGetItem(key: string) {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSetItem(
  key: string,
  value: string,
) {
  try {
    window.localStorage.setItem(
      key,
      value,
    );
  } catch {
    // Ignore storage restrictions.
  }
}

export default function MonthlyDrawOverlay() {
  const [draw, setDraw] =
    useState<PublicMonthlyDrawState | null>(
      null,
    );

  // Latest state for the polling timer (avoids restarting the timer on every update).
  const drawRef = useRef<PublicMonthlyDrawState | null>(null);
  // فرق ساعة جهاز الزائر عن ساعة السيرفر (يُحدَّث مع كل رد لسحب حيّ) حتى لا تضيع أرقام العدّ التنازلي.
  const serverOffsetRef = useRef(0);
  // عدد مرات فشل قراءة حالة السحب ورا بعض (للتحديث التلقائي وقت السحب).
  const failuresRef = useRef(0);
  useEffect(() => {
    drawRef.current = draw;
  }, [draw]);

  const [open, setOpen] =
    useState(false);

  const [remaining, setRemaining] =
    useState<number | null>(null);

  const [spinning, setSpinning] =
    useState(false);

  const [spinIndex, setSpinIndex] =
    useState(0);

  const [showWinner, setShowWinner] =
    useState(false);

  const [showPointsModal, setShowPointsModal] =
    useState(false);

  const [locale, setLocale] = useState<Locale>("ar");

  const [isGuest, setIsGuest] =
    useState(false);

  const autoOpenTimerRef =
    useRef<number | null>(null);

  useEffect(() => {
    let cancelled = false;

    createClient()
      .auth.getSession()
      .then(({ data }) => {
        if (!cancelled) {
          setIsGuest(!data.session);
        }
      })
      .catch(() => {
        // Ignore auth errors: keep the regular popup.
      });

    return () => {
      cancelled = true;

      if (autoOpenTimerRef.current) {
        window.clearTimeout(
          autoOpenTimerRef.current,
        );
      }
    };
  }, []);

  useEffect(() => {
    const savedLocale = window.localStorage.getItem("masar-locale");
    if (savedLocale === "ar" || savedLocale === "en") {
      setLocale(savedLocale);
    }

    const handleLocaleChange = (event: Event) => {
      const customEvent = event as CustomEvent<{ locale?: Locale }>;
      if (customEvent.detail?.locale === "ar" || customEvent.detail?.locale === "en") {
        setLocale(customEvent.detail.locale);
      }
    };

    window.addEventListener("masar:locale-change", handleLocaleChange);
    return () => window.removeEventListener("masar:locale-change", handleLocaleChange);
  }, []);

  const isEnglish = locale === "en";

  const [
    nextDrawRemaining,
    setNextDrawRemaining,
  ] = useState({
    days: 0,
    hours: 0,
    minutes: 0,
  });


  const loadDraw =
    useCallback(async () => {
      try {
        const next =
          await fetchPublicDrawState();

        failuresRef.current = 0;

        if (next?.serverNow) {
          const serverTime = new Date(next.serverNow).getTime();

          if (Number.isFinite(serverTime)) {
            serverOffsetRef.current = serverTime - Date.now();
          }
        }

        drawRef.current = next;
        setDraw(next);

        if (!next) {
          setOpen(false);
          return;
        }

        if (
          next.phase === "completed"
        ) {
          const alreadySeen =
            safeGetItem(
              resultSeenKey(
                next.drawId,
              ),
            ) === "1";

          if (
            next.resultPopupActive &&
            !alreadySeen &&
            !autoOpenTimerRef.current
          ) {
            autoOpenTimerRef.current =
              window.setTimeout(() => {
                setOpen(true);
              }, RESULT_POPUP_DELAY_MS);
          }

          return;
        }

        const dismissed =
          safeGetItem(
            liveDismissedKey(
              next.drawId,
            ),
          ) === "1";

        if (!dismissed) {
          setOpen(true);
        }
      } catch (error) {
        console.error(
          "Failed to load public monthly draw:",
          error,
        );

        // وقت السحب: لو القراءة فشلت 5 مرات ورا بعض (مثلًا أثناء نشر نسخة جديدة)،
        // الصفحة بتعمل تحديث لنفسها مرة واحدة علشان تلحق العد التنازلي (منى 1/1/2027).
        failuresRef.current += 1;
        const current = drawRef.current;
        const checkAt = current?.nextCheckAt ? new Date(current.nextCheckAt).getTime() : Number.NaN;
        const liveWindow =
          (current !== null && current.phase !== "completed") ||
          (Number.isFinite(checkAt) && Date.now() >= checkAt && Date.now() - checkAt < 3 * 60 * 1000);
        if (liveWindow && failuresRef.current >= 5) {
          const reloadKey = `mm-draw-reloaded:${current?.nextCheckAt ?? current?.drawId ?? "live"}`;
          if (safeGetItem(reloadKey) !== "1") {
            safeSetItem(reloadKey, "1");
            window.location.reload();
          }
        }
      }
    }, []);

  useEffect(() => {
    let cancelled = false;
    let timer:
      | number
      | undefined;
    // Live draw (countdown/running): every second, exactly as before.
    // Otherwise NO background checks during the month: one load when the page opens,
    // then a single wake-up at the next draw time (the only moment anything can change).
    function nextDelay(): number | null {
      const current = drawRef.current;

      if (current && current.phase !== "completed") {
        return LIVE_POLL_MS;
      }

      if (!current) {
        return NO_DRAW_RETRY_MS;
      }

      const target = current.nextCheckAt
        ? new Date(current.nextCheckAt).getTime()
        : Number.NaN;

      if (!Number.isFinite(target)) {
        return null;
      }

      const until = target - Date.now();

      if (until > 0) {
        // setTimeout cannot wait longer than ~24 days; a page open that long reloads anyway.
        return until < MAX_TIMER_MS ? until + 300 : null;
      }

      // أول 3 دقائق بعد الموعد: كل ثانية حتى نلتقط بداية العدّ التنازلي فنعرضه كاملًا من 10.
      if (until > -3 * 60 * 1000) {
        return LIVE_POLL_MS;
      }

      // بعدها وحتى 15 دقيقة: كل دقيقة (احتياط لو تأخر السحب).
      if (until > -15 * 60 * 1000) {
        return COMPLETED_POLL_MS;
      }

      return null;
    }

    async function poll() {
      if (cancelled) return;

      await loadDraw();

      if (cancelled) return;

      const delay = nextDelay();

      if (delay !== null) {
        timer =
          window.setTimeout(
            poll,
            delay,
          );
      }
    }

    void poll();

    return () => {
      cancelled = true;

      if (timer) {
        window.clearTimeout(
          timer,
        );
      }
    };
  }, [
    loadDraw,
    draw?.phase,
  ]);

  // فتح الرابط مباشرة: masarmakers.com/?points=1
  useEffect(() => {
    try {
      const url = new URL(window.location.href);

      if (url.searchParams.get("points") === "1") {
        setOpen(true);
        setShowPointsModal(true);

        url.searchParams.delete("points");
        window.history.replaceState(
          null,
          "",
          url.pathname +
            (url.search ? url.search : "") +
            url.hash,
        );
      }
    } catch {
      // تجاهل: لا يؤثر على بقية الصفحة
    }
  }, []);

  useEffect(() => {
    function handleOpenMonthlyDraw(
      event?: Event,
    ) {
      setOpen(true);

      if (
        draw?.phase ===
        "completed"
      ) {
        setShowWinner(true);
      }

      // رابط «كيف أزيد نقاطي؟» يفتح نافذة طرق زيادة النقاط فوق شاشة السحب.
      const detail = (
        event as CustomEvent<{
          points?: boolean;
        }> | undefined
      )?.detail;

      if (detail?.points) {
        setShowPointsModal(true);
      }
    }

    window.addEventListener(
      "masar:open-monthly-draw",
      handleOpenMonthlyDraw,
    );

    return () => {
      window.removeEventListener(
        "masar:open-monthly-draw",
        handleOpenMonthlyDraw,
      );
    };
  }, [draw?.phase]);

  /*
   * أثناء عرض نتيجة السحب السابق يكون الـ polling بطيئًا.
   * لذلك عندما يصبح موعد السحب القادم على بُعد أقل من دقيقة،
   * نضبط Timer ليوقظ الـ Overlay بالضبط عند الموعد.
   *
   * هذا يمنع أن تبدأ مرحلة countdown على السيرفر بينما
   * الواجهة ما زالت نائمة على نتيجة الشهر السابق.
   */
  useEffect(() => {
    if (
      !draw ||
      draw.phase !== "completed" ||
      !draw.nextDrawAt
    ) {
      return;
    }

    const target =
      new Date(
        draw.nextDrawAt,
      ).getTime();

    if (
      Number.isNaN(target)
    ) {
      return;
    }

    const diff =
      target - Date.now();

    if (diff <= 0) {
      void loadDraw();
      return;
    }

    /*
     * عندما يصبح الموعد داخل آخر دقيقة،
     * استيقظ بالضبط عند موعد السحب.
     * قبل ذلك يكفي الـ polling العادي.
     */
    if (diff > 65_000) {
      return;
    }

    const timer =
      window.setTimeout(
        () => {
          void loadDraw();
        },
        diff + 150,
      );

    return () => {
      window.clearTimeout(
        timer,
      );
    };
  }, [
    draw?.drawId,
    draw?.phase,
    draw?.nextDrawAt,
    loadDraw,
  ]);

  useEffect(() => {
    const countdownEndsAt =
      draw?.countdownEndsAt;

    if (
      draw?.phase !==
        "countdown" ||
      typeof countdownEndsAt !==
        "string" ||
      !countdownEndsAt
    ) {
      setRemaining(null);
      return;
    }

    const countdownEndTimestamp =
      new Date(
        countdownEndsAt,
      ).getTime();

    if (
      Number.isNaN(
        countdownEndTimestamp,
      )
    ) {
      setRemaining(null);
      return;
    }

    const totalSeconds =
      Math.max(
        1,
        Number(
          draw?.countdownSeconds ?? 10,
        ),
      );

    function update() {
      const diff =
        countdownEndTimestamp -
        (Date.now() +
          serverOffsetRef.current);

      // مهلة البدء (قبل العدّ الفعلي) تظهر كأول رقم (10) وليس أكبر منه.
      setRemaining(
        Math.min(
          totalSeconds,
          Math.max(
            0,
            Math.ceil(
              diff / 1000,
            ),
          ),
        ),
      );
    }

    update();

    const timer =
      window.setInterval(
        update,
        200,
      );

    return () => {
      window.clearInterval(
        timer,
      );
    };
  }, [
    draw?.drawId,
    draw?.phase,
    draw?.countdownEndsAt,
  ]);

  useEffect(() => {
    const nextDrawAt =
      draw?.nextDrawAt;

    if (
      typeof nextDrawAt !==
        "string" ||
      !nextDrawAt
    ) {
      setNextDrawRemaining({
        days: 0,
        hours: 0,
        minutes: 0,
      });
      return;
    }

    const target =
      new Date(
        nextDrawAt,
      ).getTime();

    if (
      Number.isNaN(target)
    ) {
      return;
    }

    function update() {
      const diff =
        Math.max(
          0,
          target - Date.now(),
        );

      const totalMinutes =
        Math.floor(
          diff / 60_000,
        );

      setNextDrawRemaining({
        days: Math.floor(
          totalMinutes /
            (24 * 60),
        ),
        hours: Math.floor(
          (totalMinutes %
            (24 * 60)) /
            60,
        ),
        minutes:
          totalMinutes % 60,
      });
    }

    update();

    const timer =
      window.setInterval(
        update,
        60_000,
      );

    return () => {
      window.clearInterval(
        timer,
      );
    };
  }, [
    draw?.nextDrawAt,
  ]);

  const weightedNames =
    useMemo(() => {
      if (!draw) {
        return [];
      }

      const names: string[] = [];

      for (
        const participant of
        draw.participants
      ) {
        const repetitions =
          Math.max(
            1,
            Math.min(
              100,
              participant.entriesCount,
            ),
          );

        for (
          let index = 0;
          index < repetitions;
          index += 1
        ) {
          names.push(
            participant.studentName,
          );
        }
      }

      return names;
    }, [draw]);

  /*
   * Real wheel animation while the server-side draw phase is "running".
   * تبدأ بسرعة ثم تتباطأ تدريجيًا كلما اقتربنا من نهاية زمن الدوران.
   */
  useEffect(() => {
    if (
      !draw ||
      draw.phase !== "running" ||
      !open ||
      weightedNames.length === 0
    ) {
      return;
    }

    setShowWinner(false);
    setSpinning(true);

    let cancelled = false;
    let timer: number | undefined;

    const startedAt = Date.now();

    const runningEndsAt =
      typeof draw.runningEndsAt === "string" &&
      draw.runningEndsAt
        ? new Date(
            draw.runningEndsAt,
          ).getTime()
        : startedAt + 10_000;

    const duration = Math.max(
      1_500,
      runningEndsAt - startedAt,
    );

    function step() {
      if (cancelled) return;

      const elapsed =
        Date.now() - startedAt;

      const progress =
        Math.min(
          1,
          elapsed / duration,
        );

      setSpinIndex((current) =>
        (current + 1) %
        weightedNames.length,
      );

      /*
       * أول 60% سريع جدًا، ثم يبدأ التباطؤ بشكل واضح.
       * قرب النهاية تصبح الخطوات أبطأ لتعطي إحساس توقف العجلة.
       */
      const delay =
        progress < 0.6
          ? 55
          : Math.round(
              55 +
                Math.pow(
                  (progress - 0.6) /
                    0.4,
                  2.4,
                ) *
                  330,
            );

      timer =
        window.setTimeout(
          step,
          delay,
        );
    }

    step();

    return () => {
      cancelled = true;

      if (timer) {
        window.clearTimeout(
          timer,
        );
      }
    };
  }, [
    draw?.drawId,
    draw?.phase,
    draw?.runningEndsAt,
    open,
    weightedNames,
  ]);

  /*
   * عند اكتمال السحب لا نقفز مباشرة إلى اسم الفائز.
   * نعمل مرحلة تباطؤ نهائية قصيرة، ثم نتوقف بدقة على الفائز.
   */
  useEffect(() => {
    if (
      !draw ||
      draw.phase !== "completed" ||
      !draw.winnerName ||
      !open ||
      weightedNames.length === 0
    ) {
      return;
    }

    const winnerIndex =
      Math.max(
        0,
        weightedNames.findIndex(
          (name) =>
            name === draw.winnerName,
        ),
      );

    const completedAt =
      draw.completedAt
        ? new Date(
            draw.completedAt,
          ).getTime()
        : 0;

    const fresh =
      completedAt > 0 &&
      Date.now() - completedAt < 30_000;

    /*
     * لو المستخدم فتح نتيجة قديمة يدويًا:
     * لا نعيد الحركة؛ نثبت الفائز فورًا.
     */
    if (!fresh) {
      setSpinning(false);
      setSpinIndex(winnerIndex);
      setShowWinner(true);
      return;
    }

    setShowWinner(false);
    setSpinning(true);

    let cancelled = false;
    let timer: number | undefined;

    /*
     * نكمل عدة لفات إضافية قبل الوصول للفائز،
     * حتى يبدو التوقف طبيعيًا وليس قفزة مباشرة.
     */
    const currentIndex =
      spinIndex %
      weightedNames.length;

    const forwardDistance =
      (winnerIndex -
        currentIndex +
        weightedNames.length) %
      weightedNames.length;

    const extraLoops = 2;

    const totalSteps =
      extraLoops *
        weightedNames.length +
      forwardDistance;

    let step = 0;

    function finalStep() {
      if (cancelled) return;

      step += 1;

      if (step >= totalSteps) {
        setSpinIndex(winnerIndex);
        setSpinning(false);

        timer =
          window.setTimeout(
            () => {
              if (!cancelled) {
                setShowWinner(true);
              }
            },
            550,
          );

        return;
      }

      setSpinIndex((current) =>
        (current + 1) %
        weightedNames.length,
      );

      const progress =
        step /
        Math.max(
          1,
          totalSteps,
        );

      /*
       * سرعة عالية أولًا، ثم تباطؤ تدريجي،
       * وآخر 20% تصبح الخطوات واضحة وبطيئة.
       */
      const delay =
        progress < 0.55
          ? 60
          : progress < 0.8
            ? Math.round(
                85 +
                  Math.pow(
                    (progress -
                      0.55) /
                      0.25,
                    1.7,
                  ) *
                    110,
              )
            : Math.round(
                190 +
                  Math.pow(
                    (progress -
                      0.8) /
                      0.2,
                    2.2,
                  ) *
                    330,
              );

      timer =
        window.setTimeout(
          finalStep,
          delay,
        );
    }

    finalStep();

    return () => {
      cancelled = true;

      if (timer) {
        window.clearTimeout(
          timer,
        );
      }
    };
  }, [
    draw?.drawId,
    draw?.phase,
    draw?.winnerName,
    draw?.completedAt,
    open,
    weightedNames,
  ]);

  const closeOnEscapeRef =
    useRef<() => void>(() => {});

  useEffect(() => {
    if (!open || showPointsModal) {
      return;
    }

    function handleKeyDown(
      event: KeyboardEvent,
    ) {
      if (event.key === "Escape") {
        closeOnEscapeRef.current();
      }
    }

    window.addEventListener(
      "keydown",
      handleKeyDown,
    );

    return () =>
      window.removeEventListener(
        "keydown",
        handleKeyDown,
      );
  }, [open, showPointsModal]);

  if (!draw) {
    return null;
  }

  const currentDraw = draw;

  /*
   * في آخر 10 أيام قبل السحب القادم (نهاية الشهر) وبعد إعلان الفائز:
   * نعرض جائزة الشهر القادم مع تشجيع لزيادة النقاط.
   */
  const msToNextDraw =
    new Date(currentDraw.nextDrawAt).getTime() - Date.now();

  const nextPrizeRaw =
    currentDraw.nextPrizeTitle?.trim() || "";

  const showNextPrize =
    currentDraw.phase === "completed" &&
    Boolean(nextPrizeRaw) &&
    Number.isFinite(msToNextDraw) &&
    msToNextDraw > 0 &&
    msToNextDraw <= 10 * 24 * 60 * 60 * 1000;

  const nextPrizeText = isEnglish
    ? currentDraw.nextPrizeTitleEn?.trim() ||
      translatePrizeTitleToEnglish(nextPrizeRaw)
    : nextPrizeRaw;

  closeOnEscapeRef.current =
    closeOverlay;

  function closeOverlay() {
    setOpen(false);

    if (
      currentDraw.phase ===
      "completed"
    ) {
      safeSetItem(
        resultSeenKey(
          currentDraw.drawId,
        ),
        "1",
      );
    } else {
      safeSetItem(
        liveDismissedKey(
          currentDraw.drawId,
        ),
        "1",
      );
    }
  }

  function reopenLiveDraw() {
    setOpen(true);

    try {
      window.localStorage.removeItem(
        liveDismissedKey(
          currentDraw.drawId,
        ),
      );
    } catch {
      // Ignore storage restrictions.
    }
  }

  const showLiveLauncher =
    !open &&
    currentDraw.phase !==
      "completed";

  const isCompleted =
    currentDraw.phase ===
    "completed";

  const showResultPanel =
    isCompleted &&
    showWinner;

  return (
    <>
      {showLiveLauncher ? (
        <button
          type="button"
          onClick={reopenLiveDraw}
          className="fixed bottom-5 left-5 z-[390] inline-flex items-center gap-2 rounded-full border border-[#F7B548]/50 bg-[#07152E] px-4 py-3 text-[11px] font-black text-white shadow-[0_16px_40px_rgba(7,21,46,0.28)] transition hover:-translate-y-0.5 hover:bg-[#0B2146]"
        >
          <RotateCcw
            size={16}
            className="text-[#F7B548]"
          />
          {isEnglish ? "View Draw" : "متابعة السحب"}
        </button>
      ) : null}

      {open ? (
        <div
          dir={isEnglish ? "ltr" : "rtl"}
          onClick={(event) => {
            if (
              event.target ===
              event.currentTarget
            ) {
              closeOverlay();
            }
          }}
          className="fixed inset-0 z-[400] flex items-center justify-center overflow-y-auto bg-[#020817]/75 p-3 backdrop-blur-sm animate-in fade-in duration-500 sm:p-4"
        >
          <div className="relative my-auto w-[94vw] animate-in fade-in zoom-in-95 slide-in-from-bottom-4 duration-500 max-w-[430px] overflow-hidden rounded-[20px] sm:w-[92vw] sm:max-w-[620px] lg:w-full lg:max-w-[1040px] lg:rounded-[30px] border border-[#F7B548]/35 bg-[#061127] shadow-[0_30px_90px_rgba(0,0,0,0.58)] sm:rounded-[26px] lg:my-0 lg:rounded-[30px]">
            <button
              type="button"
              onClick={closeOverlay}
              aria-label={isEnglish ? "Close monthly draw" : "إغلاق شاشة السحب"}
              className="absolute left-3 top-3 z-[90] flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-[#07152E]/80 text-white shadow-md transition hover:bg-[#07152E] sm:h-9 sm:w-9 lg:left-4 lg:top-4 lg:h-10 lg:w-10"
            >
              <X size={20} />
            </button>

            <div className="pointer-events-none absolute -right-32 -top-32 h-96 w-96 rounded-full bg-[#F7B548]/10 blur-3xl" />
            <div className="pointer-events-none absolute -bottom-32 -left-20 h-96 w-96 rounded-full bg-[#F7B548]/8 blur-3xl" />


            {/* Mobile layout */}
            <div className="lg:hidden">
              <section className="relative overflow-hidden bg-[#061127] px-2.5 pb-2.5 pt-3.5">
                <div className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-[#F7B548]/8 to-transparent" />

                <div className="relative z-10 flex items-center justify-center gap-2 pr-10">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F7B548] text-[#07152E] shadow-[0_0_20px_rgba(247,181,72,.18)]">
                    <Gift size={18} />
                  </span>

                  <div className="text-center">
                    <h2 className="text-[22px] font-black leading-none text-white">
                      {isEnglish ? "Monthly Draw" : "السحب الشهري"}
                    </h2>

                    <p className="mt-1 text-[11px] font-black text-[#F7B548]">
                      {currentDraw.phase === "countdown"
                        ? (isEnglish ? "Get ready... the draw starts now" : "استعدوا... السحب يبدأ الآن")
                        : spinning
                          ? (isEnglish ? "Selecting the winner" : "جاري اختيار الفائز")
                          : showResultPanel
                            ? (isEnglish ? "Winner selected" : "تم اختيار الفائز")
                            : (isEnglish ? "Drawing now..." : "جاري السحب الآن...")}
                    </p>
                  </div>
                </div>

                {currentDraw.phase === "countdown" ? (
                  <div className="mt-3">
                    <Countdown
                      locale={locale}
                      remaining={
                        remaining ??
                        currentDraw.countdownSeconds
                      }
                    />
                  </div>
                ) : (
                  <div className="mt-1">
                    <DrumReel
                      locale={locale}
                      names={weightedNames}
                      index={spinIndex}
                      spinning={spinning}
                      winnerName={
                        showResultPanel
                          ? currentDraw.winnerName
                          : null
                      }
                    />
                  </div>
                )}

                <p className="mt-1 text-center text-[11px] font-black text-white/80">
                  {isEnglish ? "✨ More points, more chances to win ✨" : "✨ كلما زادت نقاطك زادت فرصتك في الفوز ✨"}
                </p>
              </section>

              <aside className="relative bg-[#FFF6DF] px-2.5 py-2.5">
                <div className="pointer-events-none absolute inset-2 rounded-[18px] border border-[#E7B54E]/40" />

                <div className="relative z-10 space-y-2">
                  {showResultPanel ? (
                    <WinnerSummary
                      locale={locale}
                      name={
                        currentDraw.winnerName ??
                        (isEnglish ? "Masar Makers Winner" : "فائز Masar Makers")
                      }
                      monthKey={currentDraw.monthKey}
                    />
                  ) : (
                    <div className="rounded-[14px] border border-[#E7C36E] bg-white/85 px-3 py-2.5 text-center shadow-sm">
                      <p className="text-[11px] font-black text-[#C88712]">
                        {isEnglish ? "Waiting for the winner" : "بانتظار إعلان الفائز"}
                      </p>
                      <p className="mt-1 text-[11px] font-semibold leading-4 text-[#07152E]/60">
                        {isEnglish ? "Follow the draw to the end to see the winner." : "تابع السحب حتى النهاية لمعرفة اسم الفائز."}
                      </p>
                    </div>
                  )}

                  {currentDraw.prizeTitle ? (
                    <div className="rounded-[14px] border border-[#E5BE62] bg-white/90 px-3 py-2.5 shadow-sm">
                      <div className="flex items-center gap-2">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F7B548] text-[#07152E]">
                          <Gift size={18} />
                        </span>

                        <div className="min-w-0">
                          <p className="text-[11px] font-black text-[#C88712]">
                            {isEnglish ? "This Month's Prize" : "الجائزة لهذا الشهر"}
                          </p>
                          <p className="mt-0.5 line-clamp-2 text-[13px] font-black leading-5 text-[#07152E]">
                            {isEnglish ? currentDraw.prizeTitleEn?.trim() || translatePrizeTitleToEnglish(currentDraw.prizeTitle) : currentDraw.prizeTitle}
                          </p>
                        </div>
                      </div>

                      {currentDraw.prizeDescription ? (
                        <p className="mt-1.5 line-clamp-2 text-[11px] font-semibold leading-4 text-[#07152E]/60">
                          {isEnglish ? currentDraw.prizeDescriptionEn?.trim() || translatePrizeDescriptionToEnglish(currentDraw.prizeDescription) : currentDraw.prizeDescription}
                        </p>
                      ) : null}
                    </div>
                  ) : null}

                  <NextDrawCard
                    isEnglish={isEnglish}
                    title={showNextPrize ? nextPrizeText : ""}
                    remaining={nextDrawRemaining}
                    compact
                  />

                  {isGuest ? (
                    <JoinDrawCta
                      locale={locale}
                      onNavigate={closeOverlay}
                    />
                  ) : null}

                  <button
                    type="button"
                    onClick={() => setShowPointsModal(true)}
                    className={`flex h-10 w-full items-center justify-center rounded-xl text-[13px] font-black shadow-sm transition ${
                      isGuest
                        ? "border border-[#E5BE62] bg-white text-[#07152E] hover:bg-[#FFFDF8]"
                        : "bg-[#F7B548] text-[#07152E] hover:bg-[#ffc45d]"
                    }`}
                  >
                    {isEnglish ? "How do I earn points?" : "كيف أزيد نقاطي؟"}
                  </button>
                </div>
              </aside>
            </div>

            <div className="hidden min-h-[560px] lg:grid lg:grid-cols-[1.48fr_.92fr]">
              <section className="relative flex min-h-[560px] flex-col items-center justify-center overflow-hidden border-b border-white/10 bg-[#061127] px-5 py-6 lg:border-b-0 lg:border-l lg:px-7">
                <div className="pointer-events-none absolute inset-x-0 top-0 h-36 bg-gradient-to-b from-[#F7B548]/8 to-transparent" />

                <div className="relative z-10 flex items-center justify-center gap-3">
                  <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#F7B548] text-[#07152E] shadow-[0_0_24px_rgba(247,181,72,.18)]">
                    <Gift size={22} />
                  </span>

                  <div className="text-center">
                    <h2 className="text-[30px] font-black leading-none text-white">
                      {isEnglish ? "Monthly Draw" : "السحب الشهري"}
                    </h2>

                    <p className="mt-1.5 text-[14px] font-black text-[#F7B548]">
                      {currentDraw.phase ===
                      "countdown"
                        ? (isEnglish ? "Get ready... the draw starts now" : "استعدوا... السحب يبدأ الآن")
                        : spinning
                          ? (isEnglish ? "Selecting the winner" : "حان وقت الحظ... جاري اختيار الفائز")
                          : showResultPanel
                            ? (isEnglish ? "Winner selected" : "تم اختيار الفائز")
                            : (isEnglish ? "Drawing now..." : "جاري السحب الآن...")}
                    </p>
                  </div>
                </div>

                {currentDraw.phase ===
                "countdown" ? (
                  <div className="mt-10">
                    <Countdown
                      locale={locale}
                      remaining={
                        remaining ??
                        currentDraw.countdownSeconds
                      }
                    />
                  </div>
                ) : (
                  <div className="mt-3 w-full">
                    <DrumReel
                      locale={locale}
                    
                      names={
                        weightedNames
                      }
                      index={
                        spinIndex
                      }
                      spinning={
                        spinning
                      }
                      winnerName={
                        showResultPanel
                          ? currentDraw.winnerName
                          : null
                      }
                    />
                  </div>
                )}

                <p className="mt-3 text-center text-[14px] font-black text-white/90">
                  {isEnglish ? "✨ More points... more chances to win ✨" : "✨ كلما زادت نقاطك... زادت فرصتك في الفوز ✨"}
                </p>
              </section>

              <aside className="relative flex min-h-[560px] flex-col justify-center bg-[#FFF6DF] px-5 py-6 sm:px-6">
                <div className="pointer-events-none absolute inset-3 rounded-[24px] border border-[#E7B54E]/45" />

                <div className="relative z-10">
                  <div className="flex items-center gap-3">
                    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-[#E2A62F] bg-white text-[#C88712] shadow-sm">
                      <Trophy size={27} />
                    </span>

                    <div>
                      <p className="text-[12px] font-black text-[#07152E]/70">
                        {isEnglish ? "Rewards Draw" : "سحب مكافآت"}
                      </p>
                      <p className="mt-1 text-[22px] font-black text-[#07152E]">
                        {isEnglish ? "Monthly" : "الشهري"}{" "}
                        <span className="text-[#F7B548]">
                          Masar Makers
                        </span>
                      </p>
                    </div>
                  </div>

                  {showResultPanel ? (
                    <WinnerSummary
                      locale={locale}
                      name={
                        currentDraw.winnerName ??
                        (isEnglish ? "Masar Makers Winner" : "فائز Masar Makers")
                      }
                      monthKey={
                        currentDraw.monthKey
                      }
                    />
                  ) : (
                    <div className="mt-5 rounded-[18px] border border-[#E7C36E] bg-white/80 px-4 py-4 text-center shadow-sm">
                      <p className="text-[12px] font-black text-[#F7B548]">
                        {isEnglish ? "Waiting for the winner" : "بانتظار إعلان الفائز"}
                      </p>
                      <p className="mt-2 text-[12px] font-semibold leading-6 text-[#07152E]/65">
                        {isEnglish ? "Follow the draw to the end to see this month’s winner." : "تابع السحب حتى النهاية لمعرفة اسم الفائز لهذا الشهر."}
                      </p>
                    </div>
                  )}

                  {currentDraw.prizeTitle ? (
                    <div className="mt-4 rounded-[20px] border border-[#E5BE62] bg-white/85 px-4 py-4 shadow-sm">
                      <div className="flex items-center gap-3">
                        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#F7B548] text-[#07152E]">
                          <Gift size={24} />
                        </span>

                        <div>
                          <p className="text-[13px] font-black text-[#C88712]">
                            {isEnglish ? "This Month's Prize" : "الجائزة لهذا الشهر"}
                          </p>

                          <p className="mt-1 text-[18px] font-black leading-7 text-[#07152E]">
                            {isEnglish ? currentDraw.prizeTitleEn?.trim() || translatePrizeTitleToEnglish(currentDraw.prizeTitle) : currentDraw.prizeTitle}
                          </p>
                        </div>
                      </div>

                      {currentDraw.prizeDescription ? (
                        <p className="mt-2 text-[11px] font-semibold leading-6 text-[#07152E]/65">
                          {isEnglish ? currentDraw.prizeDescriptionEn?.trim() || translatePrizeDescriptionToEnglish(currentDraw.prizeDescription) : currentDraw.prizeDescription}
                        </p>
                      ) : null}
                    </div>
                  ) : null}

                  <NextDrawCard
                    isEnglish={isEnglish}
                    title={showNextPrize ? nextPrizeText : ""}
                    remaining={nextDrawRemaining}
                  />

                  <div className="mt-5 space-y-2.5">
                    {isGuest ? (
                      <JoinDrawCta
                        locale={locale}
                        onNavigate={closeOverlay}
                      />
                    ) : null}

                    <button
                      type="button"
                      onClick={() =>
                        setShowPointsModal(true)
                      }
                      className={`flex h-11 w-full items-center justify-center rounded-xl text-[14px] font-black shadow-sm transition hover:-translate-y-0.5 ${
                        isGuest
                          ? "border border-[#E5BE62] bg-white text-[#07152E] hover:bg-[#FFFDF8]"
                          : "bg-[#F7B548] text-[#07152E] hover:bg-[#ffc45d]"
                      }`}
                    >
                      {isEnglish ? "How do I earn points?" : "كيف أزيد نقاطي؟"}
                    </button>
                  </div>
                </div>
              </aside>
            </div>
          </div>
        </div>
      ) : null}

      {showPointsModal ? (
        <div
          dir={isEnglish ? "ltr" : "rtl"}
          className="fixed inset-0 z-[520] flex items-center justify-center bg-[#020817]/70 p-2 backdrop-blur-sm sm:p-4"
        >
          <div className="relative max-h-[88vh] w-[90vw] max-w-[360px] overflow-y-auto rounded-[18px] border border-[#F7B548]/55 bg-white shadow-[0_24px_70px_rgba(0,0,0,.42)] sm:max-h-[92vh] sm:w-full sm:max-w-[700px] sm:rounded-[26px] lg:max-w-[900px] lg:rounded-[30px]">
            <button
              type="button"
              onClick={() =>
                setShowPointsModal(false)
              }
              aria-label={isEnglish ? "Close ways to earn points" : "إغلاق طرق زيادة النقاط"}
              className="absolute left-2.5 top-2.5 z-30 flex h-7 w-7 items-center justify-center rounded-full border border-slate-200 bg-white text-[#07152E] shadow-sm transition hover:bg-slate-50 sm:left-4 sm:top-4 sm:h-9 sm:w-9 lg:left-5 lg:top-5 lg:h-10 lg:w-10"
            >
              <X size={18} />
            </button>

            <div className="border-b border-[#F7B548]/30 bg-gradient-to-l from-[#FFF6DF] via-white to-white px-3 py-3 sm:px-5 sm:py-4 lg:px-7 lg:py-5">
              <div className="flex items-center justify-center gap-2 sm:gap-3">
                <span className="h-px w-8 bg-[#F7B548] sm:w-14 lg:w-20" />

                <div className="text-center">
                  <p className="text-[16px] font-black text-[#07152E] sm:text-[20px] lg:text-[24px]">
                    {isEnglish ? "Ways to Earn Points" : "طرق زيادة النقاط"}
                  </p>

                  <p className="mx-auto mt-0.5 max-w-[250px] text-[8px] font-bold leading-4 text-slate-500 sm:mt-1 sm:max-w-none sm:text-[10px] lg:text-[11px]">
                    {isEnglish ? "Earn points from your journeys and platform activity to increase your monthly draw chances." : "اجمع النقاط من رحلاتك وتفاعلك على المنصة لزيادة فرصك في السحب الشهري"}
                  </p>
                </div>

                <span className="h-px w-8 bg-[#F7B548] sm:w-14 lg:w-20" />
              </div>
            </div>

            <div className="space-y-3 p-3 sm:space-y-4 sm:p-5 lg:space-y-5 lg:p-7">
              <PointsSection
                title={isEnglish ? "Journeys & Types" : "الرحلات وأنواعها"}
                icon={<BookOpen size={19} />}
              >
                <PointsRule
                  locale={locale}
                  points="+50"
                  title={isEnglish ? "Join a Journey" : "الاشتراك في رحلة"}
                  icon={<BookOpen size={18} />}
                />

                <PointsRule
                  locale={locale}
                  points="+20"
                  title={isEnglish ? "Complete a Journey" : "إكمال رحلة"}
                  icon={<CheckCircle2 size={18} />}
                />

                <PointsRule
                  locale={locale}
                  points="+10"
                  title={isEnglish ? "Join a One-Day Journey" : "الاشتراك في رحلة اليوم الواحد"}
                  icon={<Plane size={18} />}
                />

                <PointsRule
                  locale={locale}
                  points="+5"
                  title={isEnglish ? "Watch a Free Journey" : "مشاهدة رحلة مجانية"}
                  icon={<PlayCircle size={18} />}
                />
              </PointsSection>

              <div className="border-t border-dashed border-[#F7B548]/45" />

              <PointsSection
                title={isEnglish ? "Engagement & Participation" : "التفاعل والمشاركة"}
                icon={<UserPlus size={19} />}
              >
                <PointsRule
                  locale={locale}
                  points="+20"
                  title={isEnglish ? "Complete a Survey" : "إكمال التقييم"}
                  icon={<ClipboardCheck size={18} />}
                />

                <PointsRule
                  locale={locale}
                  points="+50"
                  title={isEnglish ? "Upload a Project" : "رفع مشروع"}
                  icon={<FileUp size={18} />}
                />

                <PointsRule
                  locale={locale}
                  points="+20"
                  title={isEnglish ? "Featured Project" : "مشروع مميز"}
                  icon={<Star size={18} />}
                />

                <PointsRule
                  locale={locale}
                  points="+50"
                  title={isEnglish ? "Refer a Friend" : "دعوة صديق"}
                  icon={<UserPlus size={18} />}
                />
              </PointsSection>

              <div className="rounded-xl border border-[#F7B548]/40 bg-[#FFF8E8] px-2.5 py-2 text-center sm:rounded-2xl sm:px-4 sm:py-3 lg:px-5 lg:py-4">
                <p className="text-[11px] font-black text-[#C88712] sm:text-[12px] lg:text-[14px]">
                  {isEnglish ? "Every 100 points = 1 extra monthly draw entry" : "كل 100 نقطة = فرصة إضافية في السحب الشهري"}
                </p>

                <p className="mt-0.5 text-[7.5px] font-bold text-slate-500 sm:mt-1 sm:text-[11px] lg:text-[10px]">
                  {isEnglish ? "More points mean more chances to win" : "كلما زادت نقاطك زادت فرصك في الفوز"}
                </p>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}

/** جائزة الشهر القادم + الوقت المتبقي للسحب القادم في بطاقة واحدة بلون داكن يلفت الانتباه. */
function NextDrawCard({
  isEnglish,
  title,
  remaining,
  compact = false,
}: {
  isEnglish: boolean;
  title: string;
  remaining: { days: number; hours: number; minutes: number };
  compact?: boolean;
}) {
  const units = [
    { value: remaining.days, label: isEnglish ? "Day" : "يوم" },
    { value: remaining.hours, label: isEnglish ? "Hour" : "ساعة" },
    { value: remaining.minutes, label: isEnglish ? "Min" : "دقيقة" },
  ];

  return (
    <div
      className={`relative overflow-hidden border border-[#F7B548]/60 bg-gradient-to-br from-[#0B1E45] via-[#07152E] to-[#12285A] shadow-[0_10px_26px_rgba(7,21,46,0.35)] ${
        compact ? "rounded-[14px] px-3 py-3" : "mt-4 rounded-[20px] px-4 py-5"
      }`}
    >
      <div className="pointer-events-none absolute -top-10 left-1/2 h-24 w-40 -translate-x-1/2 rounded-full bg-[#F7B548]/20 blur-2xl" />

      {title ? (
        <div className="relative text-center">
          <p className={`inline-flex items-center gap-1.5 font-black text-[#F7B548] ${compact ? "text-[11px]" : "text-[13px]"}`}>
            <Sparkles size={compact ? 12 : 14} />
            {isEnglish ? "Next month's prize" : "جائزة الشهر القادم"}
          </p>
          <p className={`mt-1 font-black text-white ${compact ? "line-clamp-2 text-[14px] leading-5" : "text-[19px] leading-7"}`}>
            {title}
          </p>
          <p className={`mt-1 font-bold text-white/65 ${compact ? "text-[10.5px] leading-4" : "text-[12px] leading-5"}`}>
            {isEnglish
              ? "Earn more points now to increase your chances!"
              : "اجمع نقاطًا أكثر الآن لتزيد فرصك في السحب القادم!"}
          </p>
        </div>
      ) : null}

      <div className={`relative flex items-center justify-center gap-1.5 ${title ? (compact ? "mt-2.5" : "mt-4") : ""}`}>
        <CalendarClock size={compact ? 13 : 16} className="text-[#F7B548]" />
        <p className={`font-black text-white/90 ${compact ? "text-[11px]" : "text-[14px]"}`}>
          {isEnglish ? "Next draw in" : "السحب القادم بعد"}
        </p>
      </div>

      <div className={`relative grid grid-cols-3 ${compact ? "mt-1.5 gap-1.5" : "mt-2.5 gap-2"}`}>
        {units.map((unit) => (
          <div
            key={unit.label}
            className={`rounded-xl border border-[#F7B548]/45 bg-white/10 text-center backdrop-blur-sm ${compact ? "px-1 py-1.5" : "px-2 py-2.5"}`}
          >
            <p className={`font-black leading-none text-[#F7B548] ${compact ? "text-[18px]" : "text-[24px]"}`}>
              {String(unit.value).padStart(2, "0")}
            </p>
            <p className={`mt-1 font-black text-white/80 ${compact ? "text-[10.5px]" : "text-[12px]"}`}>{unit.label}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

function translatePrizeTitleToEnglish(value: string): string {
  const normalized = value.trim();
  const translations: Record<string, string> = {
    "رحلة يوم واحد مجانية من اختيار الفائز": "Free One-Day Journey",
    "رحلة مجانية من اختيار الفائز": "Free Journey",
  };
  return translations[normalized] ?? normalized;
}

function translatePrizeDescriptionToEnglish(value: string): string {
  const normalized = value.trim();
  const translations: Record<string, string> = {
    "الفائز يختار رحلة واحدة من رحلات اليوم الواحد المتاحة على منصة Masar Makers.":
      "The winner chooses one available One-Day Journey on Masar Makers.",
  };
  return translations[normalized] ?? normalized;
}

function Countdown({
  remaining,
  locale,
}: {
  remaining: number;
  locale: Locale;
}) {
  return (
    <div className="text-center">
      <div className="mx-auto flex h-28 w-28 items-center justify-center rounded-full sm:h-36 sm:w-36 lg:h-48 lg:w-48 border border-[#F7B548]/45 bg-white/[0.04] shadow-[inset_0_0_55px_rgba(247,181,72,0.09),0_0_50px_rgba(247,181,72,.10)]">
        <span
          key={remaining}
          className="animate-pulse text-5xl font-black text-white sm:text-6xl lg:text-8xl"
        >
          {Math.max(
            0,
            remaining,
          )}
        </span>
      </div>

      <p className="mt-6 text-[14px] font-bold text-white/60">
        {locale === "en" ? "Every extra entry increases your chance to win" : "كل فرصة إضافية تزيد احتمالية الفوز"}
      </p>
    </div>
  );
}

function DrumReel({
  names,
  index,
  spinning,
  winnerName,
  locale,
}: {
  names: string[];
  index: number;
  spinning: boolean;
  winnerName: string | null;
  locale: Locale;
}) {
  const fallback =
    names.length > 0
      ? names
      : ["Masar Makers"];

  const offsets = [-4, -3, -2, -1, 0, 1, 2, 3, 4];

  function getName(offset: number) {
    if (
      offset === 0 &&
      winnerName
    ) {
      return winnerName;
    }

    const position =
      (index +
        offset +
        fallback.length) %
      fallback.length;

    return fallback[position];
  }

  return (
    <div className="mx-auto w-full max-w-[680px]">
      <div className="relative mx-auto h-[205px] w-full max-w-[350px] sm:h-[275px] sm:max-w-[465px] lg:h-[385px] lg:max-w-[640px]">

        {/* صورة جسم العجلة فقط */}
        <img
          src="/images/monthly-draw/draw-wheel.png"
          alt="Masar Makers Monthly Draw Wheel"
          draggable={false}
          className="pointer-events-none absolute inset-0 z-10 h-full w-full select-none object-contain"
        />

        {/* منطقة الأسماء داخل قلب العجلة */}
        <div
          className="
            absolute
            left-[16.5%]
            right-[20.5%]
            top-[48.5%]
            z-30
            -translate-y-1/2
            overflow-hidden
          "
          style={{
            height: "clamp(148px, 38vw, 278px)",
            perspective: "850px",
          }}
        >
          <div className="absolute inset-x-0 top-1/2 -translate-y-1/2">
            {offsets.map((offset) => {
              const distance =
                Math.abs(offset);

              const isWinner =
                offset === 0;

              const opacity =
                isWinner
                  ? 1
                  : distance === 1
                    ? 0.34
                    : distance === 2
                      ? 0.18
                      : distance === 3
                        ? 0.09
                        : 0.035;

              const scale =
                isWinner
                  ? 1
                  : distance === 1
                    ? 0.95
                    : distance === 2
                      ? 0.88
                      : 0.80;

              const rotateX =
                offset < 0
                  ? Math.min(
                      distance * 6,
                      22,
                    )
                  : -Math.min(
                      distance * 6,
                      22,
                    );

              return (
                <div
                  key={offset}
                  className="
                    flex
                    h-[29px]
                    sm:h-[36px]
                    lg:h-[44px]
                    items-center
                    justify-center
                    border-b
                    border-white/[0.07]
                    px-3
                    transition-all
                    duration-100
                  "
                  style={{
                    opacity,
                    transform: `
                      perspective(700px)
                      rotateX(${rotateX}deg)
                      scale(${scale})
                    `,
                  }}
                >
                  <span
                    className={`
                      max-w-[94%]
                      truncate
                      text-center
                      font-black
                      text-white
                      ${
                        isWinner
                          ? "text-[17px] sm:text-[23px] lg:text-[30px] drop-shadow-[0_0_10px_rgba(255,255,255,.45)]"
                          : distance === 1
                            ? "text-[12px] sm:text-[16px] lg:text-[21px]"
                            : distance === 2
                              ? "text-[10px] sm:text-[14px] lg:text-[18px]"
                              : "text-[11px] sm:text-[12px] lg:text-[16px]"
                      }
                    `}
                  >
                    {getName(offset)}
                  </span>
                </div>
              );
            })}
          </div>

          {/* تلاشي أعلى وأسفل الأسماء */}
          <div className="pointer-events-none absolute inset-x-0 top-0 z-40 h-[44px] sm:h-[60px] lg:h-[78px] bg-gradient-to-b from-[#07152E]/95 via-[#07152E]/70 to-transparent" />

          <div className="pointer-events-none absolute inset-x-0 bottom-0 z-40 h-[44px] sm:h-[60px] lg:h-[78px] bg-gradient-to-t from-[#07152E]/95 via-[#07152E]/70 to-transparent" />
        </div>

        {/* إطار الفائز نضيفه بالكود وليس داخل الصورة */}
        <div
          className={`
            pointer-events-none
            absolute
            left-[15.2%]
            right-[22.5%]
            top-[48.5%]
            z-50
            h-[34px]
            sm:h-[42px]
            lg:h-[50px]
            -translate-y-1/2
            rounded-[9px]
            border-2
            border-[#F7B548]
            bg-[#061127]/16
            transition-all
            duration-500
            ${
              winnerName
                ? "shadow-[0_0_34px_rgba(247,181,72,.72),inset_0_0_20px_rgba(247,181,72,.14)]"
                : "shadow-[0_0_24px_rgba(247,181,72,.38),inset_0_0_14px_rgba(247,181,72,.08)]"
            }
          `}
        />

        {/* لمعان خفيف على الاسم الفائز */}
        <div
          className="
            pointer-events-none
            absolute
            left-[14.5%]
            right-[22.5%]
            top-[48.5%]
            z-[45]
            h-[58px]
            -translate-y-1/2
            rounded-xl
            bg-gradient-to-r
            from-transparent
           
            to-transparent
          "
        />
      </div>

      <p className="mt-0 text-center text-[11px] font-black text-white sm:mt-0.5 sm:text-[12px] lg:text-[14px]">
        {spinning
          ? (locale === "en" ? "Selecting the winner..." : "جاري اختيار الفائز...")
          : winnerName
            ? (locale === "en" ? "Winner selected" : "تم اختيار الفائز")
            : (locale === "en" ? "Winner coming up..." : "لحظات ويظهر الفائز")}
      </p>
    </div>
  );
}

function PointsSection({
  title,
  icon,
  children,
}: {
  title: string;
  icon: ReactNode;
  children: ReactNode;
}) {
  return (
    <section>
      <div className="mb-1.5 flex items-center gap-1.5 text-[#C88712] sm:mb-2.5 sm:gap-2 lg:mb-3">
        <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#FFF5DD] sm:h-9 sm:w-9 sm:rounded-xl lg:h-10 lg:w-10">
          {icon}
        </span>

        <h4 className="text-[11px] font-black text-[#07152E] sm:text-[13px] lg:text-[15px]">
          {title}
        </h4>
      </div>

      <div className="grid grid-cols-2 gap-1.5 sm:gap-2.5 lg:grid-cols-4 lg:gap-3">
        {children}
      </div>
    </section>
  );
}

function PointsRule({
  points,
  title,
  icon,
  locale,
}: {
  points: string;
  title: string;
  icon: ReactNode;
  locale: Locale;
}) {
  return (
    <div className="flex min-h-[54px] items-center gap-1.5 rounded-xl border border-[#E9C673] bg-white px-2 py-1.5 shadow-[0_5px_14px_rgba(7,21,46,.04)] sm:min-h-[68px] sm:gap-2.5 sm:rounded-2xl sm:px-3 sm:py-2.5 lg:min-h-[82px] lg:gap-3 lg:px-4 lg:py-3">
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#FFF5DD] text-[#C88712] sm:h-9 sm:w-9 sm:rounded-xl lg:h-10 lg:w-10">
        {icon}
      </span>

      <div className="min-w-0">
        <p className="text-[8px] font-black leading-3.5 text-[#07152E] sm:text-[10px] sm:leading-4 lg:text-[12px] lg:leading-5">
          {title}
        </p>

        <p className="mt-0.5 text-[8px] font-black text-[#C88712] sm:text-[10px] lg:mt-1 lg:text-[12px]">
          {points} {locale === "en" ? "pts" : "نقطة"}
        </p>
      </div>
    </div>
  );
}

function WinnerSummary({
  name,
  monthKey,
  locale,
}: {
  name: string;
  monthKey: string;
  locale: Locale;
}) {
  const [year, month] =
    monthKey.split("-");

  const monthLabel =
    year && month
      ? new Intl.DateTimeFormat(
          locale === "en" ? "en-US" : "ar-SA",
          {
            month: "long",
            year: "numeric",
            timeZone:
              "Asia/Riyadh",
          },
        ).format(
          new Date(
            `${year}-${month}-01T12:00:00+03:00`,
          ),
        )
      : monthKey;

  return (
    <div className="mt-0 rounded-[14px] border border-[#E5BE62] bg-white/90 px-3 py-2.5 text-center shadow-sm sm:rounded-[18px] lg:mt-5 lg:rounded-[20px] lg:px-4 lg:py-4">
      <div className="flex items-center justify-center gap-2 text-[#F7B548]">
        <Sparkles size={15} />
        <p className="text-[15px] font-black">
          {locale === "en" ? `Winner — ${monthLabel}` : `الفائز في سحب ${monthLabel}`}
        </p>
        <Sparkles size={15} />
      </div>

      <h3 className="mt-1 text-[22px] font-black leading-tight text-[#07152E] sm:text-[26px] lg:mt-2 lg:text-[30px]">
        {name}
      </h3>
    </div>
  );
}

function JoinDrawCta({
  locale,
  onNavigate,
}: {
  locale: Locale;
  onNavigate: () => void;
}) {
  const isEnglish = locale === "en";

  return (
    <Link
      href="/register"
      onClick={onNavigate}
      className="group flex w-full items-center justify-center gap-2 rounded-xl bg-[#07152E] px-3 py-2.5 text-center text-white shadow-[0_10px_24px_rgba(7,21,46,.22)] transition hover:-translate-y-0.5 hover:bg-[#0B2146]"
    >
      <UserPlus
        size={18}
        className="shrink-0 text-[#F7B548]"
      />

      <span className="leading-tight">
        <span className="block text-[14px] font-black">
          {isEnglish
            ? "Join free & enter the next draw"
            : "سجّل مجانًا وادخل السحب القادم"}
        </span>
        <span className="block text-[11px] font-semibold text-white/65">
          {isEnglish
            ? "Every journey you join adds points to your chances"
            : "كل رحلة تشترك بها تزيد نقاطك وفرصتك في الفوز"}
        </span>
      </span>
    </Link>
  );
}

function TimeBox({
  value,
  label,
}: {
  value: number;
  label: string;
}) {
  return (
    <div className="rounded-xl border border-[#E6C575] bg-white px-1 py-1.5 text-center shadow-sm sm:px-2 sm:py-2 lg:py-2.5">
      <p className="text-[18px] font-black leading-none text-[#07152E] sm:text-[21px] lg:text-[24px]">
        {String(value).padStart(
          2,
          "0",
        )}
      </p>

      <p className="mt-1 text-[11px] font-black text-[#C88712] sm:text-[12px] lg:mt-2 lg:text-[14px]">
        {label}
      </p>
    </div>
  );
}