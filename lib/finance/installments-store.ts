import "server-only";

/*
 * نظام الأقساط — منطق الخادم (حفظ الأقساط ومزامنة المدفوع).
 * يُستخدم من أكشنز الأدمن فقط (مش ملف "use server" علشان الدوال دي ما تبقاش endpoints).
 */
import type { createAdminClient } from "@/lib/supabase/server";
import {
  derivePaymentStatus,
  normalizeCurrency,
  toEgp,
  DEFAULT_RATES,
  type FinanceRates,
} from "@/lib/finance/shared";
import {
  riyadhDateIso,
  sanitizeInstallments,
  type InstallmentItem,
  type PaymentPlan,
} from "@/lib/finance/installments-shared";

type Admin = ReturnType<typeof createAdminClient>;

async function loadRates(admin: Admin): Promise<FinanceRates> {
  const rates: FinanceRates = { ...DEFAULT_RATES };
  const { data } = await admin.from("finance_exchange_rates").select("*");
  for (const row of data ?? []) {
    const rate = Number(row.rate_to_egp);
    if (rate > 0) rates[String(row.currency)] = rate;
  }
  return rates;
}

/** صفوف نفس الاشتراك (المتكامل = أساسيات + متقدم)، الأساسيات الأول. */
export async function paymentGroup(admin: Admin, paymentId: string) {
  const { data: base, error } = await admin
    .from("finance_payments")
    .select("*")
    .eq("id", paymentId)
    .maybeSingle();
  if (error || !base) throw new Error(error?.message || "سجل الدفع غير موجود");

  let rows: Array<Record<string, unknown>> = [base];
  if (base.enrollment_id) {
    const { data } = await admin
      .from("finance_payments")
      .select("*")
      .eq("enrollment_id", base.enrollment_id)
      .order("created_at", { ascending: true });
    if (data?.length) rows = data;
  }
  const rank = (r: Record<string, unknown>) =>
    r.enrollment_part === "advanced" || r.journey_kind === "advanced" ? 1 : 0;
  rows.sort((a, b) => rank(a) - rank(b));
  return { base, rows, primary: rows[0] };
}

/**
 * المدفوع في جدول المدفوعات = مجموع الأقساط المدفوعة،
 * موزّع على صفوف الاشتراك (الأساسيات تتملي الأول ثم المتقدم).
 */
async function syncPaidAmounts(admin: Admin, rows: Array<Record<string, unknown>>, paidSum: number) {
  const rates = await loadRates(admin);
  let remaining = paidSum;
  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i];
    const total = row.amount_total == null ? null : Number(row.amount_total);
    // الصف الأخير بياخد الباقي، إلا لو له قيمة محددة (الأقساط ممكن تغطي اشتراك لسه ما اتسجلش، زي المتقدم).
    const isLast = i === rows.length - 1;
    const paid = total == null ? (isLast ? remaining : 0) : Math.min(remaining, total);
    remaining = Math.max(0, remaining - paid);
    const currency = normalizeCurrency(row.currency);
    await admin
      .from("finance_payments")
      .update({
        amount_paid: paid,
        amount_egp: toEgp(paid, currency, rates),
        payment_status: derivePaymentStatus(total, paid),
        updated_at: new Date().toISOString(),
      })
      .eq("id", String(row.id));
  }
}

/**
 * يحفظ أقساط اشتراك (إضافة/تعديل)، أو يرجعه «دفع كامل».
 * الأقساط اللي اتشالت من القائمة بتتلغي (cancelled) ومش بتتمسح.
 * تغيير تاريخ قسط بيرجّع تذكيراته من الأول.
 */
export async function writeInstallments(
  admin: Admin,
  paymentId: string,
  plan: PaymentPlan,
  rawItems: unknown,
): Promise<InstallmentItem[]> {
  const { rows, primary } = await paymentGroup(admin, paymentId);
  const groupIds = rows.map((r) => String(r.id));
  const primaryId = String(primary.id);
  const now = new Date().toISOString();

  await admin
    .from("finance_payments")
    .update({ payment_plan: plan, updated_at: now })
    .in("id", groupIds);

  const { data: existingRows, error: loadError } = await admin
    .from("finance_installments")
    .select("*")
    .in("payment_id", groupIds)
    .neq("status", "cancelled");
  if (loadError) throw new Error(loadError.message);
  const existing = new Map<string, Record<string, unknown>>(
    (existingRows ?? []).map((r) => [String(r.id), r as Record<string, unknown>] as const),
  );

  const items = plan === "installments" ? sanitizeInstallments(rawItems) : [];
  if (plan === "installments" && items.length === 0) {
    throw new Error("أضف قسط واحد على الأقل (التاريخ والقيمة).");
  }

  const keep = new Set<string>();
  for (const item of items) {
    const old = item.id ? existing.get(item.id) : undefined;
    const patch: Record<string, unknown> = {
      seq: item.seq,
      due_date: item.due_date,
      amount: item.amount,
      status: item.status,
      updated_at: now,
    };
    if (item.status === "paid") {
      // تاريخ الدفع الفعلي: اللي الأدمن اختاره، وإلا القديم، وإلا دلوقتي.
      const oldPaid = old?.status === "paid" && old.paid_at ? String(old.paid_at) : null;
      if (item.paid_at && (!oldPaid || riyadhDateIso(oldPaid) !== item.paid_at)) {
        patch.paid_at = new Date(`${item.paid_at}T12:00:00+03:00`).toISOString();
      } else {
        patch.paid_at = oldPaid ?? now;
      }
    } else {
      patch.paid_at = null;
    }

    if (old) {
      keep.add(String(old.id));
      if (String(old.due_date) !== item.due_date) {
        patch.reminder_before_at = null;
        patch.reminder_due_at = null;
        // لو إشعارات تأخير القسط اتقفلت قبل كده، الموعد الجديد يبدأ من الأول.
        if (old.late_notice_id) {
          const { data: ln } = await admin
            .from("finance_late_notices")
            .select("status")
            .eq("id", String(old.late_notice_id))
            .maybeSingle();
          if (!ln || !["active", "suspended"].includes(String(ln.status))) patch.late_notice_id = null;
        }
      }
      const { error } = await admin.from("finance_installments").update(patch).eq("id", String(old.id));
      if (error) throw new Error(error.message);
    } else {
      const { error } = await admin.from("finance_installments").insert({
        ...patch,
        payment_id: primaryId,
        enrollment_id: primary.enrollment_id ?? null,
        user_id: primary.user_id ?? null,
        course_id: primary.course_id ?? null,
        currency: normalizeCurrency(primary.currency),
      });
      if (error) throw new Error(error.message);
    }
  }

  // الأقساط اللي اتشالت (أو كل الأقساط لو رجع «دفع كامل») → تتلغي.
  const removed = [...existing.values()].filter(
    (r) => !keep.has(String(r.id)) && r.status === "pending",
  );
  if (removed.length) {
    await admin
      .from("finance_installments")
      .update({ status: "cancelled", updated_at: now })
      .in("id", removed.map((r) => String(r.id)));
  }

  if (plan === "installments") {
    const paidSum = items.filter((i) => i.status === "paid").reduce((s, i) => s + i.amount, 0);
    await syncPaidAmounts(admin, rows, paidSum);
  }

  // قسط اتدفع أو اتلغى → تتقفل إشعارات التأخير بتاعته ويرجع الوصول للكورس.
  await admin.rpc("run_late_payment_notices");

  return loadInstallments(admin, groupIds);
}

export async function loadInstallments(admin: Admin, paymentIds: string[]): Promise<InstallmentItem[]> {
  const { data, error } = await admin
    .from("finance_installments")
    .select("id,seq,due_date,amount,status,paid_at,late_notice_id")
    .in("payment_id", paymentIds)
    .neq("status", "cancelled")
    .order("due_date", { ascending: true });
  if (error) throw new Error(error.message);

  const lateIds = (data ?? []).map((r) => r.late_notice_id).filter(Boolean) as string[];
  const late = new Map<string, { stage: number; status: string }>();
  if (lateIds.length) {
    const { data: notices } = await admin
      .from("finance_late_notices")
      .select("id,stage,status")
      .in("id", lateIds);
    for (const n of notices ?? []) late.set(String(n.id), { stage: Number(n.stage), status: String(n.status) });
  }

  return (data ?? []).map((r, i) => {
    const ln = r.late_notice_id ? late.get(String(r.late_notice_id)) : undefined;
    return {
      id: String(r.id),
      seq: i + 1,
      due_date: String(r.due_date).slice(0, 10),
      amount: Number(r.amount),
      status: r.status as InstallmentItem["status"],
      paid_at: r.paid_at ? riyadhDateIso(String(r.paid_at)) : null,
      late_stage: ln && ["active", "suspended"].includes(ln.status) ? ln.stage : null,
      late_status: ln?.status ?? null,
    };
  });
}
