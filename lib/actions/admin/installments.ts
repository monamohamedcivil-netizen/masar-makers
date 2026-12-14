"use server";

import { revalidatePath } from "next/cache";

import { requireAdmin } from "@/lib/auth/require-admin";
import { createAdminClient } from "@/lib/supabase/server";
import { normalizeCurrency } from "@/lib/finance/shared";
import type { InstallmentItem, PaymentPlan } from "@/lib/finance/installments-shared";
import { loadInstallments, paymentGroup, writeInstallments } from "@/lib/finance/installments-store";

export interface InstallmentsActionResult<T = undefined> {
  success: boolean;
  message?: string;
  data?: T;
}

function fail<T>(error: unknown): InstallmentsActionResult<T> {
  return { success: false, message: error instanceof Error ? error.message : String(error) };
}

function refresh() {
  revalidatePath("/admin/finance/payments");
  revalidatePath("/admin/reports");
  revalidatePath("/admin/students/enrollment-requests");
}

/** أقساط اشتراك (للوحة الأقساط في جدول المدفوعات). */
export async function getPaymentInstallments(
  paymentId: string,
): Promise<InstallmentsActionResult<{ plan: PaymentPlan; total: number; currency: string; items: InstallmentItem[] }>> {
  try {
    await requireAdmin();
    const admin = createAdminClient();
    const { rows, primary } = await paymentGroup(admin, paymentId);
    const items = await loadInstallments(admin, rows.map((r) => String(r.id)));
    return {
      success: true,
      data: {
        plan: primary.payment_plan === "installments" ? "installments" : "full",
        total: rows.reduce((s, r) => s + (Number(r.amount_total) || 0), 0),
        currency: normalizeCurrency(primary.currency),
        items,
      },
    };
  } catch (error) {
    return fail(error);
  }
}

export interface InstallmentPaymentPatch {
  id: string;
  amount_paid: number;
  amount_egp: number;
  payment_status: "paid" | "partial" | "unpaid";
  payment_plan: PaymentPlan;
}

export async function savePaymentInstallments(
  paymentId: string,
  plan: PaymentPlan,
  items: unknown,
): Promise<InstallmentsActionResult<{ items: InstallmentItem[]; payments: InstallmentPaymentPatch[] }>> {
  try {
    await requireAdmin();
    const admin = createAdminClient();
    const saved = await writeInstallments(admin, paymentId, plan === "installments" ? "installments" : "full", items);
    const { rows } = await paymentGroup(admin, paymentId);
    refresh();
    return {
      success: true,
      data: {
        items: saved,
        payments: rows.map((r) => ({
          id: String(r.id),
          amount_paid: Number(r.amount_paid) || 0,
          amount_egp: Number(r.amount_egp) || 0,
          payment_status: (r.payment_status as InstallmentPaymentPatch["payment_status"]) ?? "unpaid",
          payment_plan: r.payment_plan === "installments" ? "installments" : "full",
        })),
      },
    };
  } catch (error) {
    return fail(error);
  }
}
