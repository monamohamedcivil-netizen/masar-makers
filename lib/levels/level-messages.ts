import "server-only";

import { resend } from "@/lib/email/resend";
import { OWNER_EMAIL } from "@/lib/email/senders";
import { createAdminClient } from "@/lib/supabase/server";

import { levelInfo, levelRank, nextLevelFor, type MasarLevelName } from "./levels-shared";

/*
 * رسائل مستويات الاحتراف (منى 31/12/2026)، بالعربية الفصحى:
 * - «levelup»: تهنئة لما الطالب يوصل لمستوى جديد بعد Explorer (إشعار + إيميل والشارة جوه الإيميل ومرفقة).
 * - «newyear»: رسالة السنة الجديدة لمرة واحدة بمستوى الطالب الحالي وتشجيع للمستوى اللي بعده.
 * الإشعار والإيميل بيفتحوا /dashboard?badge=level (نافذة الشارة في صفحة الطالب).
 */
export type LevelMessageKind = "levelup" | "newyear";

type DB = ReturnType<typeof createAdminClient>;

const HTML_ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const esc = (v: string) => v.replace(/[&<>"']/g, (c) => HTML_ESCAPES[c] ?? c);

export function firstNameOf(fullName: string | null | undefined) {
  return String(fullName ?? "").replace(/\s+/g, " ").trim().split(" ")[0] || "";
}

/** نص الرسالة (نفسه للإشعار والإيميل). */
export function levelMessageText(kind: LevelMessageKind, input: { firstName: string; level: MasarLevelName; points: number }) {
  const { firstName, level, points } = input;
  const next = nextLevelFor(level, points);
  const nextLine = next
    ? `ويتبقى لك ${next.remaining} نقطة للوصول إلى مستوى ${next.name}.`
    : "أصبحت قدوة لزملائك، ونتطلع إلى مواصلة المسيرة معك.";

  if (kind === "levelup") {
    return {
      title: `تهانينا! حصلت على شارة ${level} 🏅`,
      subject: `تهانينا! حصلت على شارة ${level} 🏅 | Masar Makers`,
      paragraphs: [
        `مبارك${firstName ? ` يا ${firstName}` : ""}،`,
        `لقد وصلت إلى مستوى ${level} في رحلتك على منصة Masar Makers بعد أن جمعت ${points} نقطة.`,
        `نفخر بالتزامك واجتهادك، ${nextLine}`,
      ],
    };
  }

  // رسالة السنة الجديدة 2027.
  const greeting = `عام سعيد${firstName ? ` يا ${firstName}` : ""} 🎉`;
  let body: string[];
  if (!next) {
    body = [
      `نستقبل عام 2027 ونحن فخورون بما حققته معنا؛ فقد بلغت مستوى ${level} بعد أن جمعت ${points} نقطة.`,
      "أصبحت قدوة لزملائك، ونتطلع إلى مواصلة المسيرة معك هذا العام.",
    ];
  } else if (points <= 0) {
    body = [
      `نستقبل عام 2027 وأنت في بداية رحلتك معنا بمستوى ${level}.`,
      `يتبقى لك ${next.remaining} نقطة للوصول إلى مستوى ${next.name}؛ فلنجعل هذا العام عام انطلاقتك.`,
    ];
  } else {
    body = [
      `نستقبل عام 2027 ونحن فخورون بما حققته معنا؛ فقد وصلت إلى مستوى ${level} بعد أن جمعت ${points} نقطة.`,
      `يتبقى لك ${next.remaining} نقطة فقط للوصول إلى مستوى ${next.name}؛ فلنجعل هذا العام عام الإنجاز والارتقاء.`,
    ];
  }
  return {
    title: `كل عام وأنت بخير 🎉 أنت في مستوى ${level}`,
    subject: `كل عام وأنت بخير 🎉 أنت في مستوى ${level} | Masar Makers`,
    paragraphs: [greeting, ...body, "نتمنى لك عامًا مليئًا بالنجاح والتميز."],
  };
}

export function buildLevelEmailHtml(paragraphs: string[], buttonUrl: string, level: MasarLevelName) {
  const [first, ...rest] = paragraphs;
  return `
      <div dir="rtl" style="margin:0;padding:0;background:#f4f6f9;font-family:Arial,Tahoma,sans-serif;">
        <div style="max-width:600px;margin:0 auto;padding:35px 20px;">
          <div style="background:#07152E;border-radius:18px 18px 0 0;padding:28px;text-align:center;" bgcolor="#07152E">
            <h1 style="margin:0;color:#ffffff;font-size:28px;">Masar <span style="color:#F7B548;">Makers</span></h1>
            <p style="margin:8px 0 0;color:#F7B548;font-size:14px;">لا تتعلم كورس فقط... ابنِ مسيرتك المهنية</p>
          </div>
          <div style="background:#ffffff;padding:38px 30px;text-align:center;border:1px solid #e6e9ee;border-top:none;">
            <img src="cid:level-badge" alt="${esc(level)}" width="200" style="display:block;margin:0 auto 20px;width:200px;height:auto;" />
            <h2 style="color:#07152E;margin:0 0 16px;font-size:23px;">${esc(first ?? "")}</h2>
            ${rest
              .map((line) => `<p style="color:#475569;font-size:16px;line-height:1.9;margin:0 0 12px;">${esc(line)}</p>`)
              .join("")}
            <a href="${buttonUrl}" style="display:inline-block;margin-top:16px;background:#F7B548;color:#07152E;text-decoration:none;font-size:16px;font-weight:bold;padding:14px 34px;border-radius:10px;">عرض شارتي</a>
            <p style="color:#94a3b8;font-size:12px;line-height:1.7;margin:30px 0 0;">الشارة مرفقة في هذه الرسالة، ويمكنك تنزيلها على جهازك.<br />إذا كان لديك أي استفسار، يسعدنا تواصلك بالرد على هذه الرسالة.</p>
          </div>
          <div style="text-align:center;padding:20px;color:#64748b;font-size:12px;">© Masar Makers<br />Professional Learning Journeys</div>
        </div>
      </div>
    `;
}

/** يبعت الإشعار والإيميل لطالب واحد. بيرجّع true لو الاتنين نجحوا. */
export async function sendLevelMessage(
  db: DB,
  kind: LevelMessageKind,
  student: { userId: string; fullName: string | null; email: string | null; level: MasarLevelName; points: number },
): Promise<boolean> {
  const firstName = firstNameOf(student.fullName);
  const text = levelMessageText(kind, { firstName, level: student.level, points: student.points });
  let ok = true;

  try {
    const { data: note, error } = await db
      .from("notifications")
      .insert({
        title: text.title,
        body: text.paragraphs.join("\n"),
        type: "announcement",
        action_url: "/dashboard?badge=level",
      })
      .select("id")
      .single();
    if (error || !note) throw error ?? new Error("NOTIFICATION_NOT_CREATED");
    const { error: recipientError } = await db
      .from("notification_recipients")
      .insert({ notification_id: note.id, user_id: student.userId });
    if (recipientError) throw recipientError;
  } catch (error) {
    ok = false;
    console.error("LEVEL NOTIFICATION FAILED", student.userId, error);
  }

  if (student.email) {
    try {
      const appUrl = process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "") || "https://masarmakers.com";
      const info = levelInfo(student.level);
      const { error } = await resend.emails.send({
        from: "Masar Makers Team <team@masarmakers.com>",
        to: student.email,
        replyTo: OWNER_EMAIL,
        subject: text.subject,
        attachments: [
          // الشارة جوه الإيميل (cid) علشان تظهر حتى لو Outlook/Hotmail قافل الصور الخارجية، ومرفقة كمان بحجمها الكامل.
          { filename: `${info.name.toLowerCase()}-badge.png`, path: `${appUrl}${info.emailBadge}`, contentId: "level-badge" },
          { filename: `Masar-Makers-${info.name}-Badge.png`, path: `${appUrl}${info.badge}` },
        ],
        html: buildLevelEmailHtml(text.paragraphs, `${appUrl}/dashboard?badge=level`, student.level),
      });
      if (error) throw error;
    } catch (error) {
      ok = false;
      console.error("LEVEL EMAIL FAILED", student.userId, error);
    }
  }

  return ok;
}

type LevelProfile = {
  id: string;
  full_name: string | null;
  email: string | null;
  role: string | null;
  is_internal: boolean | null;
  is_active: boolean | null;
  masar_level: string | null;
  masar_level_congratulated: string | null;
};

/** حسابات الفريق والأدمن والموقوفة ما بيوصلهاش رسائل المستويات. */
export function canReceiveLevelMessages(profile: Pick<LevelProfile, "role" | "is_internal" | "is_active"> | undefined) {
  return !!profile && profile.is_internal !== true && profile.is_active !== false && !["admin", "super_admin"].includes(String(profile.role ?? ""));
}

export async function loadLevelProfiles(db: DB, userIds: string[]) {
  const map = new Map<string, LevelProfile>();
  for (let i = 0; i < userIds.length; i += 200) {
    const { data } = await db
      .from("profiles")
      .select("id,full_name,email,role,is_internal,is_active,masar_level,masar_level_congratulated")
      .in("id", userIds.slice(i, i + 200));
    for (const row of (data ?? []) as LevelProfile[]) map.set(row.id, row);
  }
  return map;
}

/*
 * بيتنادى بعد حساب المستوى: صفحة الطالب، أو جدول الطلاب، أو التحقق الشهري يوم 1 الساعة 10 الصبح:
 * - يحدّث profiles.masar_level لو اتغير.
 * - لو الطالب طلع مستوى أعلى من آخر تهنئة (وبعد Explorer)، يبعت التهنئة مرة واحدة.
 *   الحسابات اللي آخر تهنئة عندها فاضية (قبل رسالة السنة الجديدة) بيتحدّث مستواها بس من غير تهنئة.
 */
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function syncMasarLevels(entries: Array<{ userId: string; level: MasarLevelName; points: number }>) {
  if (entries.length === 0) return;
  const db = createAdminClient();
  const profiles = await loadLevelProfiles(db, [...new Set(entries.map((entry) => entry.userId))]);

  for (const entry of entries) {
    const profile = profiles.get(entry.userId);
    if (!profile) continue;

    if (profile.masar_level !== entry.level) {
      const { error } = await db.from("profiles").update({ masar_level: entry.level }).eq("id", entry.userId);
      if (error) console.error("SAVE LEVEL FAILED", entry.userId, error.message);
    }

    const congratulated = profile.masar_level_congratulated;
    if (
      congratulated === null ||
      levelRank(entry.level) < 1 ||
      levelRank(entry.level) <= levelRank(congratulated) ||
      !canReceiveLevelMessages(profile)
    ) {
      continue;
    }

    // حجز التهنئة قبل الإرسال (لو الصفحة اتفتحت مرتين مع بعض، واحدة بس اللي تبعت).
    const { data: claimed, error: claimError } = await db
      .from("profiles")
      .update({ masar_level_congratulated: entry.level })
      .eq("id", entry.userId)
      .eq("masar_level_congratulated", congratulated)
      .select("id");
    if (claimError) console.error("CLAIM CONGRATS FAILED", entry.userId, claimError.message);
    if (!claimed || claimed.length === 0) continue;

    await sendLevelMessage(db, "levelup", {
      userId: entry.userId,
      fullName: profile.full_name,
      email: profile.email,
      level: entry.level,
      points: entry.points,
    });
    await pause(500); // حد Resend حوالي طلبين في الثانية.
  }
}
