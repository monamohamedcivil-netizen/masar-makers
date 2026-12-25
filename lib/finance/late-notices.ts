import { createAdminClient } from "@/lib/supabase/server";

import type { LateNoticeRecord, LateNoticeState } from "./late-notices-shared";

type Row = {
  id: string;
  user_id: string | null;
  course_id: string | null;
  currency: string | null;
  amount_total: number | string | null;
  amount_paid: number | string | null;
  list_price: number | string | null;
  offer_label: string | null;
  payment_status: string;
  followup_date: string | null;
};

const num = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);

/**
 * حالة «إشعارات التأخير» لكل دفعة في نظام المتابعة:
 * القيم الافتراضية (المستحق = الباقي من دفعات نفس الطالب في نفس الكورس، وقيمة الاشتراك = إجمالي دفعاتها)
 * والرحلة الشغالة إن وجدت. لو الجدول لسه ما اتعملش يرجّع {} بدون خطأ.
 */
export async function getLateNoticeStates(paymentIds: string[]): Promise<Record<string, LateNoticeState>> {
  const out: Record<string, LateNoticeState> = {};
  if (paymentIds.length === 0) return out;
  try {
    const admin = createAdminClient();
    const cols =
      "id,user_id,course_id,currency,amount_total,amount_paid,list_price,offer_label,payment_status,followup_date";
    const { data: base } = await admin.from("finance_payments").select(cols).in("id", paymentIds);
    const rows = (base ?? []) as Row[];
    const userIds = [...new Set(rows.map((r) => r.user_id).filter(Boolean) as string[])];

    const [{ data: siblings }, noticesRes] = await Promise.all([
      userIds.length
        ? admin.from("finance_payments").select(cols).in("user_id", userIds)
        : Promise.resolve({ data: [] as Row[] }),
      userIds.length
        ? (async () => {
            const base =
              "id,user_id,course_id,payment_ids,stage,status,next_at,started_at,due_amount,fine_1,fine_2,fine_3,promo_value,currency,plan";
            const full = await admin
              .from("finance_late_notices")
              .select(`${base},current_due,current_fine`)
              .in("user_id", userIds)
              .in("status", ["active", "suspended"]);
            if (!full.error) return full;
            // لو أعمدة المستحق الحالي لسه ما اتضافتش
            return admin
              .from("finance_late_notices")
              .select(base)
              .in("user_id", userIds)
              .in("status", ["active", "suspended"]);
          })()
        : Promise.resolve({ data: [], error: null }),
    ]);
    if (noticesRes.error) return out; // الجدول لسه ما اتعملش

    const notices = (noticesRes.data ?? []) as Array<
      LateNoticeRecord & { user_id: string; course_id: string | null; payment_ids: string[] }
    >;

    for (const r of rows) {
      const group = ((siblings ?? []) as Row[]).filter(
        (s) =>
          s.user_id === r.user_id &&
          (s.course_id ?? "") === (r.course_id ?? "") &&
          (s.payment_status === "unpaid" || s.payment_status === "partial"),
      );
      const due = group.reduce((t, s) => t + Math.max(0, num(s.amount_total) - num(s.amount_paid)), 0);
      const value = group.reduce((t, s) => t + num(s.amount_total), 0);
      const list = group.reduce((t, s) => t + num(s.list_price ?? s.amount_total), 0);
      const promoLabel = group.find((s) => s.offer_label)?.offer_label ?? null;
      const notice =
        notices.find(
          (n) =>
            (n.payment_ids ?? []).includes(r.id) ||
            (n.user_id === r.user_id && (n.course_id ?? "") === (r.course_id ?? "")),
        ) ?? null;

      out[r.id] = {
        blocked: !r.user_id
          ? "بدون حساب على المنصة"
          : r.payment_status === "paid"
            ? "الدفعة مدفوعة"
            : undefined,
        defaults: {
          dueAmount: due,
          subscriptionValue: value,
          listValue: list,
          promoLabel,
          currency: String(r.currency ?? "EGP"),
          dueDate: r.followup_date,
        },
        notice: notice
          ? {
              id: notice.id,
              stage: Number(notice.stage),
              status: notice.status,
              next_at: notice.next_at,
              started_at: notice.started_at,
              due_amount: num(notice.due_amount),
              fine_1: num(notice.fine_1),
              fine_2: num(notice.fine_2),
              fine_3: num(notice.fine_3),
              promo_value: num(notice.promo_value),
              currency: notice.currency,
              // المستحق بعد الغرامة كان بيتقري ومش بيتبعت للواجهة، فالجدول كان بيعرض القسط من غير الغرامة (منى 25/12/2026).
              current_due: notice.current_due == null ? null : num(notice.current_due),
              current_fine: notice.current_fine == null ? null : num(notice.current_fine),
              plan: notice.plan ?? null,
            }
          : null,
      };
    }
  } catch (error) {
    console.error("LATE NOTICES STATE ERROR:", error);
  }
  return out;
}
