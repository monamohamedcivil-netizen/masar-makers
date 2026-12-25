import { NextResponse } from "next/server";

import { buildAnnouncementEmailHtml } from "@/lib/email/announcement-email";
import { resend } from "@/lib/email/resend";
import { OWNER_EMAIL } from "@/lib/email/senders";
import {
  canReceiveReminders,
  loadReminderProfiles,
  loadStudentInterests,
  type StudentInterest,
} from "@/lib/enrollment/reminder-data";
import { buildInterestWhatsappUrl, courseLine, type InterestCourse } from "@/lib/enrollment/whatsapp-message";
import { createAdminClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/*
 * تذكيرات «أكمل اشتراكك» (منى 25/12/2026). تستدعيه جدولة Supabase كل يوم الساعة 10 الصبح بتوقيت السعودية.
 *
 * - التذكيرات العادية: طلب «قيد المراجعة» بياخد 3 تذكيرات، بعد يومين و4 و6 أيام من يوم الطلب.
 * - طالب عنده أكتر من طلب: إيميل واحد وإشعار واحد فيهم أسماء الكورسات اللي لسه «قيد المراجعة» بس (من غير تواريخ).
 * - تذكير لمرة واحدة يوم 26/12/2026 (قبل ما نظام التذكيرات يبدأ) لكل اللي طلبوا قبل كده، وفيه كمان الكورسات
 *   اللي اترفضت/اتلغت. الحالة دي مش هتتكرر. بيتفعّل بصف في app_private_settings
 *   key = 'enrollment_reminder_blast_on'، value = التاريخ (YYYY-MM-DD). بعد الإرسال القيمة بتبقى done:<التاريخ>.
 * - زرار الإيميل بيفتح رسالة الواتساب مباشرة، والإشعار بيفتح /api/enrollment-whatsapp.
 *
 * لا يحتاج سرًّا ولا يقبل مدخلات: بيشتغل بس على المستحق في قاعدة البيانات، وكل حاجة بتتحجز قبل الإرسال.
 */
const REMINDER_DAYS = [2, 4, 6];
const BLAST_KEY = "enrollment_reminder_blast_on";
const DAY_MS = 24 * 60 * 60 * 1000;

type DB = ReturnType<typeof createAdminClient>;

/** تاريخ اليوم بتوقيت السعودية (YYYY-MM-DD). */
function riyadhDate(value: number | string) {
  const time = typeof value === "number" ? value : Date.parse(value);
  return new Date(time + 3 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function addDays(date: string, days: number) {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

function reminderText(kind: 1 | 2 | 3 | "blast", courses: InterestCourse[]) {
  const single = courses.length === 1;
  const label = single ? courses[0].title : "الرحلات اللي اخترتها";
  const list = courses.map((course) => `• ${courseLine(course)}`).join("\n");
  if (kind === "blast") {
    return {
      title: "💛 لسه مهتم تبدأ رحلتك مع Masar Makers؟",
      body: `كنت مهتم بـ:\n${list}\n\nلو لسه حابب تبدأ، كلمنا على الواتساب ونكمّل إجراءات الاشتراك سوا.\nولو عندك أي سؤال عن الرحلة أو طريقة الدفع، إحنا موجودين نساعدك في أي استفسار.`,
    };
  }
  if (kind === 1) {
    return {
      title: single ? `📌 اشتراكك في ${label} مستنيك` : "📌 الرحلات اللي اخترتها مستنياك",
      body: `فاضل خطوة واحدة وتبدأ رحلتك:\n${list}\n\nتواصل معانا على الواتساب لإتمام الاشتراك.`,
    };
  }
  if (kind === 2) {
    return {
      title: single ? `🚀 رحلة ${label} مستنياك` : "🚀 لسه مستنيينك تبدأ رحلتك",
      body: `${list}\n\nلو عندك أي سؤال عن الرحلة أو طريقة الدفع، كلمنا على الواتساب وهنساعدك تكمّل اشتراكك.`,
    };
  }
  return {
    title: `⏳ تذكير أخير: أكمل اشتراكك في ${label}`,
    body: `${list}\n\nده آخر تذكير مننا. لو لسه مهتم، كلمنا على الواتساب ونكمّل الاشتراك سوا.`,
  };
}

async function sendReminder(
  db: DB,
  userId: string,
  courses: InterestCourse[],
  kind: 1 | 2 | 3 | "blast",
  profile: { full_name: string | null; email: string | null; country: string | null },
) {
  const { title, body } = reminderText(kind, courses);

  const { data: note, error: noteError } = await db
    .from("notifications")
    .insert({
      title,
      body,
      type: "announcement",
      // التذكير لمرة واحدة فيه كمان الكورسات المرفوضة، فالواتساب بتاعه بكل الكورسات.
      action_url: kind === "blast" ? "/api/enrollment-whatsapp?all=1" : "/api/enrollment-whatsapp",
    })
    .select("id")
    .single();
  if (noteError || !note) throw noteError ?? new Error("NOTIFICATION_NOT_CREATED");
  await db.from("notification_recipients").insert({ notification_id: note.id, user_id: userId });

  const email = String(profile.email ?? "").trim();
  const whatsappUrl = buildInterestWhatsappUrl({
    number: process.env.NEXT_PUBLIC_WHATSAPP_NUMBER?.trim() || "",
    studentName: String(profile.full_name ?? "").trim(),
    studentEmail: email,
    studentCountry: profile.country,
    courses,
  });
  if (!email || !whatsappUrl) return;

  const firstName = String(profile.full_name ?? "").replace(/\s+/g, " ").trim().split(" ")[0] || "";
  const result = await resend.emails.send({
    from: "Masar Makers <team@masarmakers.com>",
    to: email,
    replyTo: OWNER_EMAIL,
    subject: `${title} | Masar Makers`,
    html: buildAnnouncementEmailHtml(
      {
        type: "course",
        title,
        description: body,
        buttonText: kind === "blast" ? "تواصل معنا (لإتمام الاشتراك أو لأي استفسار)" : "إتمام الاشتراك على الواتساب",
        href: whatsappUrl,
      },
      firstName,
    ),
  });
  if (result && "error" in result && result.error) {
    throw new Error(String(result.error.message ?? result.error));
  }
  // حد Resend: طلبين في الثانية.
  await new Promise((resolve) => setTimeout(resolve, 600));
}

async function run() {
  const db = createAdminClient();
  const now = Date.now();
  const today = riyadhDate(now);

  const interests = await loadStudentInterests(db);

  // ── التذكير لمرة واحدة لكل اللي طلبوا قبل كده ──
  const { data: blastRow } = await db.from("app_private_settings").select("value").eq("key", BLAST_KEY).maybeSingle();
  const blastToday = String((blastRow as { value?: string } | null)?.value ?? "") === today;
  if (blastToday) {
    const { data: claimed } = await db
      .from("app_private_settings")
      .update({ value: `done:${today}`, updated_at: new Date().toISOString() })
      .eq("key", BLAST_KEY)
      .eq("value", today)
      .select("key")
      .maybeSingle();
    if (claimed) {
      const userIds = [...interests.keys()];
      const profiles = await loadReminderProfiles(db, userIds);
      let sent = 0;
      let failed = 0;
      for (const [userId, interest] of interests) {
        const profile = profiles.get(userId);
        if (!canReceiveReminders(profile) || interest.courses.length === 0) continue;
        try {
          await sendReminder(db, userId, interest.courses, "blast", profile!);
          sent += 1;
        } catch (err) {
          failed += 1;
          console.error("ENROLLMENT BLAST ERROR:", userId, err instanceof Error ? err.message : String(err));
        }
        // الطلبات المستنية: التذكير ده بيتحسب أول تذكير، والتاني بعد يومين.
        for (const row of interest.pendingRows) {
          await db
            .from("enrollments")
            .update({ pending_since: new Date(now - 2 * DAY_MS).toISOString(), pending_reminders_sent: 1 })
            .eq("id", row.id)
            .eq("status", "pending");
        }
      }
      await db
        .from("app_private_settings")
        .update({ value: `done:${today}:sent=${sent}:failed=${failed}`, updated_at: new Date().toISOString() })
        .eq("key", BLAST_KEY);
      return NextResponse.json({ ok: true, blast: true, sent, failed });
    }
  }

  // ── التذكيرات العادية (يومين / 4 / 6 من يوم الطلب) ──
  const due: Array<{ userId: string; interest: StudentInterest; n: 1 | 2 | 3 }> = [];
  for (const [userId, interest] of interests) {
    let n = 0;
    for (const row of interest.pendingRows) {
      const sent = Number(row.pending_reminders_sent ?? 0);
      if (!row.pending_since || sent >= REMINDER_DAYS.length) continue;
      if (addDays(riyadhDate(row.pending_since), REMINDER_DAYS[sent]) <= today) n = Math.max(n, sent + 1);
    }
    if (n > 0 && interest.pendingCourses.length > 0) due.push({ userId, interest, n: n as 1 | 2 | 3 });
  }

  const profiles = await loadReminderProfiles(db, due.map((item) => item.userId));
  let sent = 0;
  let skipped = 0;
  let failed = 0;

  for (const { userId, interest, n } of due) {
    // نحجز: كل طلب مستحق عند الطالب بيتقدّم خطوة (علشان ما يتبعتش مرتين).
    let claimedAny = false;
    for (const row of interest.pendingRows) {
      const previous = Number(row.pending_reminders_sent ?? 0);
      if (!row.pending_since || previous >= REMINDER_DAYS.length) continue;
      if (addDays(riyadhDate(row.pending_since), REMINDER_DAYS[previous]) > today) continue;
      const { data: claimed } = await db
        .from("enrollments")
        .update({ pending_reminders_sent: previous + 1 })
        .eq("id", row.id)
        .eq("status", "pending")
        .eq("pending_reminders_sent", previous)
        .select("id")
        .maybeSingle();
      if (claimed) claimedAny = true;
    }
    if (!claimedAny) continue;

    const profile = profiles.get(userId);
    if (!canReceiveReminders(profile)) {
      skipped += 1;
      continue;
    }

    try {
      await sendReminder(db, userId, interest.pendingCourses, n, profile!);
      sent += 1;
    } catch (err) {
      failed += 1;
      console.error("ENROLLMENT REMINDER ERROR:", userId, err instanceof Error ? err.message : String(err));
    }
  }

  return NextResponse.json({ ok: true, blast: false, due: due.length, sent, skipped, failed });
}

export async function POST() {
  try {
    return await run();
  } catch (err) {
    console.error("ENROLLMENT REMINDERS ERROR:", err instanceof Error ? err.message : String(err));
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
