/*
 * مستويات الاحتراف في Masar Makers (المصدر الوحيد للحدود والشارات).
 * بتُستخدم في حساب الباسبور، وجدول الطلاب، والنظرة العامة، والتهنئة.
 * لو اتضاف مستوى جديد بعد Mentor: زوّده هنا وفي نوع MasarLevel، وحط صورة شارته في public/images/badges.
 */
export type MasarLevelName = "Explorer" | "Professional" | "Expert" | "Mentor";

export const MASAR_LEVELS: ReadonlyArray<{ name: MasarLevelName; min: number; max: number; badge: string; emailBadge: string }> = [
  { name: "Explorer", min: 0, max: 499, badge: "/images/badges/explorer.png", emailBadge: "/images/badges/explorer-email.png" },
  { name: "Professional", min: 500, max: 1499, badge: "/images/badges/professional.png", emailBadge: "/images/badges/professional-email.png" },
  { name: "Expert", min: 1500, max: 2999, badge: "/images/badges/expert.png", emailBadge: "/images/badges/expert-email.png" },
  { name: "Mentor", min: 3000, max: Infinity, badge: "/images/badges/mentor.png", emailBadge: "/images/badges/mentor-email.png" },
];

export function levelRank(name: string | null | undefined): number {
  return MASAR_LEVELS.findIndex((level) => level.name === name);
}

export function levelInfo(name: string | null | undefined) {
  return MASAR_LEVELS[levelRank(name)] ?? MASAR_LEVELS[0];
}

export function levelForPoints(points: number) {
  return MASAR_LEVELS.find((level) => points >= level.min && points <= level.max) ?? MASAR_LEVELS[0];
}

/** المستوى اللي بعده والنقاط الباقية للوصول له (null لو أعلى مستوى). */
export function nextLevelFor(name: string | null | undefined, points: number) {
  const next = MASAR_LEVELS[levelRank(name) + 1];
  if (!next) return null;
  return { name: next.name, remaining: Math.max(0, next.min - points) };
}
