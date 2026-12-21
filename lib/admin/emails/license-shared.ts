/* أنواع وحسابات مشتركة بين السيرفر وجدول رخص البرامج. */

export const LICENSE_DAYS = 90;

export type LicenseStatus = "active" | "expired" | "not_needed" | "not_sent" | "no_key";

export const LICENSE_STATUS_LABEL: Record<LicenseStatus, string> = {
  active: "مفعّل",
  expired: "منتهي",
  not_needed: "لا يحتاج",
  not_sent: "لم يُرسل",
  no_key: "بدون رمز",
};

export type LicenseRow = {
  id: string;
  name: string;
  email: string;
  hasAccount: boolean;
  /** اشتراك CSD موقوف على المنصة. */
  suspended: boolean;
  phone: string;
  country: string;
  subscription: string;
  enrolledOn: string;
  activationKey: string;
  /** القيم المحفوظة (null = تلقائي). */
  startsOn: string | null;
  expiresOn: string | null;
  /** القيم المعروضة: البداية = المحفوظة أو تاريخ الإرسال، والنهاية = المحفوظة أو البداية + 90 يوم. */
  effectiveStart: string | null;
  effectiveEnd: string | null;
  autoEnd: boolean;
  sentAt: string;
  status: LicenseStatus;
  statusOverride: string | null;
  notes: string;
};

export function addDays(day: string, days: number) {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function todayRiyadh() {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Riyadh" });
}

export function licenseStatus(input: {
  override: string | null;
  key: string | null;
  sent: boolean;
  end: string | null;
  today: string;
}): LicenseStatus {
  if (input.override === "not_needed") return "not_needed";
  if (!input.key?.trim()) return "no_key";
  if (input.end && input.end < input.today) return "expired";
  if (!input.sent) return "not_sent";
  return "active";
}
