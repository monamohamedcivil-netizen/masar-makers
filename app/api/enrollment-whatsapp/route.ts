import { NextResponse, type NextRequest } from "next/server";

import { PENDING_ENROLLMENT_COLUMNS, whatsappUrlForEnrollment, type PendingEnrollmentRow } from "@/lib/enrollment/reminder-data";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/*
 * إشعار «أكمل اشتراكك» على المنصة بيفتح الرابط ده: بيتأكد إن الطلب بتاع الطالب نفسه
 * وبيحوّله لرسالة الواتساب الجاهزة (منى 25/12/2026).
 */
export async function GET(request: NextRequest) {
  const enrollmentId = request.nextUrl.searchParams.get("e")?.trim() ?? "";
  const back = new URL("/dashboard", request.url);
  if (!/^[0-9a-f-]{36}$/i.test(enrollmentId)) return NextResponse.redirect(back);

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    const login = new URL("/login", request.url);
    login.searchParams.set("next", `${request.nextUrl.pathname}${request.nextUrl.search}`);
    return NextResponse.redirect(login);
  }

  const { data } = await supabase
    .from("enrollments")
    .select(PENDING_ENROLLMENT_COLUMNS)
    .eq("id", enrollmentId)
    .eq("user_id", user.id)
    .maybeSingle();

  const row = data as PendingEnrollmentRow | null;
  if (!row || row.status !== "pending") return NextResponse.redirect(back);

  const url = await whatsappUrlForEnrollment(row);
  return NextResponse.redirect(url ?? back.toString());
}
