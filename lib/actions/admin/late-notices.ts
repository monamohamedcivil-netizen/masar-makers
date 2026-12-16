"use server";

import { revalidatePath } from "next/cache";

import { isInternalAccount } from "@/lib/admin/internal-accounts";
import { requireAdmin } from "@/lib/auth/require-admin";
import { LATE_FINE_1, LATE_FINE_2, LATE_FINE_3, lateFine, type LatePlan } from "@/lib/finance/late-notices-shared";
import { createAdminClient } from "@/lib/supabase/server";

type Result = { success: boolean; message?: string };

const MISSING_TABLE = "شغّلي ملفات إشعارات التأخير في Supabase أولًا (آخرها 20261213_late_fines_by_plan.sql).";

function fail(error: unknown): Result {
  const message = error instanceof Error ? error.message : "حدث خطأ غير متوقع";
  return {
    success: false,
    message: /finance_late_notices|run_late_payment_notices|cancel_late_payment_notices|fine_3|list_value|promo_value|promo_label|plan/.test(message)
      ? MISSING_TABLE
      : message,
  };
}

function refresh() {
  revalidatePath("/admin/reports");
  revalidatePath("/admin/dashboard");
}

/**
 * يبدأ رحلة الـ 4 إشعارات لطالب متأخر في كورس معيّن (من تاريخ التفعيل):
 * الإشعار الأول فورًا، ثم كل يومين.
 * أقساط: الغرامة نسبة من القسط المتأخر. دفعة واحدة: نسبة من سعر الاشتراك.
 */
export async function startLateNotices(input: {
  paymentId: string;
  dueAmount: number;
  subscriptionValue: number;
  /** السعر الأصلي قبل الخصم (اختياري). لو أكبر من قيمة الاشتراك يتلغي الفرق مع الإشعار الرابع. */
  listValue?: number | null;
  dueDate?: string | null;
  /** نظام الدفع (الافتراضي: أقساط لو المستحق أقل من سعر الاشتراك). */
  plan?: LatePlan;
}): Promise<Result> {
  try {
    const { user } = await requireAdmin();
    const due = Number(input.dueAmount);
    const value = Number(input.subscriptionValue);
    if (!Number.isFinite(due) || due <= 0) throw new Error("اكتبي المبلغ المستحق");
    if (!Number.isFinite(value) || value <= 0) throw new Error("اكتبي قيمة الاشتراك");
    const list = Number(input.listValue);
    const listValue = Number.isFinite(list) && list > 0 ? list : value;
    const dueDate =
      input.dueDate && /^\d{4}-\d{2}-\d{2}$/.test(input.dueDate) ? input.dueDate : null;
    const plan: LatePlan =
      input.plan === "installments" || input.plan === "single"
        ? input.plan
        : due < value
          ? "installments"
          : "single";
    const base = plan === "installments" ? due : value;

    const admin = createAdminClient();
    const { data: payment, error } = await admin
      .from("finance_payments")
      .select("id,user_id,email,course_id,course_code,currency,student_name,payment_status,offer_label")
      .eq("id", input.paymentId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!payment) throw new Error("الدفعة غير موجودة");
    if (!payment.user_id) throw new Error("الطالب ليس له حساب على المنصة");
    if (payment.payment_status === "paid") throw new Error("الدفعة مدفوعة بالفعل");
    if (await isInternalAccount({ userId: payment.user_id, emails: [payment.email] })) throw new Error("حساب فريق — لا تُرسل له إشعارات تأخير");

    // كل دفعات الطالب غير المكتملة في نفس الكورس.
    let group = admin
      .from("finance_payments")
      .select("id")
      .eq("user_id", payment.user_id)
      .in("payment_status", ["unpaid", "partial"]);
    group = payment.course_id ? group.eq("course_id", payment.course_id) : group.eq("id", payment.id);
    const { data: groupRows } = await group;
    const paymentIds = [...new Set([payment.id, ...((groupRows ?? []).map((r) => r.id) as string[])])];

    let courseTitle: string | null = payment.course_code ?? null;
    if (payment.course_id) {
      const { data: course } = await admin
        .from("courses")
        .select("title")
        .eq("id", payment.course_id)
        .maybeSingle();
      courseTitle = course?.title ?? courseTitle;
    }
    const { data: profile } = await admin
      .from("profiles")
      .select("full_name")
      .eq("id", payment.user_id)
      .maybeSingle();

    const currency = String(payment.currency ?? "EGP");
    const { error: insertError } = await admin.from("finance_late_notices").insert({
      user_id: payment.user_id,
      course_id: payment.course_id,
      course_title: courseTitle,
      student_name: profile?.full_name || payment.student_name,
      payment_ids: paymentIds,
      currency,
      due_amount: due,
      due_date: dueDate,
      subscription_value: value,
      fine_1: lateFine(base, LATE_FINE_1, currency),
      fine_2: lateFine(base, LATE_FINE_2, currency),
      fine_3: lateFine(base, LATE_FINE_3, currency),
      plan,
      list_value: listValue,
      promo_value: Math.max(0, listValue - value),
      promo_label: payment.offer_label ?? null,
      stage: 0,
      next_at: new Date().toISOString(),
      status: "active",
      started_by: user.id,
    });
    if (insertError) {
      if (/duplicate|unique/i.test(insertError.message))
        throw new Error("فيه رحلة إشعارات شغالة بالفعل للطالب ده في نفس الكورس");
      throw new Error(insertError.message);
    }

    // الإشعار الأول فورًا (الباقي يتبعت تلقائيًا كل يومين).
    const { error: runError } = await admin.rpc("run_late_payment_notices");
    if (runError) throw new Error(runError.message);

    refresh();
    return { success: true };
  } catch (error) {
    return fail(error);
  }
}

/** إيقاف الرحلة: لا إشعارات بعد كده، ويرجع الوصول لو كان موقوف. */
export async function cancelLateNotices(noticeId: string): Promise<Result> {
  try {
    await requireAdmin();
    if (!/^[0-9a-f-]{36}$/i.test(noticeId)) throw new Error("طلب غير صحيح");
    const { error } = await createAdminClient().rpc("cancel_late_payment_notices", {
      p_id: noticeId,
    });
    if (error) throw new Error(error.message);
    refresh();
    return { success: true };
  } catch (error) {
    return fail(error);
  }
}

/**
 * زر «إرجاع الكورس» في جدول المدفوعات (يدوي فقط — منى 16/12/2026):
 * يرجّع الكورس الموقوف للطالب، يقفل إنذاراته، ويبعتله إشعار + إيميل «رجعنا رحلتك».
 */
export async function restoreSuspendedCourse(paymentId: string): Promise<Result & { restored?: number }> {
  try {
    await requireAdmin();
    if (!/^[0-9a-f-]{36}$/i.test(paymentId)) throw new Error("سجل الدفع غير صحيح");
    const admin = createAdminClient();
    const { data, error } = await admin.rpc("admin_restore_course", { p_payment_id: paymentId });
    if (error) {
      throw new Error(
        /admin_restore_course/.test(error.message)
          ? "شغّلي ملف 20261216_manual_restore.sql في Supabase أولًا."
          : error.message,
      );
    }
    const restored = Number(data) || 0;
    // إيميل «رجعنا رحلتك» يطلع مع الجدولة الجاية (كل ساعة عند الدقيقة 35).
    refresh();
    revalidatePath("/admin/finance/payments");
    revalidatePath("/admin/students/suspended");
    revalidatePath("/admin/students/active");
    return restored > 0
      ? { success: true, restored, message: "رجع الكورس للطالب ✓ واتبعتله إشعار «رجعنا رحلتك»." }
      : { success: false, restored: 0, message: "مفيش كورس موقوف للطالب ده في الاشتراك ده." };
  } catch (error) {
    return fail(error);
  }
}

