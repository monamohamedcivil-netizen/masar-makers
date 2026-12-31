import { randomInt } from "node:crypto";
import { NextResponse } from "next/server";

import { createAdminClient } from "@/lib/supabase/server";
import {
  bunnyLibraryFetch,
  checkOfflineDevice,
  entitledLessons,
  getOfflineLessonsLibrary,
  getOfflineTestLibrary,
  getOfflineViewer,
  loadOfflineSubscription,
  normalizeDeviceKind,
  subscriptionIsActive,
  type OfflineLibrary,
} from "@/lib/offline/server";

export const dynamic = "force-dynamic";

/*
 * تجهيز تنزيل محاضرة للمشاهدة دون اتصال (منى 31/12/2026).
 * POST { id, kind: "lesson" | "trial", deviceId, deviceLabel, deviceKind }
 * - lesson: محاضرة من اشتراك الطالب (مكتبة الأوفلاين). trial: فيديو من مكتبة التجربة (للأدمن).
 * - جهاز واحد بس لكل حساب، ومن نوع الجهاز المحدد في الاشتراك (موبايل / كمبيوتر).
 * - بيقرا قائمة مقاطع جودة 720p من Bunny، ويختار مقطع واحد (4 ثواني) يتكرر مرة واحدة في آخر ربع المحاضرة
 *   (مش في آخر دقيقة)، في مكان مختلف لكل تنزيل. الترتيب ده بيتخزن على جهاز الطالب كده، فالنسخة نفسها فيها البصمة،
 *   وبيتسجل في offline_downloads علشان لو اتسربت نعرف هي نسخة مين.
 */
type Segment = { url: string; duration: number };

function absolute(base: string, uri: string) {
  return new URL(uri, base).toString();
}

async function fetchText(url: string) {
  const response = await fetch(url, { cache: "no-store", headers: { Referer: "https://masarmakers.com/" } });
  if (!response.ok) throw new Error(`CDN_${response.status}`);
  return response.text();
}

async function loadSegments(cdnHostname: string, guid: string): Promise<Segment[]> {
  const masterUrl = `https://${cdnHostname}/${guid}/playlist.m3u8`;
  const master = await fetchText(masterUrl);
  const lines = master.split(/\r?\n/);
  let variantUrl = "";
  let bestHeight = 0;
  for (let i = 0; i < lines.length; i += 1) {
    const match = /RESOLUTION=\d+x(\d+)/.exec(lines[i]);
    if (!match) continue;
    const height = Number(match[1]);
    const uri = lines[i + 1]?.trim();
    if (uri && height <= 720 && height > bestHeight) {
      bestHeight = height;
      variantUrl = absolute(masterUrl, uri);
    }
  }
  if (!variantUrl) throw new Error("NO_720P");

  const variant = await fetchText(variantUrl);
  const segments: Segment[] = [];
  let duration = 0;
  for (const raw of variant.split(/\r?\n/)) {
    const line = raw.trim();
    if (line.startsWith("#EXTINF:")) duration = Number.parseFloat(line.slice(8)) || 0;
    else if (line && !line.startsWith("#")) {
      segments.push({ url: absolute(variantUrl, line), duration });
      duration = 0;
    }
  }
  return segments;
}

/*
 * البصمة: مقطع واحد بس (4 ثواني، وده أصغر جزء الفيديو متقسم له على Bunny) بيتكرر مرة واحدة
 * في آخر ربع المحاضرة (مش في آخر دقيقة)، ومكانه مختلف لكل تنزيل لنفس المحاضرة
 * (بنتجنب الأماكن اللي اتاخدت قبل كده). المكان + سجل التنزيلات = مين الطالب.
 */
function chooseRepeat(segments: Segment[], used: Set<number>) {
  const total = segments.reduce((sum, segment) => sum + segment.duration, 0);
  const starts: number[] = [];
  let t = 0;
  for (const segment of segments) {
    starts.push(t);
    t += segment.duration;
  }
  const pick = (from: number, to: number) => starts.map((start, index) => ({ start, index })).filter((s) => s.start >= from && s.start <= to).map((s) => s.index);
  // آخر ربع المحاضرة من غير آخر دقيقة، ولو المحاضرة قصيرة: النص التاني من غير آخر 20 ثانية.
  let candidates = pick(total * 0.75, total - 60);
  if (candidates.length < 10) candidates = pick(total * 0.5, total - 20);
  if (candidates.length === 0) return [];
  const free = candidates.filter((index) => !used.has(index));
  const pool = free.length ? free : candidates;
  return [pool[randomInt(pool.length)]];
}

export async function POST(request: Request) {
  const viewer = await getOfflineViewer();
  if (!viewer) return NextResponse.json({ error: "UNAUTHENTICATED" }, { status: 401 });

  const body = (await request.json().catch(() => ({}))) as {
    id?: string;
    kind?: "lesson" | "trial";
    deviceId?: string;
    deviceLabel?: string;
    deviceKind?: string;
  };
  const id = String(body.id ?? "");
  const deviceId = String(body.deviceId ?? "");
  const deviceKind = normalizeDeviceKind(body.deviceKind);
  const deviceLabel = String(body.deviceLabel ?? "").slice(0, 120) || null;
  if (!/^[0-9a-f-]{36}$/i.test(id) || !/^[a-zA-Z0-9-]{16,80}$/.test(deviceId)) {
    return NextResponse.json({ error: "BAD_REQUEST" }, { status: 400 });
  }

  let library: OfflineLibrary | null;
  let guid: string;
  let title: string;
  let courseTitle = "";
  let lessonId: string | null = null;

  if (body.kind === "trial") {
    // تجربة الأدمن على مكتبة Masar Test.
    if (!viewer.isAdmin) return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });
    library = getOfflineTestLibrary();
    if (!library) return NextResponse.json({ error: "LIBRARY_NOT_CONFIGURED" }, { status: 503 });
    const device = await checkOfflineDevice(viewer.userId, deviceId, deviceLabel, true, deviceKind, null);
    if (device !== "ok") return NextResponse.json({ error: "OTHER_DEVICE" }, { status: 409 });
    guid = id;
    const video = (await bunnyLibraryFetch(library, `/videos/${guid}`).catch(() => null)) as { title?: string } | null;
    title = String(video?.title ?? "").replace(/\.mp4$/i, "") || "محاضرة";
    courseTitle = "تجربة — Masar Test";
  } else {
    // محاضرة من اشتراك الطالب.
    const sub = await loadOfflineSubscription(viewer.userId);
    if (!sub || !subscriptionIsActive(sub)) return NextResponse.json({ error: "NO_SUBSCRIPTION" }, { status: 403 });
    const lesson = (await entitledLessons(sub)).find((item) => item.id === id);
    if (!lesson) return NextResponse.json({ error: "NOT_IN_SUBSCRIPTION" }, { status: 403 });
    library = getOfflineLessonsLibrary();
    if (!library || !lesson.videoId) return NextResponse.json({ error: "NOT_AVAILABLE_YET" }, { status: 409 });
    const device = await checkOfflineDevice(viewer.userId, deviceId, deviceLabel, true, deviceKind, sub.device_kind);
    if (device === "wrong_kind") return NextResponse.json({ error: "WRONG_KIND", deviceKind: sub.device_kind }, { status: 409 });
    if (device !== "ok") return NextResponse.json({ error: "OTHER_DEVICE" }, { status: 409 });
    guid = lesson.videoId;
    title = lesson.title;
    courseTitle = lesson.courseTitle;
    lessonId = lesson.id;
  }

  let segments: Segment[];
  try {
    segments = await loadSegments(library.cdnHostname, guid);
  } catch (error) {
    console.error("OFFLINE PLAYLIST FAILED", guid, error);
    return NextResponse.json({ error: "PLAYLIST_FAILED" }, { status: 502 });
  }
  if (segments.length === 0) return NextResponse.json({ error: "PLAYLIST_EMPTY" }, { status: 502 });

  const { data: previous } = await createAdminClient()
    .from("offline_downloads")
    .select("repeat_positions")
    .eq("video_guid", guid);
  const used = new Set<number>(((previous ?? []) as Array<{ repeat_positions: number[] | null }>).flatMap((row) => row.repeat_positions ?? []));
  const repeats = chooseRepeat(segments, used);
  // ترتيب التخزين والتشغيل: كل مقطع مختار بيتكرر مرتين ورا بعض.
  const order: number[] = [];
  segments.forEach((_, index) => {
    order.push(index);
    if (repeats.includes(index)) order.push(index);
  });

  const { data: record } = await createAdminClient()
    .from("offline_downloads")
    .insert({
      user_id: viewer.userId,
      device_id: deviceId,
      library_id: library.libraryId,
      video_guid: guid,
      video_title: title,
      lesson_id: lessonId,
      segment_count: segments.length,
      repeat_positions: repeats,
    })
    .select("id")
    .single();

  return NextResponse.json(
    { downloadId: record?.id ?? null, guid: id, lessonId, title, courseTitle, segments, order },
    { headers: { "Cache-Control": "no-store" } },
  );
}
