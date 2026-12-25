/*
 * رسالة واتساب «إتمام الاشتراك» للتذكيرات (منى 25/12/2026):
 * رسالة واحدة فيها كل الكورسات اللي الطالب كان مهتم بيها، من غير تواريخ.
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

export type InterestCourse = { courseId: string; title: string; journeyType: string | null };

export function courseLine(course: InterestCourse) {
  return `${course.title} — ${journeyLabelAr(course.journeyType)}`;
}

export function buildInterestWhatsappUrl(input: {
  number: string;
  studentName: string;
  studentEmail: string;
  studentCountry?: string | null;
  courses: InterestCourse[];
}): string | null {
  const number = input.number.replace(/[^\d]/g, "");
  if (!number || input.courses.length === 0) return null;

  const message = [
    "السلام عليكم،",
    "",
    "أرغب في استكمال الاشتراك في منصة Masar Makers.",
    "",
    `👤 الاسم: ${input.studentName}`,
    `📧 البريد الإلكتروني: ${input.studentEmail}`,
    `🌍 الدولة: ${input.studentCountry || "غير مضافة"}`,
    input.courses.length === 1 ? "📚 الكورس:" : "📚 الكورسات اللي مهتم بيها:",
    ...input.courses.map((course) => `• ${courseLine(course)}`),
    "",
    "أرغب في معرفة تفاصيل الدفع واستكمال الاشتراك.",
  ].join("\n");

  return `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
}
