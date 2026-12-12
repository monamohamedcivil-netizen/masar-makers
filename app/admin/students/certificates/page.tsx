import Link from "next/link";

import AdminPageHeader from "@/components/admin/layout/AdminPageHeader";
import CertificateImagesManager from "@/components/admin/students/certificates/CertificateImagesManager";
import CertificatesDashboard from "@/components/admin/students/certificates/CertificatesDashboard";
import GratitudeCertificatesManager from "@/components/admin/students/certificates/GratitudeCertificatesManager";
import { getCourseCertificateImages, getGratitudeAdminData } from "@/lib/actions/admin/certificate-images";

import {
  getCertificatesDashboard,
} from "@/lib/actions/admin/certificates-dashboard";

export const dynamic = "force-dynamic";

const TABS = [
  { key: "courses", label: "شهادات الكورسات" },
  { key: "images", label: "🖼️ صور الشهادات" },
  { key: "gratitude", label: "🏅 شهادات الامتنان" },
] as const;

type TabKey = (typeof TABS)[number]["key"];

const header = (
  <AdminPageHeader
    title="الشهادات"
    description="إصدار ومراجعة جميع شهادات الطلاب والكورسات من شاشة واحدة."
    breadcrumbs={[
      {
        label: "إدارة الطلاب",
      },
      {
        label: "الشهادات",
      },
    ]}
  />
);

export default async function CertificatesPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const { tab: rawTab } = await searchParams;
  const tab: TabKey = TABS.some((t) => t.key === rawTab) ? (rawTab as TabKey) : "courses";

  const nav = (
    <nav dir="rtl" className="flex flex-wrap gap-2">
      {TABS.map((t) => (
        <Link
          key={t.key}
          href={t.key === "courses" ? "/admin/students/certificates" : `/admin/students/certificates?tab=${t.key}`}
          className={`rounded-xl px-5 py-3 text-sm font-black transition ${
            tab === t.key ? "bg-[#07152E] text-white" : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
          }`}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );

  if (tab === "images") {
    const data = await getCourseCertificateImages();
    return (
      <div className="space-y-6">
        {header}
        {nav}
        <CertificateImagesManager courses={data.courses} missing={data.missing} />
      </div>
    );
  }

  if (tab === "gratitude") {
    const data = await getGratitudeAdminData();
    return (
      <div className="space-y-6">
        {header}
        {nav}
        <GratitudeCertificatesManager rows={data.rows} templates={data.templates} missing={data.missing} />
      </div>
    );
  }

  const result = await getCertificatesDashboard();

  if (!result.success || !result.data) {
    return (
      <div className="space-y-6">
        {header}
        {nav}
        <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-center font-black text-red-700">
          {result.message}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {header}
      {nav}
      <CertificatesDashboard
        initialData={result.data}
      />
    </div>
  );
}
