import { NextResponse } from "next/server";

import { getMasarPassport } from "@/lib/dashboard/masar-passport";
import { createBulkPassportSource } from "@/lib/dashboard/passport-source";
import {
  canReceiveLevelMessages,
  loadLevelProfiles,
  sendLevelMessage,
  syncMasarLevels,
} from "@/lib/levels/level-messages";
import { levelForPoints, type MasarLevelName } from "@/lib/levels/levels-shared";
import { createAdminClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/*
 * التحقق الشهري لمستويات الاحتراف (منى 31/12/2026): يوم 1 من كل شهر الساعة 10 الصبح بتوقيت السعودية.
 * - بيحسب مستوى كل طالب ويسجّله، وأي طالب اترقّى ولسه ما وصلتوش التهنئة (لأنه ما فتحش صفحته
 *   ولا جدول الطلاب اتفتح) تتبعت له التهنئة. التهنئة محجوزة لكل مستوى، فمش بتتكرر أبدًا.
 * - يوم 1/1/2027 بس (app_private_settings key = 'levels_new_year_on' = تاريخ النهارده):
 *   بدل التهنئة، رسالة السنة الجديدة لكل طالب بمستواه، وبعدها القيمة تبقى done:...
 * لا يحتاج سرًّا ولا يقبل مدخلات.
 */
const NEW_YEAR_KEY = "levels_new_year_on";

function riyadhToday() {
  return new Date(Date.now() + 3 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/*
 * ترتيب الإرسال: الطلاب الأكثر نشاطًا على المنصة الأول (آخر نشاط في أي اشتراك، وبعدهم الباقي)،
 * علشان لو حد الإرسال اليومي خلص، نكون بعتنا للمهتمين الأول (منى 1/1/2027).
 */
async function orderByActivity(db: ReturnType<typeof createAdminClient>, ids: string[]) {
  const { data } = await db.from("enrollments").select("user_id,last_activity_at").not("last_activity_at", "is", null);
  const last = new Map<string, number>();
  for (const row of (data ?? []) as Array<{ user_id: string; last_activity_at: string }>) {
    const at = new Date(row.last_activity_at).getTime();
    if (at > (last.get(row.user_id) ?? 0)) last.set(row.user_id, at);
  }
  return [...ids].sort((a, b) => (last.get(b) ?? 0) - (last.get(a) ?? 0));
}

async function claimNewYear(db: ReturnType<typeof createAdminClient>, today: string) {
  const { data: flag } = await db.from("app_private_settings").select("value").eq("key", NEW_YEAR_KEY).maybeSingle();
  if (!flag || flag.value !== today) return false;
  const { data: claimed } = await db
    .from("app_private_settings")
    .update({ value: `running:${today}`, updated_at: new Date().toISOString() })
    .eq("key", NEW_YEAR_KEY)
    .eq("value", today)
    .select("key");
  return !!claimed && claimed.length > 0;
}

export async function POST() {
  const db = createAdminClient();
  const today = riyadhToday();
  // الجدولة بتشتغل يوم 1 بس؛ أي استدعاء في يوم تاني مالوش أثر.
  if (!today.endsWith("-01")) {
    return NextResponse.json({ ok: true, skipped: true });
  }

  const newYear = await claimNewYear(db, today);

  const { data: profileIds } = await db.from("profiles").select("id");
  const ids = await orderByActivity(db, ((profileIds ?? []) as Array<{ id: string }>).map((row) => row.id));
  const profiles = await loadLevelProfiles(db, ids);
  const source = await createBulkPassportSource();

  const entries: Array<{ userId: string; level: MasarLevelName; points: number }> = [];
  for (const id of ids) {
    try {
      const passport = await getMasarPassport(id, source);
      const points = Number(passport.totalPoints ?? 0);
      entries.push({ userId: id, level: levelForPoints(points).name, points });
    } catch (error) {
      console.error("LEVELS PASSPORT FAILED", id, error);
    }
  }

  if (!newYear) {
    // شهر عادي: تسجيل المستوى + تهنئة أي ترقية لسه ما اتبعتتش.
    await syncMasarLevels(entries);
    return NextResponse.json({ ok: true, checked: entries.length });
  }

  let sent = 0;
  let failed = 0;
  for (const entry of entries) {
    const profile = profiles.get(entry.userId);
    const { error: saveError } = await db
      .from("profiles")
      .update({ masar_level: entry.level, masar_level_congratulated: entry.level })
      .eq("id", entry.userId);
    if (saveError) console.error("SAVE LEVEL FAILED", entry.userId, saveError.message);
    if (!canReceiveLevelMessages(profile)) continue;

    const ok = await sendLevelMessage(db, "newyear", {
      userId: entry.userId,
      fullName: profile?.full_name ?? null,
      email: profile?.email ?? null,
      level: entry.level,
      points: entry.points,
    });
    if (ok) sent += 1;
    else failed += 1;
    await sleep(500); // حد Resend حوالي طلبين في الثانية.
  }

  await db
    .from("app_private_settings")
    .update({ value: `done:${today}:sent=${sent}:failed=${failed}`, updated_at: new Date().toISOString() })
    .eq("key", NEW_YEAR_KEY);

  return NextResponse.json({ ok: true, sent, failed });
}
