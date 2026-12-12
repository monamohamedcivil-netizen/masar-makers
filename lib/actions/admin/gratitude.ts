"use server";

import { revalidatePath } from "next/cache";

import { requireAdmin } from "@/lib/auth/require-admin";
import { loadLatestGratitudeAward, WINNER_ENVELOPE_IMAGE } from "@/lib/gratitude/load";
import type { GratitudeAward, GratitudeStatus, GratitudeTier } from "@/lib/gratitude/types";
import { createAdminClient } from "@/lib/supabase/server";

type Result = { success: boolean; message?: string };

const MISSING = "شغّلي ملف 20261212_gratitude_awards.sql في Supabase أولًا.";

function fail(error: unknown): Result {
  const message = error instanceof Error ? error.message : "حدث خطأ غير متوقع";
  return { success: false, message: /gratitude_award/.test(message) ? MISSING : message };
}

function refresh() {
  revalidatePath("/admin/content/announcements");
}

const clean = (v: unknown, max = 200) => String(v ?? "").trim().slice(0, max);
const lines = (v: unknown, maxItems = 12) =>
  (Array.isArray(v) ? v : String(v ?? "").split("\n"))
    .map((x) => clean(x, 200))
    .filter(Boolean)
    .slice(0, maxItems);

export async function getGratitudeAdmin(): Promise<{ award: GratitudeAward | null; missing: boolean; winnerImage: string }> {
  await requireAdmin();
  const db = createAdminClient();
  const probe = await db.from("gratitude_awards").select("id").limit(1);
  if (probe.error) return { award: null, missing: true, winnerImage: WINNER_ENVELOPE_IMAGE };
  return { award: await loadLatestGratitudeAward(), missing: false, winnerImage: WINNER_ENVELOPE_IMAGE };
}

export async function saveGratitudeSettings(input: {
  id: string;
  status: GratitudeStatus;
  envelopeTitle: string;
  envelopeReasons: string[] | string;
  winnerName: string;
  winnerCountry: string;
  winnerPrizes: string[] | string;
  goldTitle: string;
  goldCaption: string;
  goldPrizes: string[] | string;
  bronzeTitle: string;
  bronzeCaption: string;
  bronzePrizes: string[] | string;
}): Promise<Result> {
  try {
    const { user } = await requireAdmin();
    if (!["draft", "closed", "live", "revealed"].includes(input.status)) throw new Error("حالة غير معروفة");
    const { error } = await createAdminClient()
      .from("gratitude_awards")
      .update({
        status: input.status,
        envelope_title: clean(input.envelopeTitle) || "جائزة الوفاء والامتنان",
        envelope_reasons: lines(input.envelopeReasons),
        winner_name: clean(input.winnerName, 80) || null,
        winner_country: clean(input.winnerCountry, 60) || null,
        winner_prizes: lines(input.winnerPrizes, 6),
        gold_title: clean(input.goldTitle, 80) || "القائمة الذهبية",
        gold_caption: clean(input.goldCaption),
        gold_prizes: lines(input.goldPrizes, 4),
        bronze_title: clean(input.bronzeTitle, 80) || "القائمة البرونزية",
        bronze_caption: clean(input.bronzeCaption),
        bronze_prizes: lines(input.bronzePrizes, 4),
        updated_by: user.id,
        updated_at: new Date().toISOString(),
      })
      .eq("id", input.id);
    if (error) throw new Error(error.message);
    refresh();
    return { success: true };
  } catch (error) {
    return fail(error);
  }
}

/** إضافة اسم لقائمة. الإيميل اختياري لربط الاسم بحساب الطالب (للبادج والشهادة لاحقًا). */
export async function addGratitudeMember(input: {
  awardId: string;
  tier: GratitudeTier;
  name: string;
  country: string;
  email?: string;
}): Promise<Result> {
  try {
    await requireAdmin();
    const db = createAdminClient();
    const name = clean(input.name, 80);
    if (!name) throw new Error("اكتبي الاسم.");

    let userId: string | null = null;
    const email = clean(input.email, 120).toLowerCase();
    if (email) {
      const { data } = await db.from("profiles").select("id").ilike("email", email).maybeSingle();
      if (!data) throw new Error("مفيش حساب بالإيميل ده. اتأكدي منه أو سيبي الخانة فاضية.");
      userId = String(data.id);
    }

    const { data: last } = await db
      .from("gratitude_award_members")
      .select("sort_order")
      .eq("award_id", input.awardId)
      .eq("tier", input.tier)
      .order("sort_order", { ascending: false })
      .limit(1)
      .maybeSingle();

    const { error } = await db.from("gratitude_award_members").insert({
      award_id: input.awardId,
      tier: input.tier === "bronze" ? "bronze" : "gold",
      user_id: userId,
      display_name: name,
      country: clean(input.country, 60) || null,
      sort_order: (Number(last?.sort_order) || 0) + 1,
    });
    if (error) throw new Error(error.message);
    refresh();
    return { success: true };
  } catch (error) {
    return fail(error);
  }
}

export async function updateGratitudeMember(input: {
  id: string;
  name: string;
  country: string;
  tier: GratitudeTier;
}): Promise<Result> {
  try {
    await requireAdmin();
    const name = clean(input.name, 80);
    if (!name) throw new Error("الاسم مينفعش يبقى فاضي.");
    const { error } = await createAdminClient()
      .from("gratitude_award_members")
      .update({ display_name: name, country: clean(input.country, 60) || null, tier: input.tier === "bronze" ? "bronze" : "gold" })
      .eq("id", input.id);
    if (error) throw new Error(error.message);
    refresh();
    return { success: true };
  } catch (error) {
    return fail(error);
  }
}

export async function removeGratitudeMember(id: string): Promise<Result> {
  try {
    await requireAdmin();
    const { error } = await createAdminClient().from("gratitude_award_members").delete().eq("id", id);
    if (error) throw new Error(error.message);
    refresh();
    return { success: true };
  } catch (error) {
    return fail(error);
  }
}

/** ترتيب الأسماء داخل القائمة: يحفظ الترتيب الجديد كما هو. */
export async function reorderGratitudeMembers(ids: string[]): Promise<Result> {
  try {
    await requireAdmin();
    const db = createAdminClient();
    for (let i = 0; i < ids.length; i += 1) {
      const { error } = await db.from("gratitude_award_members").update({ sort_order: i + 1 }).eq("id", ids[i]);
      if (error) throw new Error(error.message);
    }
    refresh();
    return { success: true };
  } catch (error) {
    return fail(error);
  }
}
