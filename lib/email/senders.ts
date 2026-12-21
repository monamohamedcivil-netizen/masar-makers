/*
 * عناوين الإرسال لكل نوع إيميل في تبويب «الإيميلات».
 * العناوين دي للإرسال بس (مالهاش صندوق وارد)، فالرد دايمًا بيروح لإيميل منى (Reply-To).
 */

export const OWNER_EMAIL = "mona.mohamed.civil@gmail.com";
export const PRESENT_TRADE_EMAIL = "info@present-trade.com";

export const SENDERS = {
  careers: { name: "Masar Makers Careers", email: "careers@masarmakers.com" },
  licenses: { name: "Masar Makers Licenses", email: "licenses@masarmakers.com" },
  rewards: { name: "Masar Makers Rewards", email: "rewards@masarmakers.com" },
  news: { name: "Masar Makers News", email: "news@masarmakers.com" },
} as const;

export type SenderKey = keyof typeof SENDERS;

export function fromHeader(key: SenderKey) {
  const sender = SENDERS[key];
  return `${sender.name} <${sender.email}>`;
}

/** نسخة (CC) ثابتة في إيميلات رخص CSD. */
export const LICENSE_CC = [
  OWNER_EMAIL,
  `Present Trade <${PRESENT_TRADE_EMAIL}>`,
  "Florin Balcu <florin.balcu@australiandc.ro>",
  "andrew.english <andrew.english@civilsurveyapplications.com.au>",
];

/** نسخة (CC) ثابتة في إيميلات التوظيف، والرد بيروح للاتنين. */
export const CAREERS_CC = [OWNER_EMAIL, `Present Trade <${PRESENT_TRADE_EMAIL}>`];

export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** أول إيميل صالح من خانة ممكن يكون فيها أكتر من إيميل («a@x.com & b@y.com»). */
export function firstEmail(value: unknown) {
  const found = String(value ?? "")
    .toLowerCase()
    .match(/[^\s,&;<>]+@[^\s,&;<>]+\.[^\s,&;<>]+/);
  return found ? found[0] : "";
}

export function escapeHtml(value: unknown) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function appUrl() {
  return process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "") || "https://masarmakers.com";
}

/** تاريخ بالشكل 2026-12-21 (توقيت السعودية). */
export function formatDay(value: string | Date | null | undefined) {
  if (!value) return "";
  const date = typeof value === "string" ? new Date(value.length === 10 ? `${value}T12:00:00+03:00` : value) : value;
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-CA", { timeZone: "Asia/Riyadh" });
}
