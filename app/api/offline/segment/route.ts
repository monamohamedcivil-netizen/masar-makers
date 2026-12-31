import { getOfflineTestLibrary, getOfflineTrialViewer } from "@/lib/offline/server";

export const dynamic = "force-dynamic";

/*
 * بديل لتنزيل مقطع الفيديو عن طريق السيرفر، لو المتصفح ما قدرش ينزله من Bunny مباشرة.
 * مسموح بس لروابط مكتبة التجربة ولحساب مسموح له بالتجربة.
 */
export async function GET(request: Request) {
  const viewer = await getOfflineTrialViewer();
  const library = getOfflineTestLibrary();
  if (!viewer || !library) return new Response("Forbidden", { status: 403 });

  const target = new URL(request.url).searchParams.get("u") ?? "";
  let url: URL;
  try {
    url = new URL(target);
  } catch {
    return new Response("Bad request", { status: 400 });
  }
  if (url.protocol !== "https:" || url.hostname !== library.cdnHostname || !url.pathname.endsWith(".ts")) {
    return new Response("Bad request", { status: 400 });
  }

  const upstream = await fetch(url, { cache: "no-store", headers: { Referer: "https://masarmakers.com/" } });
  if (!upstream.ok || !upstream.body) return new Response("Upstream error", { status: 502 });
  return new Response(upstream.body, {
    headers: { "Content-Type": "video/mp2t", "Cache-Control": "no-store" },
  });
}
