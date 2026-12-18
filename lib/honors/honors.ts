import "server-only";

import type { CertificateViewModel } from "@/lib/certificates/types";
import type { StudentCertificate } from "@/lib/queries/student-dashboard";
import { createAdminClient, createClient } from "@/lib/supabase/server";

/*
 * تكريمات الطلاب (جدول student_honors):
 * - الذهبي: البادج الذهبي + شهادة الامتنان.
 * - البرونزي: البادج البرونزي.
 * - الوفاء (kind = loyalty): «شهادة الوفاء والامتنان» بصورة جاهزة بالاسم (image_path)، من غير بادج،
 *   وبتظهر دايمًا أول شهادة، وبعدها شهادة الامتنان، وبعدها شهادات الكورسات.
 * لا يظهر أي شيء للطالب قبل publish_at.
 * شهادة الامتنان: صورة القالب فاضية، والسيستم بيكتب الاسم الإنجليزي والتاريخ ورقم الشهادة والـ QR.
 */

export type HonorTier = "gold" | "bronze";
export type HonorKind = "gratitude" | "loyalty";

export type StudentHonor = {
  id: string;
  userId: string;
  tier: HonorTier;
  kind: HonorKind;
  imagePath: string | null;
  season: string;
  hasCertificate: boolean;
  certificateNumber: string | null;
  verificationCode: string;
  publishAt: string;
  issuedAt: string | null;
  reason: string | null;
  templateId: string | null;
};

export const HONOR_BADGE: Record<HonorTier, { src: string; ar: string; en: string }> = {
  gold: { src: "/images/badges/gold-badge.webp", ar: "البادج الذهبي", en: "Gold badge" },
  bronze: { src: "/images/badges/bronze-badge.webp", ar: "البادج البرونزي", en: "Bronze badge" },
};

export const LOYALTY_TITLE_AR = "شهادة الوفاء والامتنان";
export const LOYALTY_TITLE_EN = "Certificate of Loyalty & Gratitude";

/** القالب الافتراضي لو الشهادة مش مربوطة بقالب. */
export const GRATITUDE_DEFAULT_TEMPLATE = "/certificates/templates/gratitude/gratitude-blank.webp";
export const GRATITUDE_TITLE_AR = "شهادة الامتنان";
export const GRATITUDE_TITLE_EN = "Certificate of Gratitude";

const SELECT_BASE = "id,user_id,tier,season,has_certificate,certificate_number,verification_code,publish_at,issued_at";
const SELECT_FULL = `${SELECT_BASE},reason,template_id`;
const SELECT_V3 = `${SELECT_FULL},kind,image_path`;
/** من الأحدث للأقدم: لو عمود معيّن لسه ما اتضافش نجرب الأبسط. */
const SELECTS = [SELECT_V3, SELECT_FULL, SELECT_BASE];

function toHonor(row: Record<string, unknown>): StudentHonor {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    tier: row.tier === "bronze" ? "bronze" : "gold",
    kind: row.kind === "loyalty" ? "loyalty" : "gratitude",
    imagePath: (row.image_path as string | null) ?? null,
    season: String(row.season ?? ""),
    hasCertificate: row.has_certificate === true,
    certificateNumber: (row.certificate_number as string | null) ?? null,
    verificationCode: String(row.verification_code),
    publishAt: String(row.publish_at),
    issuedAt: (row.issued_at as string | null) ?? null,
    reason: (row.reason as string | null) ?? null,
    templateId: (row.template_id as string | null) ?? null,
  };
}

/** رابط صورة القالب: صورة داخل الموقع، أو صورة مرفوعة بتتعرض من الموقع نفسه (علشان تحميل الـ PDF يشتغل). */
export function gratitudeTemplateUrl(template: { id: string; image_path: string } | null | undefined) {
  if (!template?.image_path) return GRATITUDE_DEFAULT_TEMPLATE;
  return template.image_path.startsWith("/")
    ? template.image_path
    : `/api/certificates/gratitude-template/${template.id}`;
}

/** كل تكريمات الطالب الظاهرة الآن (بعد موعد النشر)، الأحدث أولًا. */
export async function getPublishedHonors(userId: string): Promise<StudentHonor[]> {
  const db = createAdminClient();
  const now = new Date().toISOString();
  for (const select of SELECTS) {
    try {
      const { data, error } = await db
        .from("student_honors")
        .select(select)
        .eq("user_id", userId)
        .lte("publish_at", now)
        .order("publish_at", { ascending: false });
      if (error) continue;
      return ((data ?? []) as unknown as Array<Record<string, unknown>>).map(toHonor);
    } catch {
      // نجرب الاستعلام الأبسط (لو أعمدة القالب/السبب لسه ما اتضافتش).
    }
  }
  return [];
}

/** البادج اللي يظهر للطالب: الذهبي لو عنده، وإلا البرونزي (شهادة الوفاء مالهاش بادج). */
export function honorBadgeTier(honors: StudentHonor[]): HonorTier | null {
  const badges = honors.filter((h) => h.kind !== "loyalty");
  if (badges.some((h) => h.tier === "gold")) return "gold";
  if (badges.some((h) => h.tier === "bronze")) return "bronze";
  return null;
}

/** شهادة الامتنان كعنصر في قائمة شهادات الطالب (بتظهر دايمًا قبل شهادات الكورسات). */
export function honorToStudentCertificate(honor: StudentHonor): StudentCertificate | null {
  if (!honor.hasCertificate || !honor.issuedAt || !honor.certificateNumber) return null;
  const loyalty = honor.kind === "loyalty";
  return {
    id: honor.id,
    certificateNumber: honor.certificateNumber,
    courseTitle: loyalty ? LOYALTY_TITLE_AR : GRATITUDE_TITLE_AR,
    issuedAt: honor.issuedAt,
    previewUrl: null,
    pdfUrl: null,
    primaryColor: "#F7B548",
    secondaryColor: "#07152E",
    isNew: false,
    kind: loyalty ? "loyalty" : "gratitude",
  };
}

const ARABIC_RE = /[؀-ۿ]/;

function formatDate(value: string | null) {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Riyadh",
  }).format(d);
}

/** التاريخ اللي بيتكتب على الشهادة بنفس شكل التصميم: 2026 - 12 - 20 */
export function formatGratitudeDate(value: string | null) {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  const parts: Record<string, string> = {};
  for (const p of new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: "Asia/Riyadh",
  }).formatToParts(d)) {
    parts[p.type] = p.value;
  }
  return `${parts.year} - ${parts.month} - ${parts.day}`;
}

/*
 * بالـ id (صفحة الشهادة والطباعة): بصلاحيات المستخدم الحالي (RLS) — صاحبها أو الأدمن بس.
 * بكود التحقق (رابط الـ QR): عام زي شهادات الكورسات.
 */
async function honorRow(column: "id" | "verification_code", value: string) {
  const v = value?.trim();
  if (!v || !/^[0-9a-f-]{36}$/i.test(v)) return null;
  const db = column === "id" ? await createClient() : createAdminClient();
  for (const select of SELECTS) {
    try {
      const { data, error } = await db.from("student_honors").select(select).eq(column, v).maybeSingle();
      if (error) continue;
      if (!data) return null;
      const honor = toHonor(data as unknown as Record<string, unknown>);
      // الشهادة لا تظهر قبل إصدارها.
      if (!honor.hasCertificate || !honor.issuedAt || !honor.certificateNumber) return null;
      return honor;
    } catch {
      // نجرب الاستعلام الأبسط.
    }
  }
  return null;
}

/** نموذج عرض شهادة الامتنان بنفس شكل شهادات الكورسات (الاسم الإنجليزي + التاريخ + QR + الرقم). */
export async function getGratitudeCertificate(
  by: { id: string } | { verificationCode: string },
): Promise<CertificateViewModel | null> {
  const honor = "id" in by ? await honorRow("id", by.id) : await honorRow("verification_code", by.verificationCode);
  if (!honor) return null;
  if (!honor.userId || honor.userId === "null") return null;

  const admin = createAdminClient();
  const { data: profile } = await admin
    .from("profiles")
    .select("full_name,full_name_en")
    .eq("id", honor.userId)
    .maybeSingle();

  let template: { id: string; image_path: string } | null = null;
  if (honor.templateId) {
    const { data } = await admin
      .from("gratitude_certificate_templates")
      .select("id,image_path")
      .eq("id", honor.templateId)
      .maybeSingle();
    template = (data as { id: string; image_path: string } | null) ?? null;
  }

  const clean = (v: unknown) => String(v ?? "").replace(/\s+/g, " ").trim();
  const en = clean(profile?.full_name_en);
  const fallback = clean(profile?.full_name);
  const name = en && !ARABIC_RE.test(en) ? en : fallback || "Student";

  const appUrl = process.env.NEXT_PUBLIC_APP_URL || "https://masarmakers.com";
  const verificationUrl = `${appUrl}/verify/${honor.verificationCode}`;

  // شهادة الوفاء والامتنان: صورة جاهزة بالاسم، بتتعرض زي ما هي.
  if (honor.kind === "loyalty" && honor.imagePath) {
    return {
      id: honor.id,
      certificateNumber: honor.certificateNumber ?? "",
      studentName: name,
      studentNameEn: name,
      courseTitle: LOYALTY_TITLE_AR,
      courseTitleEn: LOYALTY_TITLE_EN,
      courseSlug: "loyalty",
      certificateType: "integrated",
      issueDate: formatDate(honor.issuedAt),
      verificationCode: honor.verificationCode,
      templateImage: honor.imagePath,
      verificationUrl,
      qrValue: verificationUrl,
      pdfUrl: null,
      previewUrl: null,
      metadata: { kind: "loyalty", season: honor.season, reason: honor.reason },
      layout: "loyalty",
    };
  }

  return {
    id: honor.id,
    certificateNumber: honor.certificateNumber ?? "",
    studentName: name,
    studentNameEn: name,
    courseTitle: GRATITUDE_TITLE_AR,
    courseTitleEn: GRATITUDE_TITLE_EN,
    courseSlug: "gratitude",
    certificateType: "integrated",
    issueDate: formatDate(honor.issuedAt),
    verificationCode: honor.verificationCode,
    templateImage: gratitudeTemplateUrl(template),
    verificationUrl,
    qrValue: verificationUrl,
    pdfUrl: null,
    previewUrl: null,
    metadata: {
      kind: "gratitude",
      season: honor.season,
      reason: honor.reason,
      dateOnCertificate: formatGratitudeDate(honor.issuedAt),
    },
    layout: "gratitude",
  };
}
