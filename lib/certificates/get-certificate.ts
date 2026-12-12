import { resolveCourseTemplate } from "@/lib/certificates/template-images";
import { getGratitudeCertificate } from "@/lib/honors/honors";
import { createAdminClient, createClient } from "@/lib/supabase/server";

import { getStudentRegistrationInfo } from "@/lib/students/registration-info";

import type { CertificateViewModel } from "./types";

const ARABIC_RE = /[\u0600-\u06FF]/;

/*
 * الشهادة تعرض الاسم الإنجليزي دائمًا: لو الاسم المحفوظ فاضي أو عربي
 * نقرأ الاسم الإنجليزي من بيانات تسجيل الطالب.
 */
async function pickEnglishName(data: {
  user_id?: string | null;
  student_name_on_certificate?: string | null;
  student_name_en?: string | null;
  student_name?: string | null;
}): Promise<string> {
  const stored =
    data.student_name_on_certificate?.trim() ||
    data.student_name_en?.trim() ||
    "";

  if (stored && !ARABIC_RE.test(stored)) return stored;

  if (data.user_id) {
    const info = await getStudentRegistrationInfo([data.user_id]);
    const nameEn = info.get(data.user_id)?.nameEn?.trim();

    if (nameEn) return nameEn;
  }

  return stored || data.student_name?.trim() || "Student";
}

function getCertificateFileCode(
  certificateType: string | null | undefined,
): "F" | "A" {
  return certificateType === "fundamental" ? "F" : "A";
}

function formatCertificateDate(
  value: string | null | undefined,
) {
  if (!value) return "";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  }).format(date);
}

export async function getCertificate(
  certificateId: string,
): Promise<CertificateViewModel | null> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("certificates")
    .select(`
      *,
      courses(
        slug,
        course_code
      )
    `)
    .eq("id", certificateId)
    .maybeSingle();

  if (error || !data) {
    // شهادة الامتنان (من جدول التكريمات) بنفس مسارات العرض والطباعة.
    return getGratitudeCertificate({ id: certificateId });
  }

  const courseCode =
    data.courses?.course_code?.trim().toLowerCase() ||
    data.courses?.slug?.trim().toLowerCase() ||
    "default";

  const certificateFileCode =
    getCertificateFileCode(
      data.certificate_type,
    );

  const appUrl =
    process.env.NEXT_PUBLIC_APP_URL ||
    "http://localhost:3000";

  const verificationUrl =
    `${appUrl}/verify/${data.verification_code}`;

  /*
   * الاسم النهائي الذي سيظهر على الشهادة.
   *
   * الأولوية:
   * 1) الاسم المحفوظ خصيصًا للشهادة.
   * 2) الاسم الإنجليزي للطالب.
   * 3) الاسم العادي كـ fallback للشهادات القديمة.
   */
  const certificateStudentName =
    await pickEnglishName(data);

  return {
    id: data.id,

    certificateNumber:
      data.certificate_number,

    /*
     * مهم:
     * studentName هو الاسم الذي تستخدمه
     * واجهة رسم الشهادة حاليًا.
     *
     * لذلك نرسل إليها الاسم الإنجليزي النهائي
     * بدل student_name العربي.
     */
    studentName:
      certificateStudentName,

    studentNameEn:
      certificateStudentName,

    courseTitle:
      data.course_title,

    courseTitleEn:
      data.course_title_en,

    courseSlug:
      data.courses?.slug ??
      "default",

    certificateType:
      data.certificate_type,

    issueDate:
      formatCertificateDate(
        data.issue_date ??
        data.issued_at,
      ),

    verificationCode:
      data.verification_code,

    pdfUrl:
      data.pdf_url,

    previewUrl:
      data.preview_url,

    templateImage: await resolveCourseTemplate(
      data.course_id,
      courseCode,
      certificateFileCode,
    ),

    verificationUrl,

    qrValue:
      verificationUrl,

    metadata:
      data.metadata ?? {},
  };
}

/**
 * يستخدم فقط في صفحة التحقق العامة من الشهادة.
 *
 * نقرأ الشهادة من السيرفر باستخدام Service Role حتى يستطيع
 * أي شخص فتح رابط الـ QR بدون تسجيل دخول، مع البحث بكود
 * التحقق المحدد فقط.
 */
export async function getCertificateByVerificationCode(
  verificationCode: string,
): Promise<CertificateViewModel | null> {
  const normalizedCode =
    verificationCode?.trim();

  if (!normalizedCode) {
    return null;
  }

  const supabase = createAdminClient();

  const { data, error } = await supabase
    .from("certificates")
    .select(`
      *,
      courses(
        slug,
        course_code
      )
    `)
    .eq("verification_code", normalizedCode)
    .maybeSingle();

  if (error || !data) {
    return getGratitudeCertificate({ verificationCode: normalizedCode });
  }

  const courseCode =
    data.courses?.course_code?.trim().toLowerCase() ||
    data.courses?.slug?.trim().toLowerCase() ||
    "default";

  const certificateFileCode =
    getCertificateFileCode(
      data.certificate_type,
    );

  const appUrl =
    process.env.NEXT_PUBLIC_APP_URL ||
    "http://localhost:3000";

  const verificationUrl =
    `${appUrl}/verify/${data.verification_code}`;

  const certificateStudentName =
    await pickEnglishName(data);

  return {
    id: data.id,

    certificateNumber:
      data.certificate_number,

    studentName:
      certificateStudentName,

    studentNameEn:
      certificateStudentName,

    courseTitle:
      data.course_title,

    courseTitleEn:
      data.course_title_en,

    courseSlug:
      data.courses?.slug ??
      "default",

    certificateType:
      data.certificate_type,

    issueDate:
      formatCertificateDate(
        data.issue_date ??
        data.issued_at,
      ),

    verificationCode:
      data.verification_code,

    pdfUrl:
      data.pdf_url,

    previewUrl:
      data.preview_url,

    templateImage: await resolveCourseTemplate(
      data.course_id,
      courseCode,
      certificateFileCode,
    ),

    verificationUrl,

    qrValue:
      verificationUrl,

    metadata:
      data.metadata ?? {},
  };
}