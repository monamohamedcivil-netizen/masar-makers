import { NextResponse } from "next/server";

import { createAdminClient } from "@/lib/supabase/server";
import {
  bunnyLibraryFetch,
  entitledLessons,
  getOfflineLessonsLibrary,
  getOfflineTestLibrary,
  getOfflineViewerForRequest,
  loadOfflineSubscription,
  studentCodeFor,
  subscriptionIsActive,
} from "@/lib/offline/server";

export const dynamic = "force-dynamic";

/*
 * المحاضرات المتاحة للتنزيل:
 * - الطالب: محاضرات اشتراكه الحالي (المحاضرة اللي لسه ما اترفعتش على مكتبة الأوفلاين بتظهر «قريبًا»).
 * - الأدمن: كمان فيديوهات مكتبة التجربة Masar Test.
 */
export async function GET(request: Request) {
  const viewer = await getOfflineViewerForRequest(request);
  if (!viewer) return NextResponse.json({ error: "UNAUTHENTICATED" }, { status: 401 });

  const sub = await loadOfflineSubscription(viewer.userId);
  const active = subscriptionIsActive(sub);
  const lessonsLibrary = getOfflineLessonsLibrary();

  const items: Array<{ id: string; kind: "lesson" | "trial"; title: string; courseTitle: string; length: number | null; available: boolean }> = [];

  if (active && sub) {
    for (const lesson of await entitledLessons(sub)) {
      items.push({
        id: lesson.id,
        kind: "lesson",
        title: lesson.title,
        courseTitle: lesson.courseTitle,
        length: null,
        available: !!lesson.videoId && !!lessonsLibrary,
      });
    }
  }

  if (viewer.isAdmin) {
    const library = getOfflineTestLibrary();
    if (library) {
      const result = (await bunnyLibraryFetch(library, "/videos?page=1&itemsPerPage=100&orderBy=date").catch(() => null)) as {
        items?: Array<{ guid: string; title: string; length: number; status: number }>;
      } | null;
      for (const video of result?.items ?? []) {
        if (video.status !== 4) continue;
        items.push({
          id: video.guid,
          kind: "trial",
          title: String(video.title ?? "").replace(/\.mp4$/i, ""),
          courseTitle: "تجربة — Masar Test",
          length: video.length,
          available: true,
        });
      }
    }
  }

  const { data: device } = await createAdminClient()
    .from("offline_devices")
    .select("device_label,device_kind")
    .eq("user_id", viewer.userId)
    .maybeSingle();

  return NextResponse.json(
    {
      items,
      student: { name: viewer.fullName, email: viewer.email, code: studentCodeFor(viewer) },
      subscription: sub
        ? { status: active ? "active" : sub.status === "active" ? "expired" : sub.status, expiresAt: sub.expires_at, deviceKind: sub.device_kind }
        : null,
      device: device ? { label: device.device_label, kind: device.device_kind } : null,
      isAdmin: viewer.isAdmin,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
