import { NextResponse } from "next/server";

import { getMasarPassport } from "@/lib/dashboard/masar-passport";
import { createBulkPassportSource } from "@/lib/dashboard/passport-source";
import { canReceiveLevelMessages, loadLevelProfiles, sendLevelMessage } from "@/lib/levels/level-messages";
import { levelForPoints } from "@/lib/levels/levels-shared";
import { createAdminClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/*
 * رسالة السنة الجديدة لمرة واحدة (منى 31/12/2026): إشعار وإيميل لكل طالب بمستواه الحالي وتشجيع للمستوى اللي بعده.
 * تستدعيه جدولة Supabase يوم 1/1 الساعة 10 الصبح بتوقيت السعودية.
 * - بيشتغل بس لو app_private_settings key = 'levels_new_year_on' قيمته تاريخ النهارده (بتوقيت السعودية)،
 *   وبيحجز القيمة قبل الإرسال وبعدها تبقى done:<التاريخ>:sent=..:failed=.. فمش هيتكرر.
 * - بيسجّل لكل طالب masar_level و masar_level_congratulated = مستواه الحالي، فالتهنئة الجاية تبقى للترقية الجديدة بس.
 * لا يحتاج سرًّا ولا يقبل مدخلات.
 */
const FLAG_KEY = "levels_new_year_on";

function riyadhToday() {
  return new Date(Date.now() + 3 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function POST() {
  const db = createAdminClient();
  const today = riyadhToday();

  const { data: flag } = await db.from("app_private_settings").select("value").eq("key", FLAG_KEY).maybeSingle();
  if (!flag || flag.value !== today) {
    return NextResponse.json({ ok: true, skipped: true });
  }

  // حجز الإرسال قبل ما نبدأ.
  const { data: claimed } = await db
    .from("app_private_settings")
    .update({ value: `running:${today}`, updated_at: new Date().toISOString() })
    .eq("key", FLAG_KEY)
    .eq("value", today)
    .select("key");
  if (!claimed || claimed.length === 0) {
    return NextResponse.json({ ok: true, skipped: true });
  }

  const { data: profileIds } = await db.from("profiles").select("id");
  const ids = ((profileIds ?? []) as Array<{ id: string }>).map((row) => row.id);
  const profiles = await loadLevelProfiles(db, ids);
  const source = await createBulkPassportSource();

  let sent = 0;
  let failed = 0;
  for (const id of ids) {
    const profile = profiles.get(id);
    if (!canReceiveLevelMessages(profile)) continue;

    let points = 0;
    try {
      const passport = await getMasarPassport(id, source);
      points = Number(passport.totalPoints ?? 0);
    } catch (error) {
      console.error("NEW YEAR PASSPORT FAILED", id, error);
      failed += 1;
      continue;
    }
    const level = levelForPoints(points).name;

    await db.from("profiles").update({ masar_level: level, masar_level_congratulated: level }).eq("id", id);

    const ok = await sendLevelMessage(db, "newyear", {
      userId: id,
      fullName: profile?.full_name ?? null,
      email: profile?.email ?? null,
      level,
      points,
    });
    if (ok) sent += 1;
    else failed += 1;
    await sleep(500); // حد Resend حوالي طلبين في الثانية.
  }

  await db
    .from("app_private_settings")
    .update({ value: `done:${today}:sent=${sent}:failed=${failed}`, updated_at: new Date().toISOString() })
    .eq("key", FLAG_KEY);

  return NextResponse.json({ ok: true, sent, failed });
}
