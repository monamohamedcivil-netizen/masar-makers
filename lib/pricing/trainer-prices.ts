import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { getsTrainerPricing } from "@/lib/accounts/account-type";
import {
  DEFAULT_TRAINER_PERCENT,
  clampPercent,
  trainerKey,
  type TrainerOverride,
} from "@/lib/pricing/trainer-shared";

export type TrainerPricing = {
  /** ملف SQL الخاص بأسعار المدربين مُطبَّق. */
  ready: boolean;
  percent: number;
  overrides: Map<string, TrainerOverride>;
  list: TrainerOverride[];
};

/** النسبة العامة + التعديلات اليدوية (تتحمّل غياب الجدول قبل تشغيل ملف SQL: 20% بدون تعديلات). */
export async function loadTrainerPricing(db: SupabaseClient): Promise<TrainerPricing> {
  const [settingsRes, overridesRes] = await Promise.all([
    db.from("price_offer_settings").select("trainer_discount_percent").eq("id", 1).maybeSingle(),
    db
      .from("trainer_price_overrides")
      .select("kind,course_id,variant_id,currency_code,discount_percent,price"),
  ]);

  const percent = settingsRes.error
    ? DEFAULT_TRAINER_PERCENT
    : clampPercent(
        (settingsRes.data as { trainer_discount_percent?: unknown } | null)
          ?.trainer_discount_percent,
      );

  const list: TrainerOverride[] = overridesRes.error
    ? []
    : ((overridesRes.data ?? []) as Array<Record<string, unknown>>).map((r) => ({
        kind: r.kind === "oneday" ? "oneday" : "course",
        course_id: String(r.course_id),
        variant_id: (r.variant_id as string | null) ?? null,
        currency_code: String(r.currency_code).toUpperCase(),
        discount_percent: r.discount_percent == null ? null : Number(r.discount_percent),
        price: r.price == null ? null : Number(r.price),
      }));

  const overrides = new Map<string, TrainerOverride>();
  for (const o of list) {
    overrides.set(trainerKey(o.kind, o.course_id, o.variant_id, o.currency_code), o);
  }

  return {
    ready: !settingsRes.error && !overridesRes.error,
    percent,
    overrides,
    list,
  };
}

/** هل المستخدم ليه أسعار المدربين؟ (مدرب أو MM Team). أي خطأ = لأ. */
export async function isTrainerUser(db: SupabaseClient, userId: string | null | undefined): Promise<boolean> {
  if (!userId) return false;
  const { data, error } = await db.from("profiles").select("role,is_mm_team").eq("id", userId).maybeSingle();
  if (error) return false;
  const row = data as { role?: unknown; is_mm_team?: unknown } | null;
  return getsTrainerPricing(row?.role, row?.is_mm_team);
}
