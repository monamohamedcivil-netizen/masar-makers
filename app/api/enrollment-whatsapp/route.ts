import { NextResponse, type NextRequest } from "next/server";

import { loadStudentInterests } from "@/lib/enrollment/reminder-data";
import { buildInterestWhatsappUrl } from "@/lib/enrollment/whatsapp-message";
import { createAdminClient, createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/*
 * إشعارات «أكمل اشتراكك» بتفتح الرابط ده: بيجهّز رسالة واتساب فيها كل الكورسات
 * اللي الطالب كان مهتم بيها ويحوّله لها (منى 25/12/2026).
 */
export async function GET(request: NextRequest) {
  const back = new URL("/dashboard", request.url);

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    const login = new URL("/login", request.url);
    login.searchParams.set("next", `${request.nextUrl.pathname}${request.nextUrl.search}`);
    return NextResponse.redirect(login);
  }

  const db = createAdminClient();
  const interest = (await loadStudentInterests(db, [user.id])).get(user.id);
  // العادي: الكورسات اللي لسه «قيد المراجعة» بس. ?all=1 (التذكير لمرة واحدة): كمان المرفوضة.
  const courses = request.nextUrl.searchParams.get("all") === "1" ? interest?.courses : interest?.pendingCourses;
  if (!courses || courses.length === 0) return NextResponse.redirect(back);

  const { data: profile } = await db
    .from("profiles")
    .select("full_name,email,country")
    .eq("id", user.id)
    .maybeSingle();
  const p = profile as { full_name?: string | null; email?: string | null; country?: string | null } | null;

  const url = buildInterestWhatsappUrl({
    number: process.env.NEXT_PUBLIC_WHATSAPP_NUMBER?.trim() || "",
    studentName: String(p?.full_name ?? "").trim(),
    studentEmail: String(p?.email ?? user.email ?? "").trim(),
    studentCountry: p?.country ?? null,
    courses,
  });

  return NextResponse.redirect(url ?? back.toString());
}
