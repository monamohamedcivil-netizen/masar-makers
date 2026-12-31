import {
  getOfflineLessonsLibrary,
  getOfflineTestLibrary,
  getOfflineViewer,
  loadOfflineSubscription,
  subscriptionIsActive,
} from "@/lib/offline/server";

export const dynamic = "force-dynamic";

/*
 * بديل لتنزيل مقطع الفيديو عن طريق السيرفر، لو المتصفح ما قدرش ينزله من Bunny مباشرة.
 * مسموح بس لروابط مكتبة الأوفلاين (لصاحب اشتراك مفعّل) أو مكتبة التجربة (للأدمن).
 */
export async function GET(request: Request) {
  const viewer = await getOfflineViewer();
  if (!viewer) return new Response("Forbidden", { status: 403 });
  const hosts = new Set<string>();
  if (viewer.isAdmin) {
    const test = getOfflineTestLibrary();
    if (test) hosts.add(test.cdnHostname);
  }
  const lessons = getOfflineLessonsLibrary();
  if (lessons && (viewer.isAdmin || subscriptionIsActive(await loadOfflineSubscription(viewer.userId)))) {
    hosts.add(lessons.cdnHostname);
  }
  if (hosts.size === 0) return new Response("Forbidden", { status: 403 });

  const target = new URL(request.url).searchParams.get("u") ?? "";
  let url: URL;
  try {
    url = new URL(target);
  } catch {
    return new Response("Bad request", { status: 400 });
  }
  if (url.protocol !== "https:" || !hosts.has(url.hostname) || !url.pathname.endsWith(".ts")) {
    return new Response("Bad request", { status: 400 });
  }

  const upstream = await fetch(url, { cache: "no-store", headers: { Referer: "https://masarmakers.com/" } });
  if (!upstream.ok || !upstream.body) return new Response("Upstream error", { status: 502 });
  return new Response(upstream.body, {
    headers: { "Content-Type": "video/mp2t", "Cache-Control": "no-store" },
  });
}
