/*
 * نوع الحساب كما يظهر في جدول الطلاب بلوحة التحكم (ملف مشترك للعميل والسيرفر).
 *
 * - أدمن    : profiles.role = admin / super_admin (لا يتغير من الجدول).
 * - فريق MM : profiles.is_internal = true (يُستبعد من الإحصائيات، صلاحيات طالب).
 * - مدرب    : profiles.role = instructor (صلاحيات طالب + أسعار المدربين في الشات).
 * - طالب    : profiles.role = student.
 */

export type AccountType = "student" | "instructor" | "team" | "admin";

/** الأنواع التي يمكن اختيارها من الجدول (الأدمن للعرض فقط). */
export const EDITABLE_ACCOUNT_TYPES = ["student", "instructor", "team"] as const;
export type EditableAccountType = (typeof EDITABLE_ACCOUNT_TYPES)[number];

export const ACCOUNT_TYPE_LABEL: Record<AccountType, string> = {
  student: "طالب",
  instructor: "مدرب",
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

export function accountTypeOf(role: unknown, isInternal: unknown): AccountType {
  if (isAdminRole(role)) return "admin";
  if (isInternal === true) return "team";
  if (isTrainerRole(role)) return "instructor";
  return "student";
}
