/*
 * أفكار مشاريع قصيرة يقدّمها الطالب لكل كورس (تظهر في «مشاريعي» ← «أفكار مشاريع»).
 * للتعديل: غيّري الأفكار هنا. المفتاح = slug الكورس.
 */

export const PROJECT_IDEAS: Record<string, string[]> = {
  "civil-site-design": [
    "تصميم طريق محلي: مسار أفقي ورأسي ومقاطع عرضية",
    "تصميم تقاطع T بحواف الأرصفة والمناسيب",
    "حساب كميات الحفر والردم لطريق قائم",
    "تصميم الميل العرضي (Superelevation) لمنحنى أفقي",
  ],
  "civil-3d": [
    "سطح أرض (Surface) من نقاط رفع مساحي",
    "Corridor لطريق بقطاع عرضي مخصص (Assembly)",
    "تسوية موقع (Grading) لقطعة أرض",
    "شبكة صرف أمطار (Pipe Network) لشارع",
  ],
  "bim-roads": [
    "نموذج BIM لطريق داخل البيئة المحيطة",
    "تبادل نموذج الطريق بين InfraWorks وCivil 3D",
    "عرض مرئي (Visualization) لمشروع طريق",
    "دمج المرافق مع نموذج الطريق وكشف التعارضات",
  ],
  "smart-project-deliverables": [
    "لوحات Plan & Profile لطريق بقالب جاهز",
    "لوحات مقاطع عرضية جاهزة للطباعة",
    "جداول كميات مرتبطة بالنموذج",
    "ملف تسليم كامل (لوحات + تقرير) لمشروع صغير",
  ],
  "vehicle-tracking": [
    "اختبار دوران شاحنة في تقاطع قائم",
    "تصميم دوّار يستوعب مركبة طوارئ",
    "مسارات دخول وخروج محطة وقود",
    "تخطيط مواقف سيارات واختبار المناورة",
  ],
  sidra: [
    "تحليل سعة تقاطع بإشارات ومستوى الخدمة",
    "مقارنة دوّار وتقاطع بإشارة لنفس الأحجام",
    "تحسين أزمنة الإشارة لتقليل التأخير",
  ],
  synchro: [
    "تنسيق إشارات ممر من 3 تقاطعات",
    "تحليل ساعة الذروة لتقاطع واقتراح تحسينات",
    "مقارنة الوضع الحالي بسيناريو بعد 10 سنوات",
  ],
  vissim: [
    "محاكاة تقاطع بإشارة وقياس طول الطوابير",
    "محاكاة حركة المشاة عند ممر عبور",
    "مقارنة بديلين لدوّار بالمحاكاة",
  ],
  cube: [
    "نموذج تولّد وتوزيع رحلات لمدينة صغيرة",
    "أثر طريق جديد على أحجام المرور بالشبكة",
    "تحديث مصفوفة الرحلات من عدّات مرورية",
  ],
  visum: [
    "شبكة طرق ونقل عام لمنطقة",
    "تحميل المرور وتحديد الطرق المزدحمة",
    "أثر إضافة خط نقل عام على الشبكة",
  ],
};

export const GENERIC_PROJECT_IDEAS = [
  "مشروع صغير من شغلك الحالي بالبرنامج",
  "إعادة مشروع الكورس ببيانات مختلفة",
  "مقارنة بديلين لنفس المشكلة",
];

/** أفكار الكورس حسب الـ slug (أو الاسم لو الـ slug مختلف). */
export function projectIdeasFor(slug: string | null | undefined, title?: string | null): string[] {
  const key = String(slug ?? "").trim().toLowerCase();
  if (PROJECT_IDEAS[key]) return PROJECT_IDEAS[key];
  const name = String(title ?? "").trim().toLowerCase();
  const match = Object.keys(PROJECT_IDEAS).find(
    (k) => name === k.replace(/-/g, " ") || name.replace(/\s+/g, "-") === k,
  );
  if (match) return PROJECT_IDEAS[match];
  if (/csd|site design/.test(name)) return PROJECT_IDEAS["civil-site-design"];
  if (/bim/.test(name)) return PROJECT_IDEAS["bim-roads"];
  if (/spd|deliverable/.test(name)) return PROJECT_IDEAS["smart-project-deliverables"];
  if (/tracking|vt\b/.test(name)) return PROJECT_IDEAS["vehicle-tracking"];
  return GENERIC_PROJECT_IDEAS;
}
