/*
 * رسالة واتساب طلب الاشتراك (نفس نص زرار الاشتراك في صفحة الكورس)،
 * بنستخدمها كمان في تذكيرات «أكمل اشتراكك» (منى 25/12/2026).
 */

const JOURNEY_LABELS: Record<string, string> = {
  fundamental: "رحلة الأساسيات",
  fundamentals: "رحلة الأساسيات",
  advanced: "الرحلة المتقدمة",
  integrated: "رحلة الاحتراف المتكاملة",
  professional: "رحلة الاحتراف",
  career_path: "رحلة الاحتراف المتكاملة",
  workshop: "رحلة اليوم الواحد",
  free: "رحلة مجانية",
};

export function journeyLabelAr(journeyType: string | null | undefined) {
  const key = String(journeyType ?? "").toLowerCase();
  return JOURNEY_LABELS[key] || key || "رحلة الاحتراف";
}

export function enrollmentRequestNumber(enrollmentId: string) {
  return `MM-${enrollmentId.slice(0, 8).toUpperCase()}`;
}

export function buildEnrollmentWhatsappUrl(input: {
  number: string;
  enrollmentId: string;
  studentName: string;
  studentEmail: string;
  studentCountry?: string | null;
  courseTitle: string;
  journeyType: string | null;
  itemTitle?: string | null;
}): string | null {
  const number = input.number.replace(/[^\d]/g, "");
  if (!number) return null;

  const message = [
    "السلام عليكم،",
    "",
    "أرغب في الاشتراك في منصة Masar Makers.",
    "",
    `👤 الاسم: ${input.studentName}`,
    `📧 البريد الإلكتروني: ${input.studentEmail}`,
    `🌍 الدولة: ${input.studentCountry || "غير مضافة"}`,
    `📚 الكورس: ${input.courseTitle}`,
    `🛣️ الرحلة: ${journeyLabelAr(input.journeyType)}`,
    input.itemTitle ? `📌 العنصر: ${input.itemTitle}` : "",
    `🔖 رقم الطلب: ${enrollmentRequestNumber(input.enrollmentId)}`,
    "",
    "تم إرسال طلب الاشتراك من المنصة، وأرغب في استكمال إجراءات الدفع.",
  ]
    .filter(Boolean)
    .join("\n");

  return `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
}
