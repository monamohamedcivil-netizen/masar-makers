"use server";

import { revalidatePath } from "next/cache";

import { requireAdmin } from "@/lib/auth/require-admin";
import { CURRENCIES } from "@/lib/pricing/offer-table";
import { clampPercent, type TrainerOverride } from "@/lib/pricing/trainer-shared";
import { createAdminClient } from "@/lib/supabase/server";

type Result<T = undefined> = { success: boolean; message?: string; data?: T };

const UUID = /^[0-9a-f-]{36}$/i;
const NOT_READY = "شغّلي ملف 20261130_trainer_and_team_accounts.sql في Supabase أولًا.";

function fail(error: unknown): Result<never> {
  const message = error instanceof Error ? error.message : "تعذر الحفظ";
  return {
    success: false,
    message: /trainer_price_overrides|trainer_discount_percent|does not exist|schema cache/i.test(message)
      ? NOT_READY
      : message,
  };
}

/** نسبة خصم المدرب العامة (لكل الكورسات واليوم الواحد بدون تعديل خاص). */
export async function saveTrainerPercent(percent: number): Promise<Result<number>> {
  try {
    await requireAdmin();
    const n = Number(percent);
    if (!Number.isFinite(n) || n < 0 || n > 100) return { success: false, message: "النسبة بين 0 و 100." };
    const value = clampPercent(n);
    const admin = createAdminClient();
    const { data, error } = await admin
      .from("price_offer_settings")
      .update({ trainer_discount_percent: value })
      .eq("id", 1)
      .select("id");
    if (error) throw new Error(error.message);
    if (!data?.length) {
      const { error: insertError } = await admin
        .from("price_offer_settings")
        .insert({ id: 1, trainer_discount_percent: value });
      if (insertError) throw new Error(insertError.message);
    }
    revalidatePath("/admin/prices");
    return { success: true, data: value };
  } catch (error) {
    return fail(error);
  }
}

export type TrainerOverrideInput = {
  kind: "course" | "oneday";
  courseId: string;
  variantId: string | null;
  currency: string;
  /** percent: نسبة خاصة (تلغي السعر الثابت) · price: سعر ثابت · reset: الرجوع للنسبة العامة */
  field: "percent" | "price" | "reset";
  value: number | null;
};

/** تعديل سعر المدرب لكورس/مستوى/عملة بعينه. */
export async function saveTrainerOverride(input: TrainerOverrideInput): Promise<Result<TrainerOverride>> {
  try {
    const { user } = await requireAdmin();
    const currency = String(input.currency).toUpperCase();
    if (
      (input.kind !== "course" && input.kind !== "oneday") ||
      !UUID.test(input.courseId) ||
      (input.variantId !== null && !UUID.test(input.variantId)) ||
      !(CURRENCIES as readonly string[]).includes(currency) ||
      currency === "USD" // الدولار للعرض فقط في جدول الأسعار
    ) {
      return { success: false, message: "بيانات غير صحيحة." };
    }
    const variantId = input.kind === "oneday" ? null : input.variantId;

    let patch: { discount_percent: number | null; price: number | null };
    if (input.field === "reset") {
      patch = { discount_percent: null, price: null };
    } else if (input.field === "percent") {
      const n = Number(input.value);
      if (input.value == null || !Number.isFinite(n) || n < 0 || n > 100)
        return { success: false, message: "النسبة بين 0 و 100." };
      patch = { discount_percent: clampPercent(n), price: null };
    } else {
      const n = Number(input.value);
      if (input.value == null || !Number.isFinite(n) || n <= 0)
        return { success: false, message: "اكتبي سعرًا أكبر من صفر." };
      patch = { discount_percent: null, price: Math.round(n) };
    }

    const admin = createAdminClient();
    let q = admin
      .from("trainer_price_overrides")
      .select("id")
      .eq("kind", input.kind)
      .eq("course_id", input.courseId)
      .eq("currency_code", currency);
    q = variantId ? q.eq("variant_id", variantId) : q.is("variant_id", null);
    const { data: existing, error: findError } = await q.maybeSingle();
    if (findError) throw new Error(findError.message);

    const now = new Date().toISOString();
    if (existing) {
      const { error } = await admin
        .from("trainer_price_overrides")
        .update({ ...patch, updated_by: user.id, updated_at: now })
        .eq("id", existing.id);
      if (error) throw new Error(error.message);
    } else if (input.field !== "reset") {
      const { error } = await admin.from("trainer_price_overrides").insert({
        kind: input.kind,
        course_id: input.courseId,
        variant_id: variantId,
        currency_code: currency,
        ...patch,
        updated_by: user.id,
      });
      if (error) throw new Error(error.message);
    }

    revalidatePath("/admin/prices");
    return {
      success: true,
      data: {
        kind: input.kind,
        course_id: input.courseId,
        variant_id: variantId,
        currency_code: currency,
        ...patch,
      },
    };
  } catch (error) {
    return fail(error);
  }
}
