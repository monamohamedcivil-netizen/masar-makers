import { NextResponse } from "next/server";

import { notifyUserDevices } from "@/lib/push/notify";
import { createAdminClient } from "@/lib/supabase/server";

/*
 * إشعارات الطلاب على الموبايل (منى 31/12/2026): أي إشعار بيوصل لطالب على المنصة
 * (notification_recipients) بيتبعت كمان على موبايله لو فعّل الإشعارات.
 * بيناديه trigger push_student_notification في Supabase (pg_net) بنفس سر إشعارات الأدمن.
 */
export async function POST(request: Request) {
  const secret = (process.env.PUSH_WEBHOOK_SECRET ?? "").trim();
  if (!secret || request.headers.get("x-push-secret") !== secret) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }

  let body: { user_id?: unknown; notification_id?: unknown } = {};
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
  const userId = String(body.user_id ?? "");
  const notificationId = String(body.notification_id ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(userId) || !/^[0-9a-f-]{36}$/i.test(notificationId)) {
    return NextResponse.json({ ok: false }, { status: 400 });
  }

  const db = createAdminClient();
  const { data: note } = await db
    .from("notifications")
    .select("title, body, action_url, type")
    .eq("id", notificationId)
    .maybeSingle();
  if (!note?.title) return NextResponse.json({ ok: false }, { status: 404 });

  const actionUrl = String(note.action_url ?? "");
  await notifyUserDevices(db, userId, {
    title: String(note.title).slice(0, 120),
    body: String(note.body ?? "").slice(0, 160),
    url: actionUrl.startsWith("/") ? actionUrl : "/dashboard",
    tag: `mm-${notificationId.slice(0, 8)}`,
  });
  return NextResponse.json({ ok: true });
}
