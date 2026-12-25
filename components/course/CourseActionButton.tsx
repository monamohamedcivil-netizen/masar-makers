"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import {
  requestEnrollment,
  startFreeJourney,
  type EnrollmentStatus,
} from "@/lib/actions/enroll";

interface Props {
    courseId: string;

     label?: string;

    mode?: "enrollment" | "free";

    stationId?: string;

    journeyType?: string;

    enrollmentStatus?: EnrollmentStatus | null;

    actionKey?: string;

    actionTitle?: string;

    itemTitle?: string;
    link?: string | null;
    redirectTo?: string | null;
}

function normalizeWhatsappNumber(number: string) {
  return number.replace(/[^0-9]/g, "");
}

function formatMoney(amount: number, currency: string) {
  const unit =
    currency.toUpperCase() === "SAR" ? "ريال" : currency.toUpperCase() === "USD" ? "دولار" : "جنيه";
  return `${new Intl.NumberFormat("en-US").format(amount)} ${unit}`;
}

function getJourneyLabel(journeyType: string) {
  const labels: Record<string, string> = {
    fundamental: "رحلة الأساسيات",
    fundamentals: "رحلة الأساسيات",
    advanced: "الرحلة المتقدمة",
    integrated: "رحلة الاحتراف المتكاملة",
    professional: "رحلة الاحتراف",
    career_path: "رحلة الاحتراف المتكاملة",
    workshop: "رحلة اليوم الواحد",
    free: "رحلة مجانية",
  };

  return labels[journeyType.toLowerCase()] || journeyType;
}

export default function CourseActionButton({
    courseId,

       label = "اشترك الآن",

    mode = "enrollment",

    stationId,

    journeyType = "career_path",

    enrollmentStatus,

    actionKey,

    actionTitle,

    itemTitle,
    link,
    redirectTo,
}: Props) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [currentStatus, setCurrentStatus] = useState<
    EnrollmentStatus | null | undefined
  >(enrollmentStatus);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  useEffect(() => {
    setCurrentStatus(enrollmentStatus);
  }, [enrollmentStatus]);

  const handleEnrollment = () => {
    setErrorMessage("");
    setSuccessMessage("");

    const isReactivationRequest =
      currentStatus === "suspended";
    // الطلب متسجل قبل كده: الضغط تاني بيفتح رسالة الواتساب من غير طلب جديد (منى 25/12/2026).
    const isRepeatRequest = currentStatus === "pending";

    /*
     * Paid enrollment and reactivation requests go straight to a ready
     * WhatsApp message (no website chat — Mona 16/12/2026). The tab is opened
     * now, inside the click, so the browser does not block it as a popup.
     */
    const whatsappWindow =
      mode === "enrollment" ? window.open("", "_blank") : null;

    startTransition(async () => {
      const result =
  mode === "free"
    ? await startFreeJourney(
        courseId,
        actionKey ?? "",
        actionTitle ?? itemTitle,
      )
    : await requestEnrollment(
        courseId,
        journeyType,
        actionKey ?? "",
        actionTitle ?? itemTitle,
      );

      if (!result.success) {
        whatsappWindow?.close();

        if (result.message === "LOGIN_REQUIRED") {
          const nextPath = `${window.location.pathname}${window.location.search}`;
          router.push(`/login?next=${encodeURIComponent(nextPath)}`);
          return;
        }

        setErrorMessage(result.message || "تعذر إرسال طلب الاشتراك.");
        return;
      }

      const nextStatus = result.enrollment?.status ?? "pending";
      if (mode === "free") {
        setCurrentStatus("active");
        setSuccessMessage(
          "تمت إضافة الرحلة المجانية إلى رحلاتي.",
        );
        whatsappWindow?.close();

        if (redirectTo?.trim()) {
          router.push(redirectTo);
          return;
        }

        const startUrl = link?.trim();

        if (startUrl) {
          window.open(
            startUrl,
            "_blank",
            "noopener,noreferrer",
          );
          return;
        }

        router.refresh();
        return;
      }
      setCurrentStatus(nextStatus);

      if (nextStatus === "active" || nextStatus === "completed") {
        whatsappWindow?.close();
        setSuccessMessage("اشتراكك مفعّل بالفعل.");
        router.refresh();
        return;
      }

      setSuccessMessage(
        isReactivationRequest
          ? "سيتم فتح واتساب لاستكمال الدفع وإعادة تفعيل الكورس."
          : isRepeatRequest
            ? "سيتم فتح واتساب لإتمام الاشتراك."
            : "تم تسجيل طلبك بنجاح، وسيتم فتح واتساب لاستكمال إجراءات التسجيل والدفع."
      );

      const whatsapp = result.whatsapp;

      if (whatsapp?.number) {
        const message = [
          "السلام عليكم،",
          "",
          isReactivationRequest
            ? "أرغب في إعادة تفعيل اشتراكي الموقوف في منصة Masar Makers."
            : "أرغب في الاشتراك في منصة Masar Makers.",
          "",
          `👤 الاسم: ${whatsapp.studentName}`,
          `📧 البريد الإلكتروني: ${whatsapp.studentEmail}`,
          `🌍 الدولة: ${whatsapp.studentCountry || "غير مضافة"}`,
          `📚 الكورس: ${whatsapp.courseTitle}`,
          `🛣️ الرحلة: ${getJourneyLabel(whatsapp.journeyType)}`,
          itemTitle ? `📌 العنصر: ${itemTitle}` : "",
          `🔖 ${isReactivationRequest ? "رقم الاشتراك" : "رقم الطلب"}: ${whatsapp.requestNumber}`,
          stationId ? `📍 رقم المسار: ${stationId}` : "",
          isReactivationRequest && whatsapp.lateDue
            ? `💰 المبلغ المطلوب للسداد: ${formatMoney(whatsapp.lateDue.amount, whatsapp.lateDue.currency)}${
                whatsapp.lateDue.sentOn ? ` (حسب آخر إنذار بتاريخ ${whatsapp.lateDue.sentOn})` : ""
              }`
            : "",
          "",
          isReactivationRequest
            ? "أرغب في سداد المستحق وإعادة تفعيل الكورس."
            : "تم إرسال طلب الاشتراك من المنصة، وأرغب في استكمال إجراءات الدفع.",
        ]
          .filter(Boolean)
          .join("\n");

        const whatsappUrl = `https://wa.me/${normalizeWhatsappNumber(
          whatsapp.number,
        )}?text=${encodeURIComponent(message)}`;

        if (whatsappWindow && !whatsappWindow.closed) {
          whatsappWindow.location.href = whatsappUrl;
        } else {
          window.open(whatsappUrl, "_blank", "noopener,noreferrer");
        }
      } else {
        whatsappWindow?.close();
        setSuccessMessage(
          "تم تسجيل طلبك بنجاح. سيظهر الطلب لدى الإدارة لتفعيله.",
        );
      }

      router.refresh();
    });
  };

  if (currentStatus === "active") {
    const startUrl = link?.trim();

    if (redirectTo?.trim()) {
      return (
        <button
          type="button"
          onClick={() =>
            router.push(redirectTo)
          }
          className="h-9 w-full rounded-full border border-[#F7B548] bg-[#17345F] px-4 text-[10px] font-black text-white shadow-[0_6px_16px_rgba(7,21,46,0.18)] transition hover:bg-[#F7B548] hover:text-[#07152E]"
        >
          {mode === "free"
            ? label || "شاهد الآن"
            : "ابدأ الرحلة"}
        </button>
      );
    }

    if (mode === "free" && startUrl) {
      return (
        <a
          href={startUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="flex h-9 w-full items-center justify-center rounded-full bg-[#07152E] px-4 text-[10px] font-black text-[#F7B548] shadow-[0_6px_16px_rgba(7,21,46,0.12)] transition hover:bg-[#F7B548] hover:text-[#07152E]"
        >
          استكمل الرحلة
        </a>
      );
    }

    return (
      <button
        type="button"
        className="h-9 w-full rounded-full border border-[#F7B548] bg-[#17345F] px-4 text-[10px] font-black text-white shadow-[0_6px_16px_rgba(7,21,46,0.18)] transition hover:bg-[#F7B548] hover:text-[#07152E]"
      >
        ابدأ الرحلة
      </button>
    );
  }

  if (currentStatus === "completed") {
    if (redirectTo?.trim()) {
      return (
        <button
          type="button"
          onClick={() =>
            router.push(redirectTo)
          }
          className="h-9 w-full rounded-full bg-emerald-600 px-3 text-[10px] font-black text-white transition hover:bg-emerald-700"
        >
          شاهد مرة أخرى
        </button>
      );
    }

    return (
      <button
        type="button"
        disabled
        className="h-9 w-full cursor-default rounded-full bg-emerald-600 px-3 text-[10px] font-black text-white"
      >
        الرحلة مكتملة
      </button>
    );
  }

  /*
   * طلب متسجل ولسه ما اتفعّلش: الزرار بيفضل شغال «إتمام الاشتراك» ويفتح رسالة الواتساب تاني،
   * علشان لو الطالب فتح الواتساب وما بعتش الرسالة يقدر يرجع يكمّل (منى 25/12/2026).
   */
  if (currentStatus === "pending") {
    return (
      <div className="w-full">
        <button
          type="button"
          onClick={mode === "enrollment" ? handleEnrollment : undefined}
          disabled={mode !== "enrollment" || isPending}
          className="h-9 w-full rounded-full bg-[#F7B548] px-4 text-[10px] font-black text-[#07152E] shadow-[0_5px_14px_rgba(247,181,72,0.18)] transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isPending ? "جاري فتح واتساب..." : "إتمام الاشتراك"}
        </button>

        {successMessage ? (
          <p className="mt-2 text-center text-xs font-bold leading-5 text-emerald-700">
            {successMessage}
          </p>
        ) : errorMessage ? (
          <p className="mt-2 text-center text-xs font-bold leading-5 text-red-600">
            {errorMessage}
          </p>
        ) : (
          <p className="mt-2 text-center text-[11px] font-bold leading-5 text-slate-500">
            تواصل معنا على الواتساب لإتمام الاشتراك
          </p>
        )}
      </div>
    );
  }

  if (currentStatus === "rejected") {
    return (
      <button
        type="button"
        onClick={handleEnrollment}
        disabled={isPending}
        className="h-9 w-full rounded-full bg-[#F7B548] px-4 text-[10px] font-black text-[#07152E] shadow-[0_5px_14px_rgba(247,181,72,0.18)] transition hover:brightness-105 disabled:cursor-wait disabled:opacity-60"
      >
        {isPending ? "جارٍ إعادة إرسال الطلب..." : "أعد إرسال طلب الاشتراك"}
      </button>
    );
  }

  if (currentStatus === "suspended") {
    return (
      <div className="w-full">
        <button
          type="button"
          onClick={handleEnrollment}
          disabled={isPending}
          className="h-9 w-full rounded-full bg-[#F7B548] px-4 text-[10px] font-black text-[#07152E] shadow-[0_5px_14px_rgba(247,181,72,0.18)] transition hover:brightness-105 disabled:cursor-wait disabled:opacity-60"
        >
          {isPending
            ? "جارٍ إرسال طلب إعادة التفعيل..."
            : "طلب إعادة تفعيل الاشتراك"}
        </button>

        {errorMessage && (
          <p className="mt-2 text-center text-xs font-bold leading-5 text-red-600">
            {errorMessage}
          </p>
        )}
      </div>
    );
  }

  if (currentStatus === "expired") {
    return (
      <button
        type="button"
        disabled
        className="h-9 w-full cursor-not-allowed rounded-full bg-slate-600 px-3 text-[10px] font-black text-white"
      >
        انتهى الاشتراك
      </button>
    );
  }

  return (
    <div className="w-full">
      <button
        type="button"
        disabled={isPending}
        onClick={handleEnrollment}
        className="h-9 w-full rounded-full bg-[#F7B548] px-4 text-[10px] font-black text-[#07152E] shadow-[0_5px_14px_rgba(247,181,72,0.18)] transition hover:brightness-105 disabled:cursor-wait disabled:opacity-60"
      >
       {isPending ? "جارٍ إرسال الطلب..." : label}
      </button>

      {errorMessage && (
        <p className="mt-2 text-center text-xs font-bold leading-5 text-red-600">
          {errorMessage}
        </p>
      )}

      {successMessage && (
        <p className="mt-2 text-center text-xs font-bold leading-5 text-emerald-700">
          {successMessage}
        </p>
      )}
    </div>
  );
}