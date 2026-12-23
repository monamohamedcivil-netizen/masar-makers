/*
 * نوع الحساب كما يظهر في جدول الطلاب بلوحة التحكم (ملف مشترك للعميل والسيرفر).
 *
 * - أدمن    : profiles.role = admin / super_admin (لا يتغير من الجدول).
 * - فريق MM : profiles.is_internal = true (يُستبعد من الإحصائيات، صلاحيات طالب).
 * - مدرب    : profiles.role = instructor (صلاحيات طالب + أسعار المدربين في الشات).
 * - MM Team : profiles.is_mm_team = true (صلاحيات طالب + بادج MM Team + أسعار المدربين، منى 24/12/2026).
 * - طالب    : profiles.role = student.
 */

export type AccountType = "student" | "instructor" | "mm_team" | "team" | "admin";

/** الأنواع التي يمكن اختيارها من الجدول (الأدمن للعرض فقط). */
export const EDITABLE_ACCOUNT_TYPES = ["student", "instructor", "mm_team", "team"] as const;
export type EditableAccountType = (typeof EDITABLE_ACCOUNT_TYPES)[number];

export const ACCOUNT_TYPE_LABEL: Record<AccountType, string> = {
  student: "طالب",
  instructor: "مدرب",
  mm_team: "MM Team",
  team: "فريق MM",
  admin: "أدمن",
};

export function isAdminRole(role: unknown): boolean {
  const r = String(role ?? "").trim().toLowerCase();
  return r === "admin" || r === "super_admin";
}

export function isTrainerRole(role: unknown): boolean {
  return String(role ?? "").trim().toLowerCase() === "instructor";
}

/** أسعار المدربين (جدول أسعار اشتراكات المدرب): للمدرب و MM Team (منى 24/12/2026). */
export function getsTrainerPricing(role: unknown, isMmTeam?: unknown): boolean {
  return isTrainerRole(role) || isMmTeam === true;
}

export function accountTypeOf(role: unknown, isInternal: unknown, isMmTeam?: unknown): AccountType {
  if (isAdminRole(role)) return "admin";
  if (isInternal === true) return "team";
  if (isMmTeam === true) return "mm_team";
  if (isTrainerRole(role)) return "instructor";
  return "student";
}
