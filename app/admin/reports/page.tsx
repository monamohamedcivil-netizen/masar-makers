import AdminPageHeader from "@/components/admin/layout/AdminPageHeader";
import ReportsDashboard from "@/components/admin/finance/ReportsDashboard";
import { getLateNoticeStates } from "@/lib/finance/late-notices";
import { getFinanceData } from "@/lib/finance/queries";
import { getRegisteredStudentsCount } from "@/lib/queries/admin-dashboard";

export const dynamic = "force-dynamic";

export default async function ReportsPage() {
  const [data, registeredStudents] = await Promise.all([
    getFinanceData(),
    getRegisteredStudentsCount().catch(() => 0),
  ]);

  // إشعارات التأخير لدفعات نظام المتابعة.
  const lateNotices = await getLateNoticeStates(
    data.payments.filter((p) => !p.followup_done && p.followup_date).map((p) => p.id),
  );

  return (
    <>
      <AdminPageHeader
        title="التقارير"
        description="لوحة الدخل والمصروفات والاشتراكات، وجدول متابعة الدفعات."
      />
      <ReportsDashboard
        data={data}
        registeredStudents={registeredStudents}
        lateNotices={lateNotices}
      />
    </>
  );
}
