/* جمهور الإرسال الجماعي (ملف مشترك للعميل والسيرفر). */

export type AudienceSegment = "students" | "students_trainers" | "everyone";

export const AUDIENCE_SEGMENT_LABEL: Record<AudienceSegment, string> = {
  students: "الطلاب فقط",
  students_trainers: "الطلاب والمدربين",
  everyone: "الجميع (يشمل فريق MM)",
};

export function toAudienceSegment(value: unknown): AudienceSegment {
  return value === "students" || value === "students_trainers"
    ? value
    : "everyone";
}
