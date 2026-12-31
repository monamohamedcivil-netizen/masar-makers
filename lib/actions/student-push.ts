"use server";

import { createAdminClient, createClient } from "@/lib/supabase/server";

/* تفعيل/إلغاء إشعارات الموبايل للطالب على الجهاز الحالي (منى 31/12/2026). */

type Result = { ok: true } | { ok: false; error: string };

export async function saveStudentPushSubscription(sub: {
  endpoint: string;
  p256dh: string;
  auth: string;
  userAgent?: string;
}): Promise<Result> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "سجّل دخولك الأول." };
  if (!sub?.endpoint?.startsWith("https://") || !sub.p256dh || !sub.auth) {
    return { ok: false, error: "اشتراك غير صالح." };
  }
  const { error } = await createAdminClient()
    .from("student_push_subscriptions")
    .upsert(
      {
        user_id: user.id,
        endpoint: sub.endpoint,
        p256dh: sub.p256dh,
        auth: sub.auth,
        user_agent: (sub.userAgent ?? "").slice(0, 300),
      },
      { onConflict: "endpoint" },
    );
  if (error) return { ok: false, error: "تعذّر تفعيل الإشعارات." };
  return { ok: true };
}

export async function removeStudentPushSubscription(endpoint: string): Promise<Result> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "سجّل دخولك الأول." };
  await createAdminClient()
    .from("student_push_subscriptions")
    .delete()
    .eq("endpoint", String(endpoint ?? ""))
    .eq("user_id", user.id);
  return { ok: true };
}
