import "server-only";

import { createAdminClient } from "@/lib/supabase/server";

import { rowToAward, type GratitudeAward } from "./types";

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
