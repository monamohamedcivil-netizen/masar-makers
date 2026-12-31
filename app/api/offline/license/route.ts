import { NextResponse } from "next/server";

import { createAdminClient } from "@/lib/supabase/server";
import {
  checkOfflineDevice,
  entitledLessons,
  getOfflineViewer,
  loadOfflineSubscription,
  normalizeDeviceKind,
  OFFLINE_CHECK_DAYS,
  studentCodeFor,
  subscriptionIsActive,
} from "@/lib/offline/server";

export const dynamic = "force-dynamic";

/*
 * التحقق من صلاحية التنزيلات (التطبيق بيناديه كل ما يكون فيه إنترنت، ولازم مرة كل 7 أيام).
 * POST { deviceId, deviceLabel, deviceKind, rebind? }
 * - الطالب: لازم اشتراكه يكون مفعّل، والجهاز هو الجهاز المربوط ومن النوع المسموح.
 *   الصلاحية = أقرب تاريخ بين انتهاء الاشتراك و7 أيام من دلوقتي، ومعاها المحاضرات المسموحة حاليًا
 *   (أي محاضرة منزّلة مش في الاشتراك الحالي بتفضل على الجهاز مقفولة).
 * - الأدمن (التجربة): صالحة دايمًا ومن غير قيود محاضرات؛ وrebind بيخلّي الجهاز ده هو جهاز التنزيل.
 */
export async function POST(request: Request) {
  const viewer = await getOfflineViewer();
  if (!viewer) return NextResponse.json({ valid: false, reason: "UNAUTHENTICATED" }, { status: 401 });

  const body = (await request.json().catch(() => ({}))) as { deviceId?: string; deviceLabel?: string; deviceKind?: string; rebind?: boolean };
  const deviceId = String(body.deviceId ?? "").slice(0, 80);
  if (!/^[a-zA-Z0-9-]{16,80}$/.test(deviceId)) return NextResponse.json({ valid: false, reason: "BAD_DEVICE" }, { status: 400 });
  const kind = normalizeDeviceKind(body.deviceKind);
  const now = Date.now();
  const student = { name: viewer.fullName, email: viewer.email, code: studentCodeFor(viewer) };

  if (viewer.isAdmin) {
    if (body.rebind === true) {
      await createAdminClient()
        .from("offline_devices")
        .upsert({
          user_id: viewer.userId,
          device_id: deviceId,
          device_label: String(body.deviceLabel ?? "").slice(0, 120) || null,
          device_kind: kind,
          last_seen_at: new Date().toISOString(),
        });
    }
    const device = await checkOfflineDevice(viewer.userId, deviceId, null, false, kind, null);
    if (device !== "ok") return NextResponse.json({ valid: false, reason: "OTHER_DEVICE" });
    return NextResponse.json(
      { valid: true, serverTime: now, expiresAt: now + OFFLINE_CHECK_DAYS * 86400000, allowedLessonIds: null, student },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  const sub = await loadOfflineSubscription(viewer.userId);
  if (!subscriptionIsActive(sub) || !sub) {
    return NextResponse.json({ valid: false, reason: sub?.status === "active" ? "EXPIRED" : "NO_SUBSCRIPTION", student });
  }
  const device = await checkOfflineDevice(viewer.userId, deviceId, null, false, kind, sub.device_kind);
  if (device === "wrong_kind") return NextResponse.json({ valid: false, reason: "WRONG_KIND", deviceKind: sub.device_kind, student });
  if (device !== "ok") return NextResponse.json({ valid: false, reason: "OTHER_DEVICE", student });

  const lessons = await entitledLessons(sub);
  const expiresAt = Math.min(new Date(sub.expires_at as string).getTime(), now + OFFLINE_CHECK_DAYS * 86400000);
  return NextResponse.json(
    { valid: true, serverTime: now, expiresAt, allowedLessonIds: lessons.map((lesson) => lesson.id), student },
    { headers: { "Cache-Control": "no-store" } },
  );
}
