import AdminPageHeader from "@/components/admin/layout/AdminPageHeader";
import ExcelImportPanel from "@/components/admin/finance/ExcelImportPanel";
import PaymentsManager from "@/components/admin/finance/PaymentsManager";
import { getFinanceData } from "@/lib/finance/queries";
import { createAdminClient } from "@/lib/supabase/server";
import { riyadhDateIso, type InstallmentSummary } from "@/lib/finance/installments-shared";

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

/*
 * ملخص الأقساط لكل صف أقساط في جدول المدفوعات (منى 31/12/2026):
 * المدفوع من الإجمالي، وتاريخ القسط الجاي، وهل فيه قسط متأخر.
 * الملخص بيظهر على كل صفوف نفس الاشتراك (المتكامل = صفين).
 */
async function installmentSummaries(payments: Array<{ id: string; enrollment_id: string | null }>) {
  const result: Record<string, InstallmentSummary> = {};
  try {
    const admin = createAdminClient();
    const { data } = await admin
      .from("finance_installments")
      .select("payment_id,enrollment_id,status,due_date,late_notice_id")
      .neq("status", "cancelled");
    const noticeIds = [...new Set((data ?? []).map((r) => r.late_notice_id).filter(Boolean))] as string[];
    const activeNotices = new Set<string>();
    if (noticeIds.length) {
      const { data: notices } = await admin
        .from("finance_late_notices")
        .select("id")
        .in("id", noticeIds)
        .in("status", ["active", "suspended"]);
      for (const n of notices ?? []) activeNotices.add(String(n.id));
    }
    const today = riyadhDateIso();
    const byKey = new Map<string, InstallmentSummary>();
    for (const row of data ?? []) {
      const key = row.enrollment_id ? `e:${row.enrollment_id}` : `p:${row.payment_id}`;
      const summary = byKey.get(key) ?? { paid: 0, total: 0, nextDue: null, late: false };
      summary.total += 1;
      if (row.status === "paid") summary.paid += 1;
      else {
        const due = String(row.due_date).slice(0, 10);
        if (!summary.nextDue || due < summary.nextDue) summary.nextDue = due;
        if (due < today || (row.late_notice_id && activeNotices.has(String(row.late_notice_id)))) summary.late = true;
      }
      byKey.set(key, summary);
      // الصف اللي عليه الأقساط نفسه.
      byKey.set(`p:${row.payment_id}`, summary);
    }
    for (const p of payments) {
      const summary = (p.enrollment_id && byKey.get(`e:${p.enrollment_id}`)) || byKey.get(`p:${p.id}`);
      if (summary) result[p.id] = summary;
    }
  } catch {
    // الملخص اختياري.
  }
  return result;
}

export const dynamic = "force-dynamic";

export default async function PaymentsPage() {
  const data = await getFinanceData();
  const paymentKeys = data.payments.map((p) => ({ id: p.id, enrollment_id: p.enrollment_id ?? null }));
  const [suspended, summaries] = await Promise.all([suspendedPaymentIds(paymentKeys), installmentSummaries(paymentKeys)]);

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
          installmentSummaries={summaries}
        />
      </div>
    </>
  );
}
