import "server-only";

import { createAdminClient } from "@/lib/supabase/server";

import { buildEnrollmentWhatsappUrl } from "./whatsapp-message";

export type PendingEnrollmentRow = {
  id: string;
  user_id: string | null;
  status: string;
  journey_type: string | null;
  student_name: string | null;
  student_email: string | null;
  course_title: string | null;
  station_title: string | null;
  action_title: string | null;
  pending_since: string | null;
  pending_reminders_sent: number | null;
};

export const PENDING_ENROLLMENT_COLUMNS =
  "id,user_id,status,journey_type,student_name,student_email,course_title,station_title,action_title,pending_since,pending_reminders_sent";

/** رابط واتساب جاهز لطلب اشتراك (بيانات الطالب من الطلب نفسه + دولته من حسابه). */
export async function whatsappUrlForEnrollment(row: PendingEnrollmentRow, country?: string | null) {
  const number = process.env.NEXT_PUBLIC_WHATSAPP_NUMBER?.trim() || "";
  const courseTitle = String(row.station_title || row.course_title || "").trim();

  let resolvedCountry = country ?? null;
  if (country === undefined) {
    if (row.user_id) {
      const { data } = await createAdminClient()
        .from("profiles")
        .select("country")
        .eq("id", row.user_id)
        .maybeSingle();
      resolvedCountry = (data as { country?: string | null } | null)?.country ?? null;
    }
  }

  return buildEnrollmentWhatsappUrl({
    number,
    enrollmentId: row.id,
    studentName: String(row.student_name ?? "").trim(),
    studentEmail: String(row.student_email ?? "").trim(),
    studentCountry: resolvedCountry,
    courseTitle,
    journeyType: row.journey_type,
    itemTitle: row.action_title,
  });
}
