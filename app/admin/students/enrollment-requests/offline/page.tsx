import AdminPageHeader from "@/components/admin/layout/AdminPageHeader";
import EnrollmentRequestsTabs from "@/components/admin/offline/EnrollmentRequestsTabs";
import OfflineSubscriptionsTable from "@/components/admin/offline/OfflineSubscriptionsTable";
import { getOfflineAdminRows } from "@/lib/actions/admin/offline-subscriptions";

export const dynamic = "force-dynamic";

/* الاشتراكات الأوفلاين: صف لكل طالب عنده اشتراك مفعّل في كورسات (منى 31/12/2026). */
export default async function OfflineSubscriptionsPage() {
  const rows = await getOfflineAdminRows();
  const active = rows.filter((row) => row.subscription?.status === "active").length;
  const requests = rows.filter((row) => row.request).length;

  return (
    <div>
      <AdminPageHeader
        title="الاشتراكات الأوفلاين"
        description="تفعيل خدمة المشاهدة دون اتصال لكل طالب: كورس كامل أو 10 محاضرات، على الموبايل أو الكمبيوتر، لمدة 30 يوم."
        breadcrumbs={[
          { label: "إدارة الطلاب", href: "/admin/students" },
          { label: "طلبات الاشتراك", href: "/admin/students/enrollment-requests" },
          { label: "الاشتراكات الأوفلاين" },
        ]}
      />
      <EnrollmentRequestsTabs active="offline" />
      <p className="mb-4 text-sm font-bold text-slate-600">
        {requests ? <span className="ml-2 rounded-full bg-[#F7B548] px-2 py-0.5 text-[#07152E]">{requests} طلب تفعيل جديد</span> : null}
        {rows.length} حساب · {active} اشتراك أوفلاين مفعّل حاليًا
      </p>
      <OfflineSubscriptionsTable rows={rows} />
    </div>
  );
}
