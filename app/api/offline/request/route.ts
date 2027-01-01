import { NextResponse } from "next/server";

import { createAdminClient } from "@/lib/supabase/server";
import { getOfflineViewer, offlineFeatureEnabledFor } from "@/lib/offline/server";

export const dynamic = "force-dynamic";

/*
 * الطالب ضغط «طلب تفعيل المحاضرات أوفلاين» (قبل ما الواتساب يفتح):
 * بيتسجل وقت الطلب علشان يظهر في أول جدول «الاشتراكات الأوفلاين»، ويوصل للأدمن إشعار.
 * نفس الطالب خلال 10 دقايق = طلب واحد (من غير إشعار تاني).
 */
export async function POST() {
  const viewer = await getOfflineViewer();
  if (!viewer) return NextResponse.json({ ok: false }, { status: 401 });
  if (!offlineFeatureEnabledFor(viewer)) return NextResponse.json({ ok: false }, { status: 403 });

  const db = createAdminClient();
  const now = new Date();
  const { data: existing } = await db
    .from("offline_subscriptions")
    .select("requested_at,request_dismissed_at,status,expires_at")
    .eq("user_id", viewer.userId)
    .maybeSingle();

  const recent =
    existing?.requested_at &&
    now.getTime() - new Date(String(existing.requested_at)).getTime() < 10 * 60 * 1000 &&
    !(existing.request_dismissed_at && new Date(String(existing.request_dismissed_at)) >= new Date(String(existing.requested_at)));
  if (recent) return NextResponse.json({ ok: true });

  const { error } = existing
    ? await db.from("offline_subscriptions").update({ requested_at: now.toISOString(), updated_at: now.toISOString() }).eq("user_id", viewer.userId)
    : await db.from("offline_subscriptions").insert({ user_id: viewer.userId, requested_at: now.toISOString() });
  if (error) {
    console.error("OFFLINE REQUEST SAVE FAILED", viewer.userId, error.message);
    return NextResponse.json({ ok: false }, { status: 500 });
  }

  const renewal = existing?.status === "active";
  await db
    .rpc("create_admin_event_notification", {
      p_title: renewal ? "طلب تجديد المحاضرات أوفلاين" : "طلب تفعيل المحاضرات أوفلاين",
      p_body: `${viewer.fullName || viewer.email} ضغط «طلب تفعيل المحاضرات أوفلاين» وتم تحويله للواتساب.`,
      p_type: "admin_offline_request",
      p_action_url: "/admin/students/enrollment-requests/offline",
    })
    .then(({ error: notifyError }) => {
      if (notifyError) console.error("OFFLINE REQUEST NOTIFY FAILED", notifyError.message);
    });

  return NextResponse.json({ ok: true });
}
