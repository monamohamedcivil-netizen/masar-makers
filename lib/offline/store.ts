/*
 * تخزين المحاضرات المنزّلة على جهاز الطالب (تجربة المشاهدة دون اتصال — منى 31/12/2026).
 * - كل مقطع من الفيديو متشفر AES-GCM بمفتاح خاص بالمحاضرة، والمفتاح متخزن كـ CryptoKey «غير قابل للتصدير»
 *   فمش بيظهر كقيمة في بيانات المتصفح، والملفات مش بتبان كفيديو في الجهاز.
 * - الصلاحية (license) بتتجدد من السيرفر كل ما يكون فيه إنترنت، ولازم مرة كل 7 أيام.
 *   التشغيل بيتقفل لو التاريخ عدى الصلاحية، أو لو ساعة الجهاز رجعت لورا عن آخر وقت شافه التطبيق.
 * - لما الصلاحية تخلص، المحاضرات بتتقفل وتفضل على الجهاز، وترجع تشتغل أول ما الصلاحية تتجدد.
 */
const DB_NAME = "mm-offline";
const DB_VERSION = 1;

export type OfflineStudent = { name: string; email: string; code: string };
export type OfflineLicense = {
  expiresAt: number;
  lastSeen: number;
  serverTime: number;
  student: OfflineStudent;
  /** المحاضرات المسموحة في الاشتراك الحالي (null = من غير قيود، للتجربة). */
  allowedLessonIds: string[] | null;
};
export type OfflineVideo = {
  guid: string; // مفتاح التخزين: رقم المحاضرة (أو رقم فيديو التجربة)
  lessonId?: string | null;
  courseTitle?: string;
  title: string;
  downloadedAt: number;
  durations: number[]; // مدة كل مقطع بترتيب التخزين (فيه المقاطع المكررة)
  repeatPositions: number[]; // أماكن النسخ المكررة في الترتيب (قبلها وبعدها فاصل توقيت في التشغيل)
  complete: boolean;
  bytes: number;
};

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      for (const name of ["videos", "chunks", "keys", "state"]) {
        if (!db.objectStoreNames.contains(name)) db.createObjectStore(name);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function tx<T>(store: string, mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(store, mode);
    const request = run(transaction.objectStore(store));
    transaction.oncomplete = () => resolve(request ? (request.result as T) : undefined);
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  });
}

const get = <T,>(store: string, key: IDBValidKey) => tx<T>(store, "readonly", (s) => s.get(key) as IDBRequest<T>);
const put = (store: string, key: IDBValidKey, value: unknown) => tx(store, "readwrite", (s) => s.put(value, key));
const del = (store: string, key: IDBValidKey | IDBKeyRange) => tx(store, "readwrite", (s) => s.delete(key));

/* ---------- الجهاز ---------- */
export async function getDeviceId(): Promise<string> {
  const existing = await get<string>("state", "deviceId");
  if (existing) return existing;
  const id = crypto.randomUUID();
  await put("state", "deviceId", id);
  return id;
}

/** موبايل ولا كمبيوتر (الآيباد بيتحسب موبايل). */
export function deviceKind(): "mobile" | "desktop" {
  const ua = navigator.userAgent;
  if (/android|iphone|ipad|ipod/i.test(ua)) return "mobile";
  if (/macintosh/i.test(ua) && navigator.maxTouchPoints > 1) return "mobile";
  return "desktop";
}

export function deviceLabel() {
  const ua = navigator.userAgent;
  if (/iphone|ipad/i.test(ua)) return "iPhone / iPad";
  if (/android/i.test(ua)) return "Android";
  if (/windows/i.test(ua)) return "Windows";
  if (/macintosh/i.test(ua)) return "Mac";
  return "جهاز";
}

/* ---------- الصلاحية ---------- */
export async function getLicense() {
  return get<OfflineLicense>("state", "license");
}

export async function saveLicense(input: {
  expiresAt: number;
  serverTime: number;
  student: OfflineStudent;
  allowedLessonIds: string[] | null;
}) {
  const old = await getLicense();
  const lastSeen = Math.max(old?.lastSeen ?? 0, input.serverTime, Date.now());
  await put("state", "license", { ...input, lastSeen } satisfies OfflineLicense);
}

export async function clearLicense() {
  await del("state", "license");
}

export type LicenseState = { ok: true; license: OfflineLicense } | { ok: false; reason: "none" | "expired" | "clock"; license?: OfflineLicense };

/** الصلاحية سليمة؟ (بيتعمل من غير إنترنت). */
export async function checkLicense(): Promise<LicenseState> {
  const license = await getLicense();
  if (!license) return { ok: false, reason: "none" };
  const now = Date.now();
  // ساعة الجهاز رجعت لورا عن آخر وقت شافه التطبيق (بهامش 10 دقايق).
  if (now < license.lastSeen - 10 * 60 * 1000) return { ok: false, reason: "clock", license };
  // «الوقت» عندنا هو الأكبر بين ساعة الجهاز وآخر وقت شافه التطبيق (اللي بيزيد مع كل مشاهدة).
  if (Math.max(now, license.lastSeen) > license.expiresAt) return { ok: false, reason: "expired", license };
  return { ok: true, license };
}

/** المحاضرة دي مفعّلة في الاشتراك الحالي؟ (اللي مش مفعّلة بتفضل على الجهاز مقفولة). */
export function videoAllowed(video: OfflineVideo, license: OfflineLicense | undefined | null) {
  if (!license) return false;
  if (license.allowedLessonIds === null || license.allowedLessonIds === undefined) return true;
  return !!video.lessonId && license.allowedLessonIds.includes(video.lessonId);
}

/** بيتنادى أثناء التشغيل: مدة المشاهدة بتتحسب حتى لو ساعة الجهاز واقفة. */
export async function touchLicense(watchedMs: number) {
  const license = await getLicense();
  if (!license) return;
  const lastSeen = Math.max(license.lastSeen + watchedMs, Date.now());
  await put("state", "license", { ...license, lastSeen });
}

/* ---------- المحاضرات ---------- */
export async function listVideos(): Promise<OfflineVideo[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const request = db.transaction("videos", "readonly").objectStore("videos").getAll();
    request.onsuccess = () => resolve(((request.result ?? []) as OfflineVideo[]).sort((a, b) => b.downloadedAt - a.downloadedAt));
    request.onerror = () => reject(request.error);
  });
}

async function videoKey(guid: string, create: boolean): Promise<CryptoKey | undefined> {
  const existing = await get<CryptoKey>("keys", guid);
  if (existing || !create) return existing;
  const key = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  await put("keys", guid, key);
  return key;
}

type Plan = {
  guid: string;
  lessonId?: string | null;
  courseTitle?: string;
  title: string;
  segments: Array<{ url: string; duration: number }>;
  order: number[];
};

async function fetchSegment(url: string): Promise<ArrayBuffer> {
  try {
    const direct = await fetch(url, { mode: "cors", credentials: "omit", cache: "no-store" });
    if (direct.ok) return await direct.arrayBuffer();
  } catch {
    // هنجرب عن طريق السيرفر.
  }
  const viaServer = await fetch(`/api/offline/segment?u=${encodeURIComponent(url)}`, { cache: "no-store" });
  if (!viaServer.ok) throw new Error(`SEGMENT_${viaServer.status}`);
  return viaServer.arrayBuffer();
}

/** تنزيل المحاضرة كلها مقطع ورا مقطع، وتخزينها متشفرة بترتيب البصمة. */
export async function downloadVideo(plan: Plan, onProgress: (done: number, total: number) => void) {
  const key = (await videoKey(plan.guid, true)) as CryptoKey;
  const durations = plan.order.map((index) => plan.segments[index]?.duration ?? 0);
  const repeatPositions = plan.order.flatMap((index, position) => (position > 0 && plan.order[position - 1] === index ? [position] : []));
  let bytes = 0;
  const meta = { guid: plan.guid, lessonId: plan.lessonId ?? null, courseTitle: plan.courseTitle ?? "", title: plan.title };
  await put("videos", plan.guid, { ...meta, downloadedAt: Date.now(), durations, repeatPositions, complete: false, bytes } satisfies OfflineVideo);

  const cache = new Map<number, ArrayBuffer>();
  for (let position = 0; position < plan.order.length; position += 1) {
    const index = plan.order[position];
    const data = cache.get(index) ?? (await fetchSegment(plan.segments[index].url));
    // المقطع المكرر بيتخزن مرتين، فالنسخة المتخزنة نفسها فيها البصمة.
    if (plan.order[position + 1] === index) cache.set(index, data);
    else cache.delete(index);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const encrypted = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, data);
    await put("chunks", `${plan.guid}:${position}`, { iv, data: encrypted });
    bytes += data.byteLength;
    onProgress(position + 1, plan.order.length);
  }
  await put("videos", plan.guid, { ...meta, downloadedAt: Date.now(), durations, repeatPositions, complete: true, bytes } satisfies OfflineVideo);
}

export async function readChunk(guid: string, position: number): Promise<ArrayBuffer> {
  const key = await videoKey(guid, false);
  const chunk = await get<{ iv: Uint8Array<ArrayBuffer>; data: ArrayBuffer }>("chunks", `${guid}:${position}`);
  if (!key || !chunk) throw new Error("CHUNK_MISSING");
  return crypto.subtle.decrypt({ name: "AES-GCM", iv: chunk.iv }, key, chunk.data);
}

export async function deleteVideo(guid: string) {
  await del("chunks", IDBKeyRange.bound(`${guid}:`, `${guid}:\uffff`));
  await del("keys", guid);
  await del("videos", guid);
}
