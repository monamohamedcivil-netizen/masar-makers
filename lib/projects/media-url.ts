/*
 * رابط ثابت لصور مشاريع الطلاب.
 *
 * بدل الرابط الموقّع من Supabase (يتغيّر في كل زيارة فيعيد المتصفح التحميل كل مرة)،
 * نعرض الصورة من مسار داخل المنصة يعطي نفس الرابط دائمًا، ويطلب من المتصفح حفظ الصورة
 * سنة كاملة. أسماء ملفات Storage فريدة، فالصورة الجديدة تأخذ رابطًا جديدًا تلقائيًا.
 */
export function projectMediaUrl(
  storagePath: string,
): string {
  return `/api/project-media?p=${encodeURIComponent(
    storagePath,
  )}`;
}

/*
 * رابط فيديو المشروع: مسار داخل المنصة بيجهّز الرابط الموقّع من Supabase
 * لحظة ما الزائر يدوس تشغيل بس (الفيديو preload="none")، مش مع فتح الصفحة.
 * الـ ?v= بيتغير لو الفيديو اتغير، علشان المتصفح ما يستخدمش رابط قديم.
 */
export function projectVideoUrl(
  projectId: string,
  storagePath: string,
): string {
  let hash = 0;
  for (let i = 0; i < storagePath.length; i += 1) {
    hash = (hash * 31 + storagePath.charCodeAt(i)) | 0;
  }
  return `/api/project-video?id=${encodeURIComponent(projectId)}&v=${(hash >>> 0).toString(36)}`;
}
