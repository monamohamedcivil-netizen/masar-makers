import type { PublicMonthlyDrawState } from "@/lib/public/monthly-draws";

/*
 * قراءة حالة السحب الشهري من المتصفح عن طريق رابط ثابت (/api/monthly-draw/state)،
 * علشان تفضل شغالة حتى لو المنصة اتنشرت نسخة جديدة والصفحة مفتوحة من قبلها (منى 1/1/2027).
 */
export async function fetchPublicDrawState(): Promise<PublicMonthlyDrawState | null> {
  const response = await fetch("/api/monthly-draw/state", { cache: "no-store" });
  if (!response.ok) throw new Error(`DRAW_STATE_${response.status}`);
  const data = (await response.json()) as { state?: PublicMonthlyDrawState | null };
  return data.state ?? null;
}
