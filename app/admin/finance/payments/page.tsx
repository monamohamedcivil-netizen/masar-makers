import AdminPageHeader from "@/components/admin/layout/AdminPageHeader";
import ExcelImportPanel from "@/components/admin/finance/ExcelImportPanel";
import PaymentsManager from "@/components/admin/finance/PaymentsManager";
import { getFinanceData } from "@/lib/finance/queries";
import { createAdminClient } from "@/lib/supabase/server";

/** صفوف المدفوعات اللي كورساتها موقوفة (للزر «إرجاع الكورس»). */
async function suspendedPaymentIds(paymentIds: Array<{ id: string; enrollment_id: string | null }>) {
  try {
    const admin = createAdminClient();
    const [{ data: enr }, { data: notices }] = await Promise.all([
      admin.from("enrollments").select("id").eq("status", "suspended"),
      admin.from("finance_late_notices").select("payment_ids").eq("status", "suspended"),
    ]);
    const suspendedEnr = new Set((enr ?? []).map((e) => String(e.id)));
    const ids = new Set<string>();
    for (const n of notices ?? []) for (const id of (n.payment_ids as string[] | null) ?? []) ids.add(String(id));
    for (const p of paymentIds) if (p.enrollment_id && suspendedEnr.has(p.enrollment_id)) ids.add(p.id);
    return [...ids];
  } catch {
    return [];
  }
}

export const dynamic = "force-dynamic";

export default async function PaymentsPage() {
  const data = await getFinanceData();
  const suspended = await suspendedPaymentIds(
    data.payments.map((p) => ({ id: p.id, enrollment_id: p.enrollment_id ?? null })),
  );

  return (
    <>
      <AdminPageHeader
        title="المدفوعات"
        description="اشتراكات الطلاب والمبالغ المدفوعة والعروض، مقسّمة حسب المسار والكورس."
      />

      <div className="space-y-5">
        <ExcelImportPanel />
        <PaymentsManager
          paths={data.paths}
          payments={data.payments}
          offers={data.offers}
          priceItems={data.priceItems}
          rates={data.rates}
          otherIncome={data.otherIncome}
          expenses={data.expenses}
          suspendedPaymentIds={suspended}
        />
      </div>
    </>
  );
}
