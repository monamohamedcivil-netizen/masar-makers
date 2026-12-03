/*
 * أفكار مشاريع قصيرة لكل كورس («مشاريعي» ← «أفكار مشاريع»).
 * المصدر الأساسي: جدول course_project_ideas (يُعدَّل من لوحة التحكم ← الدروس والمحتوى ← أفكار المشاريع).
 * هذه القائمة احتياطية فقط لو الجدول غير موجود أو فارغ لكورس، وهي نفس البيانات الأولية في ملف SQL.
 */

export type ProjectIdea = { ar: string; en: string };

const i = (ar: string, en: string): ProjectIdea => ({ ar, en });

export const PROJECT_IDEAS: Record<string, ProjectIdea[]> = {
  "civil-site-design": [
    i("تصميم طريق محلي: مسار أفقي ورأسي ومقاطع عرضية", "Local road design: horizontal & vertical alignment with cross sections"),
    i("تصميم تقاطع T بحواف الأرصفة والمناسيب", "T-intersection design with kerb returns and levels"),
    i("القطاعات الذكية (Smart Sections) لطريق", "Smart cross sections for a road"),
    i("تصميم دوّار", "Roundabout design"),
    i("تصميم نهايات الطرق (Cul-de-sac)", "Road end (cul-de-sac) design"),
    i("تصميم مواقف سيارات", "Car park design"),
    i("حساب كميات الحفر والردم", "Cut & fill quantities"),
    i("الميل العرضي (Superelevation) لمنحنى أفقي", "Superelevation for a horizontal curve"),
  ],
  "civil-3d": [
    i("سطح أرض (Surface) من نقاط رفع مساحي", "Surface from survey points"),
    i("Corridor لطريق بقطاع عرضي مخصص (Assembly)", "Road corridor with a custom assembly"),
    i("القطاعات الذكية (Assemblies) لطريق", "Smart cross sections (assemblies) for a road"),
    i("تصميم دوّار", "Roundabout design"),
    i("تصميم نهايات الطرق (Cul-de-sac)", "Road end (cul-de-sac) design"),
    i("تصميم مواقف سيارات", "Car park design"),
    i("تسوية موقع (Grading) لقطعة أرض", "Site grading for a plot"),
    i("شبكة صرف أمطار (Pipe Network) لشارع", "Storm drainage pipe network for a street"),
  ],
  "vehicle-tracking": [
    i("اختبار دوران شاحنة في تقاطع قائم", "Truck swept path at an existing intersection"),
    i("تصميم دوّار يستوعب مركبة التصميم", "Roundabout designed for the design vehicle"),
    i("تصميم نهايات الطرق واختبار الدوران", "Road end design with a turning check"),
    i("تصميم مواقف سيارات واختبار المناورة", "Car park design with a manoeuvre check"),
    i("مسارات دخول وخروج محطة وقود", "Fuel station entry and exit paths"),
    i("إضافة مكتبة جديدة (مواقف أو دوارات أو مركبات)", "Add a new library (parking, roundabouts or vehicles)"),
  ],
  "smart-project-deliverables": [
    i("لوحات Plan/Profile", "Plan/Profile sheets"),
    i("لوحة Plan-General", "Plan-General sheet"),
    i("لوحات Cross Sections", "Cross Section sheets"),
    i("لوحات Plan-Parts", "Plan-Parts sheets"),
    i("جداول كميات مرتبطة بالنموذج", "Model-linked quantity tables"),
    i("ملف تسليم كامل لمشروع صغير", "Full deliverable set for a small project"),
  ],
  "bim-roads": [
    i("فيديو قصير لنموذج ثلاثي الأبعاد لطريق أو شبكة طرق", "Short video of a 3D road or road network model"),
    i("عنصر مميز في الطريق أو فرش الطريق حوّلته لنموذج 3D", "A distinctive road element or street furniture modelled in 3D"),
    i("3D Blocks لعلامات مرورية أو مطبات أو أشجار", "3D blocks for traffic signs, speed humps or trees"),
    i("نموذج طريق داخل البيئة المحيطة", "Road model within its surroundings"),
  ],
  sidra: [
    i("تحليل سعة تقاطع بإشارات ومستوى الخدمة", "Signalised intersection capacity and level of service"),
    i("مقارنة دوّار وتقاطع بإشارة لنفس الأحجام", "Roundabout vs signals for the same volumes"),
    i("تحسين أزمنة الإشارة لتقليل التأخير", "Signal timing optimisation to cut delay"),
  ],
  synchro: [
    i("تنسيق إشارات ممر من 3 تقاطعات", "Signal coordination along a 3-intersection corridor"),
    i("تحليل ساعة الذروة واقتراح تحسينات", "Peak-hour analysis with improvements"),
    i("مقارنة الوضع الحالي بسيناريو مستقبلي", "Existing vs future scenario"),
  ],
  vissim: [
    i("محاكاة تقاطع بإشارة وقياس الطوابير", "Signalised intersection simulation with queue lengths"),
    i("محاكاة حركة المشاة عند ممر عبور", "Pedestrian crossing simulation"),
    i("مقارنة بديلين لدوّار بالمحاكاة", "Simulated comparison of two roundabout options"),
  ],
  cube: [
    i("نموذج تولّد وتوزيع رحلات لمدينة صغيرة", "Trip generation and distribution for a small city"),
    i("أثر طريق جديد على أحجام المرور", "Impact of a new road on traffic volumes"),
    i("تحديث مصفوفة الرحلات من العدّات المرورية", "Updating the trip matrix from traffic counts"),
  ],
  visum: [
    i("شبكة طرق ونقل عام لمنطقة", "Road and public transport network for an area"),
    i("تحميل المرور وتحديد الطرق المزدحمة", "Traffic assignment and congested links"),
    i("أثر إضافة خط نقل عام على الشبكة", "Impact of a new public transport line"),
  ],
};

export const GENERIC_PROJECT_IDEAS: ProjectIdea[] = [
  i("مشروع صغير من شغلك الحالي بالبرنامج", "A small project from your current work"),
  i("إعادة مشروع الكورس ببيانات مختلفة", "Redo the course project with different data"),
  i("مقارنة بديلين لنفس المشكلة", "Compare two alternatives for the same problem"),
];

/** الأفكار الاحتياطية حسب الـ slug (أو الاسم لو الـ slug مختلف). */
export function projectIdeasFor(slug: string | null | undefined, title?: string | null): ProjectIdea[] {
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
