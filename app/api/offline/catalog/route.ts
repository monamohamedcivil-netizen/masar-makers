import { NextResponse } from "next/server";

import { createAdminClient } from "@/lib/supabase/server";
import { bunnyLibraryFetch, getOfflineTestLibrary, getOfflineTrialViewer, studentCodeFor } from "@/lib/offline/server";

export const dynamic = "force-dynamic";

/* قائمة فيديوهات مكتبة التجربة + بيانات العلامة المائية للطالب (تجربة المشاهدة دون اتصال). */
export async function GET() {
  const viewer = await getOfflineTrialViewer();
  if (!viewer) return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });

  const library = getOfflineTestLibrary();
  if (!library) return NextResponse.json({ error: "LIBRARY_NOT_CONFIGURED" }, { status: 503 });

  const result = (await bunnyLibraryFetch(library, "/videos?page=1&itemsPerPage=100&orderBy=date").catch(() => null)) as {
    items?: Array<{ guid: string; title: string; length: number; status: number }>;
  } | null;

  const { data: device } = await createAdminClient()
    .from("offline_devices")
    .select("device_id,device_label")
    .eq("user_id", viewer.userId)
    .maybeSingle();

  return NextResponse.json(
    {
      videos: (result?.items ?? [])
        .filter((video) => video.status === 4)
        .map((video) => ({ guid: video.guid, title: String(video.title ?? "").replace(/\.mp4$/i, ""), length: video.length })),
      student: { name: viewer.fullName, email: viewer.email, code: studentCodeFor(viewer) },
      device: device ? { id: device.device_id, label: device.device_label } : null,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
