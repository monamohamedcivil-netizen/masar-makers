import { NextResponse } from "next/server";

import { getOfflineViewerForRequest, loadOfflineSubscription, offlineFeatureEnabledFor, subscriptionIsActive } from "@/lib/offline/server";

export const dynamic = "force-dynamic";

/* حالة اشتراك المشاهدة دون اتصال للطالب الحالي (لزرار صفحة الطالب). */
export async function GET(request: Request) {
  const viewer = await getOfflineViewerForRequest(request);
  if (!viewer) return NextResponse.json({ status: "none" }, { status: 401 });
  const sub = await loadOfflineSubscription(viewer.userId);
  return NextResponse.json(
    {
      status: subscriptionIsActive(sub) ? "active" : sub?.status === "active" ? "expired" : sub?.status ?? "none",
      expiresAt: sub?.expires_at ?? null,
      name: viewer.fullName,
      email: viewer.email,
      // مخفية عن الطلاب مؤقتًا (منى 1/1/2027): الزرار والتبويب بيظهروا بس لما enabled = true.
      enabled: offlineFeatureEnabledFor(viewer),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
