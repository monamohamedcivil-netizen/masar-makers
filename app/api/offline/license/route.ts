import { NextResponse } from "next/server";

import { createAdminClient } from "@/lib/supabase/server";
import { checkOfflineDevice, getOfflineTrialViewer, OFFLINE_CHECK_DAYS, studentCodeFor } from "@/lib/offline/server";

export const dynamic = "force-dynamic";

/*
 * التحقق من صلاحية التنزيلات (التطبيق بيناديه كل ما يكون فيه إنترنت، ولازم مرة كل 7 أيام).
 * POST { deviceId, rebind? } — rebind في التجربة بس: يخلّي الجهاز ده هو جهاز التنزيل.
 */
export async function POST(request: Request) {
  const viewer = await getOfflineTrialViewer();
  if (!viewer) return NextResponse.json({ valid: false, reason: "FORBIDDEN" }, { status: 403 });

  const body = (await request.json().catch(() => ({}))) as { deviceId?: string; deviceLabel?: string; rebind?: boolean };
  const deviceId = String(body.deviceId ?? "").slice(0, 80);
  if (!/^[a-zA-Z0-9-]{16,80}$/.test(deviceId)) return NextResponse.json({ valid: false, reason: "BAD_DEVICE" }, { status: 400 });

  if (body.rebind === true) {
    await createAdminClient()
      .from("offline_devices")
      .upsert({ user_id: viewer.userId, device_id: deviceId, device_label: String(body.deviceLabel ?? "").slice(0, 120) || null, last_seen_at: new Date().toISOString() });
  }

  const device = await checkOfflineDevice(viewer.userId, deviceId, null, false);
  if (device !== "ok") return NextResponse.json({ valid: false, reason: "OTHER_DEVICE" });

  const now = Date.now();
  return NextResponse.json(
    {
      valid: true,
      serverTime: now,
      expiresAt: now + OFFLINE_CHECK_DAYS * 24 * 60 * 60 * 1000,
      student: { name: viewer.fullName, email: viewer.email, code: studentCodeFor(viewer) },
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
