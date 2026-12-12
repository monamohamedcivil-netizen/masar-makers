import "server-only";

import type { CertificateViewModel } from "@/lib/certificates/types";
import type { StudentCertificate } from "@/lib/queries/student-dashboard";
import { createAdminClient, createClient } from "@/lib/supabase/server";

/*
 * تكريمات الطلاب (جدول student_honors):
 * - الذهبي: بادج الامتنان + شهادة الامتنان.
 * - البرونزي: بادج التشجيع.
 * لا يظهر أي شيء للطالب قبل publish_at.
 */

export type HonorTier = "gold" | "bronze";

export type StudentHonor = {
  id: string;
  userId: string;
  tier: HonorTier;
  season: string;
  hasCertificate: boolean;
  certificateNumber: string | null;
  verificationCode: string;
  publishAt: string;
  issuedAt: string | null;
};

export const HONOR_BADGE: Record<HonorTier, { src: string; ar: string; en: string }> = {
  gold: { src: "/images/badges/gratitude-gold.webp", ar: "بادج الامتنان", en: "Gratitude badge" },
  bronze: { src: "/images/badges/encouragement-bronze.webp", ar: "بادج التشجيع", en: "Encouragement badge" },
};

export const GRATITUDE_TEMPLATE = "/certificates/templates/gratitude/gratitude-2026-12-20.webp";
export const GRATITUDE_TITLE_AR = "شهادة الامتنان";
export const GRATITUDE_TITLE_EN = "Certificate of Gratitude";

const SELECT = "id,user_id,tier,season,has_certificate,certificate_number,verification_code,publish_at,issued_at";

function toHonor(row: Record<string, unknown>): StudentHonor {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    tier: row.tier === "bronze" ? "bronze" : "gold",
    season: String(row.season ?? ""),
    hasCertificate: row.has_certificate === true,
    certificateNumber: (row.certificate_number as string | null) ?? null,
    verificationCode: String(row.verification_code),
    publishAt: String(row.publish_at),
    issuedAt: (row.issued_at as string | null) ?? null,
  };
}

/** تكريم الطالب الظاهر الآن (بعد موعد النشر). يرجع null لو مفيش أو الجدول مش موجود. */
export async function getPublishedHonor(userId: string): Promise<StudentHonor | null> {
  try {
    const { data, error } = await createAdminClient()
      .from("student_honors")
      .select(SELECT)
      .eq("user_id", userId)
      .lte("publish_at", new Date().toISOString())
      .order("season", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error || !data) return null;
    return toHonor(data as Record<string, unknown>);
  } catch {
    return null;
  }
}

/** شهادة الامتنان كعنصر في قائمة شهادات الطالب (تظهر دايمًا أول واحدة). */
export function honorToStudentCertificate(honor: StudentHonor): StudentCertificate | null {
  if (!honor.hasCertificate || !honor.issuedAt || !honor.certificateNumber) return null;
  return {
    id: honor.id,
    certificateNumber: honor.certificateNumber,
    courseTitle: GRATITUDE_TITLE_AR,
    issuedAt: honor.issuedAt,
    previewUrl: null,
    pdfUrl: null,
    primaryColor: "#F7B548",
    secondaryColor: "#07152E",
    isNew: false,
    kind: "gratitude",
  };
}

const ARABIC_RE = /[؀-ۿ]/;

function formatDate(value: string | null) {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "long", year: "numeric" }).format(d);
}

/*
 * بالـ id (صفحة الشهادة والطباعة): بصلاحيات المستخدم الحالي (RLS) — صاحبها أو الأدمن بس.
 * بكود التحقق (رابط الـ QR): عام زي شهادات الكورسات.
 */
async function honorRow(column: "id" | "verification_code", value: string) {
  const v = value?.trim();
  if (!v || !/^[0-9a-f-]{36}$/i.test(v)) return null;
  try {
    const db = column === "id" ? await createClient() : createAdminClient();
    const { data, error } = await db
      .from("student_honors")
      .select(SELECT)
      .eq(column, v)
      .maybeSingle();
    if (error || !data) return null;
    const honor = toHonor(data as Record<string, unknown>);
    // الشهادة لا تظهر قبل إصدارها.
    if (!honor.hasCertificate || !honor.issuedAt || !honor.certificateNumber) return null;
    return honor;
  } catch {
    return null;
  }
}

/** نموذج عرض شهادة الامتنان بنفس شكل شهادات الكورسات (الاسم الإنجليزي + QR + الرقم). */
export async function getGratitudeCertificate(
  by: { id: string } | { verificationCode: string },
): Promise<CertificateViewModel | null> {
  const honor = "id" in by ? await honorRow("id", by.id) : await honorRow("verification_code", by.verificationCode);
  if (!honor) return null;

  const { data: profile } = await createAdminClient()
    .from("profiles")
    .select("full_name,full_name_en")
    .eq("id", honor.userId)
    .maybeSingle();

  const clean = (v: unknown) => String(v ?? "").replace(/\s+/g, " ").trim();
  const en = clean(profile?.full_name_en);
  const fallback = clean(profile?.full_name);
  const name = en && !ARABIC_RE.test(en) ? en : fallback || "Student";

  const appUrl = process.env.NEXT_PUBLIC_APP_URL || "https://masarmakers.com";
  const verificationUrl = `${appUrl}/verify/${honor.verificationCode}`;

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
    templateImage: GRATITUDE_TEMPLATE,
    verificationUrl,
    qrValue: verificationUrl,
    pdfUrl: null,
    previewUrl: null,
    metadata: { kind: "gratitude", season: honor.season },
    layout: "gratitude",
  };
}
