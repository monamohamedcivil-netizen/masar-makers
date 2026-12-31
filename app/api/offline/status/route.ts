import { NextResponse } from "next/server";

import { getOfflineViewer, loadOfflineSubscription, subscriptionIsActive } from "@/lib/offline/server";

export const dynamic = "force-dynamic";

/* حالة اشتراك المشاهدة دون اتصال للطالب الحالي (لزرار صفحة الطالب). */
export async function GET() {
  const viewer = await getOfflineViewer();
  if (!viewer) return NextResponse.json({ status: "none" }, { status: 401 });
  const sub = await loadOfflineSubscription(viewer.userId);
  return NextResponse.json(
    {
      status: subscriptionIsActive(sub) ? "active" : sub?.status === "active" ? "expired" : sub?.status ?? "none",
      expiresAt: sub?.expires_at ?? null,
      name: viewer.fullName,
      email: viewer.email,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
