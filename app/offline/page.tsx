import type { Metadata } from "next";

import OfflineCenter from "@/components/offline/OfflineCenter";

/*
 * صفحة المشاهدة دون اتصال (تجربة منى 31/12/2026).
 * الصفحة نفسها ثابتة ومن غير بيانات من السيرفر، علشان تتحفظ على الجهاز وتفتح من غير إنترنت؛
 * البيانات بتيجي من الجهاز (IndexedDB) ومن /api/offline لما يكون فيه إنترنت.
 */
export const metadata: Metadata = {
  title: "المشاهدة دون اتصال | Masar Makers",
  robots: { index: false, follow: false },
};

export default function OfflinePage() {
  return <OfflineCenter />;
}
