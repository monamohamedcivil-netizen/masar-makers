"use server";

import { revalidatePath } from "next/cache";

import { requireAdmin } from "@/lib/auth/require-admin";
import { sendMmTeamWelcomeEmail } from "@/lib/email/send-mm-team-welcome-email";
import { createAdminClient } from "@/lib/supabase/server";
import {
  EDITABLE_ACCOUNT_TYPES,
  isAdminRole,
  type EditableAccountType,
} from "@/lib/accounts/account-type";

export interface AccountTypeResult {
  success: boolean;
  message: string;
}

/*
 * تغيير نوع الحساب من جدول الطلاب: طالب / مدرب / MM Team / فريق MM.
 * - لا يمكن تحويل أي حساب إلى أدمن، ولا تغيير حساب أدمن من هنا.
 * - الصلاحيات كلها صلاحيات طالب؛ المدرب فقط يرى أسعار المدربين.
 */
export async function setStudentAccountType(
  userId: string,
  type: string,
): Promise<AccountTypeResult> {
  try {
    // جلسة الأدمن نفسه: جدول profiles لا يسمح بالتعديل بمفتاح الخدمة،
    // والتعديل مسموح للأدمن بسياسة profiles_update_own_or_admin.
    const { user, supabase } = await requireAdmin();

    if (!userId) return { success: false, message: "الحساب غير محدد." };
    if (userId === user.id)
      return { success: false, message: "لا يمكن تغيير نوع حسابك أنتِ من هنا." };
    if (!(EDITABLE_ACCOUNT_TYPES as readonly string[]).includes(type))
      return { success: false, message: "نوع الحساب غير صحيح." };

    const { data: profile, error: loadError } = await supabase
      .from("profiles")
      .select("id,role,is_mm_team,email,full_name")
      .eq("id", userId)
      .maybeSingle();

    if (loadError) return { success: false, message: loadError.message };
    if (!profile) return { success: false, message: "الحساب غير موجود." };
    if (isAdminRole(profile.role))
      return { success: false, message: "حسابات الأدمن لا تتغير من هذا الجدول." };

    const next = type as EditableAccountType;
    const patch = {
      role: next === "instructor" ? "instructor" : "student",
      is_internal: next === "team",
      is_mm_team: next === "mm_team",
    };

    const { data: updated, error } = await supabase
      .from("profiles")
      .update(patch)
      .eq("id", userId)
      // حماية إضافية: لا نلمس صف أدمن حتى لو تغيّر دوره أثناء الطلب.
      .not("role", "in", "(admin,super_admin)")
      .select("id");

    if (error) {
      if (/is_mm_team/i.test(error.message)) {
        return {
          success: false,
          message: "شغّلي ملف 20261224_mm_team_accounts.sql في Supabase أولًا.",
        };
      }
      if (/is_internal/i.test(error.message)) {
        return {
          success: false,
          message:
            "شغّلي ملف 20261130_trainer_and_team_accounts.sql في Supabase أولًا.",
        };
      }
      return { success: false, message: error.message };
    }

    if (!updated?.length) {
      return { success: false, message: "لم يتم الحفظ، حدّثي الصفحة وحاولي مرة أخرى." };
    }

    revalidatePath("/admin/students");
    revalidatePath("/admin/dashboard");

    // أول ما الحساب يتحوّل MM Team: إشعار على المنصة بيفتح البادج + إيميل ترحيب (منى 24/12/2026).
    if (next === "mm_team" && profile.is_mm_team !== true) {
      const welcomed = await welcomeMmTeamMember({
        userId,
        email: String(profile.email ?? ""),
        fullName: String(profile.full_name ?? ""),
      });
      return {
        success: true,
        message: welcomed
          ? "تم التحويل لـ MM Team، واتبعتله إيميل ترحيب وإشعار."
          : "تم التحويل لـ MM Team، بس الترحيب ما اتبعتش كامل (راجعي الإيميل/الإشعار).",
      };
    }

    return { success: true, message: "تم تغيير نوع الحساب." };
  } catch (error) {
    return {
      success: false,
      message: error instanceof Error ? error.message : "تعذر تغيير نوع الحساب.",
    };
  }
}

async function welcomeMmTeamMember({
  userId,
  email,
  fullName,
}: {
  userId: string;
  email: string;
  fullName: string;
}): Promise<boolean> {
  const firstName = fullName.replace(/\s+/g, " ").trim().split(" ")[0] || "";
  let ok = true;

  try {
    const db = createAdminClient();
    const { data: note, error } = await db
      .from("notifications")
      .insert({
        title: "💛 أهلًا بيك في MM Team",
        body: `${firstName ? `مبروك يا ${firstName}! ` : "مبروك! "}بقيت رسميًا عضو في فريق صناع المسار. اضغط لعرض بادج MM Team.`,
        type: "announcement",
        action_url: "/dashboard?badge=mm-team",
      })
      .select("id")
      .single();
    if (error || !note) throw error ?? new Error("NOTIFICATION_NOT_CREATED");
    const { error: recipientError } = await db
      .from("notification_recipients")
      .insert({ notification_id: note.id, user_id: userId });
    if (recipientError) throw recipientError;
  } catch (error) {
    ok = false;
    console.error("MM TEAM NOTIFICATION FAILED", error);
  }

  if (email) {
    try {
      const { error } = await sendMmTeamWelcomeEmail({ name: firstName, email });
      if (error) throw error;
    } catch (error) {
      ok = false;
      console.error("MM TEAM WELCOME EMAIL FAILED", error);
    }
  } else {
    ok = false;
  }

  return ok;
}
