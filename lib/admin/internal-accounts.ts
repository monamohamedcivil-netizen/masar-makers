import { cache } from "react";

import { createAdminClient } from "@/lib/supabase/server";

/*
 * حسابات «فريق MM» (خاصة بالفريق) تُستخدم لتجربة المنصة كطلاب.
 *
 * هذه الحسابات تعمل كأي طالب عادي بالكامل (تقييم، مشاريع، سحب شهري...)،
 * لكنها لا تُحتسب في أرقام لوحة التحكم (عدد الطلاب والاشتراكات).
 * حسابات الأدمن والسوبر أدمن تُستبعد من الإحصائيات بنفس الطريقة.
 *
 * المصدر: profiles.is_internal («فريق MM» في جدول الطلاب بلوحة التحكم).
 * القائمة التالية احتياطية فقط إلى أن يُشغَّل ملف
 * supabase/migrations/20261130_trainer_and_team_accounts.sql
 */
export const INTERNAL_ACCOUNT_EMAILS: readonly string[] = [
  "mona.mohamed.civil@gmail.com",
  "mona_abdallah2013@hotmail.com",
  "mona.abdallah.civil@gmail.com",
  "mobility.makers.civil@gmail.com",
  "mino.moor22@gmail.com",
  "m.f.sherif@gmail.com",
];

export type InternalAccounts = { ids: string[]; emails: string[] };

/** المستبعَدون من الإحصائيات: فريق MM + الأدمن + السوبر أدمن (معرّفات وإيميلات بأحرف صغيرة). */
// cache: بيتحسب مرة واحدة في كل طلب صفحة بدل 4-5 مرات (سرعة لوحة التحكم، منى 25/12/2026).
export const getInternalAccounts = cache(async function getInternalAccounts(): Promise<InternalAccounts> {
  const admin = createAdminClient();

  const { data, error } = await admin
    .from("profiles")
    .select("id,email")
    .or("is_internal.eq.true,role.in.(admin,super_admin)");

  if (!error) {
    return {
      ids: (data ?? []).map((row) => String(row.id)),
      emails: (data ?? [])
        .map((row) => String(row.email ?? "").trim().toLowerCase())
        .filter(Boolean),
    };
  }

  // العمود غير موجود بعد: نفس السلوك القديم بالقائمة الثابتة.
  const [{ data: fallback, error: fallbackError }, { data: admins }] =
    await Promise.all([
      admin.from("profiles").select("id,email").in("email", [...INTERNAL_ACCOUNT_EMAILS]),
      admin.from("profiles").select("id,email").in("role", ["admin", "super_admin"]),
    ]);

  if (fallbackError) {
    console.error("Failed to load internal accounts:", fallbackError.message);
  }

  const rows = [...(fallback ?? []), ...(admins ?? [])];
  return {
    ids: [...new Set(rows.map((row) => String(row.id)))],
    emails: [
      ...new Set([
        ...INTERNAL_ACCOUNT_EMAILS,
        ...rows.map((row) => String(row.email ?? "").trim().toLowerCase()).filter(Boolean),
      ]),
    ],
  };
});

/** معرّفات (user_id) الحسابات الداخلية، للاستبعاد من الإحصائيات فقط. */
export async function getInternalAccountUserIds(): Promise<string[]> {
  return (await getInternalAccounts()).ids;
}

/** هل هذا الحساب (بالمعرّف أو بأي من الإيميلات) من فريق MM؟ */
export async function isInternalAccount(input: {
  userId?: unknown;
  emails?: unknown[];
}): Promise<boolean> {
  const { ids, emails } = await getInternalAccounts();
  if (input.userId && ids.includes(String(input.userId))) return true;
  const set = new Set(emails);
  return (input.emails ?? []).some((e) => {
    const v = String(e ?? "").trim().toLowerCase();
    return v !== "" && set.has(v);
  });
}

/**
 * هل صف مدفوعات يخص حسابًا داخليًا؟ (بـ user_id أو بالبريد، وقد يحوي أكثر من بريد).
 * يُستخدم لاستبعاد الفريق من المتابعات والتنبيهات.
 */
export async function getInternalPaymentMatcher() {
  const internal = await getInternalAccounts();
  const ids = new Set(internal.ids);
  const emails = new Set(internal.emails);
  return (row: { user_id?: unknown; email?: unknown }): boolean => {
    if (row.user_id && ids.has(String(row.user_id))) return true;
    const found =
      String(row.email ?? "")
        .toLowerCase()
        .match(/[^\s,&;]+@[^\s,&;]+\.[^\s,&;]+/g) ?? [];
    return found.some((e) => emails.has(e));
  };
}
