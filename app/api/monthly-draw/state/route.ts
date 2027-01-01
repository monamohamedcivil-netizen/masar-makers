import { NextResponse } from "next/server";

import { getPublicMonthlyDrawState } from "@/lib/public/monthly-draws";

export const dynamic = "force-dynamic";

/*
 * حالة السحب الشهري العامة (نفس النتيجة لكل الزوار) — رابط ثابت (منى 1/1/2027).
 * نافذة السحب وشريط الصفحة الرئيسية بيسألوا هنا بدل Server Action،
 * لأن الـ Server Action بيتغير رقمه مع كل نشر جديد، فالصفحات المفتوحة قبل النشر
 * كانت بتفشل وقت السحب (سحب يناير 2027: العد التنازلي ما ظهرش).
 * مش بيمر على تسجيل الدخول (proxy.ts بيستثنيه)، وبيستخدم نفس الذاكرة المؤقتة.
 */
export async function GET() {
  const state = await getPublicMonthlyDrawState();
  return NextResponse.json({ state }, { headers: { "Cache-Control": "no-store" } });
}
