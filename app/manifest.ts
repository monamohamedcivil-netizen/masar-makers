import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Masar Makers – صناع المسار",
    short_name: "Masar Makers",
    description: "منصة صناع المسار: رحلات احترافية لتصميم الطرق وهندسة المرور (Civil 3D • CSD • BIM • Vehicle Tracking).",
    // الطالب اللي فاتح التطبيق المتثبت بيبدأ من صفحته (لو مش مسجّل دخول المنصة بتحوّله للدخول).
    start_url: "/dashboard?source=app",
    categories: ["education"],
    scope: "/",
    display: "standalone",
    dir: "rtl",
    lang: "ar",
    background_color: "#07152E",
    theme_color: "#07152E",
    icons: [
      // "any": الشعار الدائري يملأ الأيقونة تقريبًا كلها
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      // "maskable": الدائرة الذهبية مالية الأيقونة لحد حدودها (من غير مربع كحلي حواليها)
      { src: "/icons/icon-maskable-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
