import { NextResponse } from "next/server";

import { buildAnnouncementEmailHtml } from "@/lib/email/announcement-email";
import { resend } from "@/lib/email/resend";
import { OWNER_EMAIL } from "@/lib/email/senders";
import {
  PENDING_ENROLLMENT_COLUMNS,
  whatsappUrlForEnrollment,
  type PendingEnrollmentRow,
} from "@/lib/enrollment/reminder-data";
import { createAdminClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/*
 * تذكيرات «أكمل اشتراكك» (منى 25/12/2026):
 * أي طالب طلب اشتراك ولسه طلبه «قيد المراجعة» بيوصله 3 تذكيرات: بعد يومين و4 و6 أيام من الطلب.
 * كل تذكير = إشعار على المنصة + إيميل، والزرار في الاتنين بيفتح رسالة الواتساب الجاهزة.
 * أول ما الطلب يتفعّل أو يترفض، التذكيرات بتقف.
 *
 * تستدعيه جدولة Supabase (enrollment_reminders_tick) كل ساعة لما يكون فيه تذكير مستحق.
 * لا يحتاج سرًّا ولا يقبل مدخلات: بيشتغل بس على الطلبات المستحقة في قاعدة البيانات،
 * وكل تذكير بيتحجز (pending_reminders_sent) قبل الإرسال فمفيش تكرار.
 */
const REMINDER_DAYS = [2, 4, 6];
const FREE_TYPES = new Set(["free", "free_session", "free-session", "free_journey", "free-journey"]);

function reminderText(n: number, course: string) {
  if (n === 1) {
    return {
      title: `📌 اشتراكك في ${course} مستنيك`,
      body: "طلبك اتسجل، وفاضل خطوة واحدة: تواصل معانا على الواتساب لإتمام الاشتراك وتبدأ رحلتك.",
    };
  }
  if (n === 2) {
    return {
      title: `🚀 رحلة ${course} مستنياك`,
      body: "لو عندك أي سؤال عن الرحلة أو طريقة الدفع، كلمنا على الواتساب وهنساعدك تكمّل اشتراكك.",
    };
  }
  return {
    title: `⏳ تذكير أخير: أكمل اشتراكك في ${course}`,
    body: "ده آخر تذكير مننا. لو لسه مهتم بالرحلة، كلمنا على الواتساب ونكمّل الاشتراك سوا.",
  };
}

async function run() {
  const db = createAdminClient();
  const now = Date.now();

  const { data, error } = await db
    .from("enrollments")
    .select(PENDING_ENROLLMENT_COLUMNS)
    .eq("status", "pending")
    .not("pending_since", "is", null)
    .lt("pending_reminders_sent", REMINDER_DAYS.length)
    .order("pending_since", { ascending: true })
    .limit(200);

  if (error) {
    console.error("ENROLLMENT REMINDERS LOAD ERROR:", error.message);
    return NextResponse.json({ ok: false }, { status: 500 });
  }

  const due = ((data ?? []) as PendingEnrollmentRow[]).filter((row) => {
    if (!row.user_id || FREE_TYPES.has(String(row.journey_type ?? "").toLowerCase())) return false;
    const sent = Number(row.pending_reminders_sent ?? 0);
    const since = Date.parse(String(row.pending_since));
    return Number.isFinite(since) && now >= since + REMINDER_DAYS[sent] * 24 * 60 * 60 * 1000;
  });

  let sent = 0;
  let skipped = 0;
  let failed = 0;

  // طالب عنده أكتر من طلب مستني: تذكير واحد بس عن أحدث طلب، والباقي بيتحسب معاه
  // علشان ما يوصلوش كذا إيميل في نفس اليوم.
  const newestByUser = new Map<string, PendingEnrollmentRow>();
  for (const row of due) {
    const current = newestByUser.get(row.user_id as string);
    if (!current || Date.parse(String(row.pending_since)) > Date.parse(String(current.pending_since))) {
      newestByUser.set(row.user_id as string, row);
    }
  }
  for (const row of due) {
    if (newestByUser.get(row.user_id as string)?.id === row.id) continue;
    const previous = Number(row.pending_reminders_sent ?? 0);
    await db
      .from("enrollments")
      .update({ pending_reminders_sent: previous + 1 })
      .eq("id", row.id)
      .eq("status", "pending")
      .eq("pending_reminders_sent", previous);
  }

  for (const row of [...newestByUser.values()].slice(0, 40)) {
    const previous = Number(row.pending_reminders_sent ?? 0);
    const n = previous + 1;

    // نحجز التذكير قبل الإرسال (لو جدولة تانية سبقتنا، الصف مش هيرجع).
    const { data: claimed } = await db
      .from("enrollments")
      .update({ pending_reminders_sent: n })
      .eq("id", row.id)
      .eq("status", "pending")
      .eq("pending_reminders_sent", previous)
      .select("id")
      .maybeSingle();
    if (!claimed) continue;

    const { data: profile } = await db
      .from("profiles")
      .select("full_name,email,country,role,is_internal,is_active")
      .eq("id", row.user_id as string)
      .maybeSingle();
    const p = profile as {
      full_name?: string | null;
      email?: string | null;
      country?: string | null;
      role?: string | null;
      is_internal?: boolean | null;
      is_active?: boolean | null;
    } | null;

    // حسابات الفريق والأدمن والموقوفة ما بيوصلهاش تذكيرات.
    if (!p || p.is_internal === true || p.is_active === false || ["admin", "super_admin"].includes(String(p.role ?? ""))) {
      await db.from("enrollments").update({ pending_reminders_sent: REMINDER_DAYS.length }).eq("id", row.id);
      skipped += 1;
      continue;
    }

    const course = String(row.station_title || row.course_title || "الكورس").trim();
    const { title, body } = reminderText(n, course);
    const whatsappUrl = await whatsappUrlForEnrollment(row, p.country ?? null);

    try {
      const { data: note, error: noteError } = await db
        .from("notifications")
        .insert({
          title,
          body,
          type: "announcement",
          action_url: `/api/enrollment-whatsapp?e=${row.id}`,
        })
        .select("id")
        .single();
      if (noteError || !note) throw noteError ?? new Error("NOTIFICATION_NOT_CREATED");
      await db.from("notification_recipients").insert({ notification_id: note.id, user_id: row.user_id });

      const email = String(p.email || row.student_email || "").trim();
      if (email && whatsappUrl) {
        const firstName = String(p.full_name || row.student_name || "").replace(/\s+/g, " ").trim().split(" ")[0] || "";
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
              buttonText: "إتمام الاشتراك على الواتساب",
              href: whatsappUrl,
            },
            firstName,
          ),
        });
        if (result && "error" in result && result.error) {
          throw new Error(String(result.error.message ?? result.error));
        }
      }
      sent += 1;
    } catch (err) {
      failed += 1;
      console.error("ENROLLMENT REMINDER ERROR:", row.id, err instanceof Error ? err.message : String(err));
    }
  }

  return NextResponse.json({ ok: true, due: due.length, sent, skipped, failed });
}

export async function POST() {
  return run();
}
