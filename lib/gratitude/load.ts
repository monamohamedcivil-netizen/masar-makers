import "server-only";

import { createAdminClient } from "@/lib/supabase/server";

import { rowToAward, type GratitudeAward } from "./types";

/**
 * صورة الظرف المفتوح فيها اسم الفائز، فاسمها مش متوقع ومش مكتوب في كود المتصفح:
 * السيرفر بيبعتها بس لما الفتح يبقى مسموح (عرض مباشر للأدمن، أو مكشوفة، أو التجربة).
 */
export const WINNER_ENVELOPE_IMAGE = "/images/gratitude/envelope-open-wf7k2q.webp";

/** آخر موسم لجوائز الامتنان (بأعضائه). يرجع null لو الجدول مش موجود أو مفيش موسم. */
export async function loadLatestGratitudeAward(): Promise<GratitudeAward | null> {
  const db = createAdminClient();
  const { data: row, error } = await db
    .from("gratitude_awards")
    .select("*")
    .order("season", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error || !row) return null;

  const { data: members } = await db
    .from("gratitude_award_members")
    .select("id,tier,user_id,display_name,country,sort_order")
    .eq("award_id", row.id);

  return rowToAward(row as Record<string, unknown>, (members ?? []) as Array<Record<string, unknown>>);
}
