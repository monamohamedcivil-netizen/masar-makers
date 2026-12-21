"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { resolveOfferSelf } from "@/lib/links/destinations";

export type PlatformAnnouncementType =
  | "offer"
  | "course"
  | "news"
  | "achievement"
  | "alert";

export type PlatformAnnouncement = {
  id: string;
  type: PlatformAnnouncementType;
  title: string;
  title_en: string | null;
  description: string | null;
  description_en: string | null;
  button_text: string;
  button_text_en: string | null;
  href: string;
  /** The button opens the platform chat (instead of the link). */
  opens_chat?: boolean;
  chat_reply?: string | null;
  chat_reply_en?: string | null;
  is_active: boolean;
  display_order: number;
  starts_at: string | null;
  ends_at: string | null;
  created_at: string;
  updated_at: string;
  /** شاشة العروض المنبثقة (jsonb) ووجهة الزر المختارة (jsonb). */
  offer_popup?: unknown;
  link_config?: unknown;
  /** الكورس الذي يفتح الشات تفاصيله عند الضغط على الزر. */
  chat_course_id?: string | null;
  chat_options?: string | null;
};

export type AnnouncementActionResult = {
  success: boolean;
  message: string;
  id?: string;
};

async function requireAdmin() {
  const supabase = await createClient();

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    throw new Error("يجب تسجيل الدخول أولًا.");
  }

  const { data: profile, error: profileError } =
    await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .maybeSingle();

  const role = String(profile?.role ?? "").toLowerCase();

  if (
    profileError ||
    !["admin", "super_admin"].includes(role)
  ) {
    throw new Error(
      "ليس لديك صلاحية لإدارة الإعلانات.",
    );
  }

  return supabase;
}

function normalizeNullableDate(value: string | null | undefined) {
  const trimmed = value?.trim();

  if (!trimmed) {
    return null;
  }

  const date = new Date(trimmed);

  if (Number.isNaN(date.getTime())) {
    return null;
  }

  return date.toISOString();
}

export async function getAdminPlatformAnnouncements(): Promise<
  PlatformAnnouncement[]
> {
  const supabase = await requireAdmin();

  const { data, error } = await supabase
    .from("platform_announcements")
    .select("*")
    .order("display_order", { ascending: true })
    .order("created_at", { ascending: false });

  if (error) {
    throw new Error(error.message);
  }

  return (data ?? []) as PlatformAnnouncement[];
}

export async function createPlatformAnnouncement(input: {
  type: PlatformAnnouncementType;
  title: string;
  titleEn?: string;
  description?: string;
  descriptionEn?: string;
  buttonText?: string;
  buttonTextEn?: string;
  href?: string;
  opensChat?: boolean;
  chatReply?: string;
  chatReplyEn?: string;
  chatCourseId?: string;
  chatOptions?: string;
  isActive?: boolean;
  displayOrder?: number;
  startsAt?: string;
  endsAt?: string;
  /** اختياري: لا يُكتب في قاعدة البيانات إلا إذا أُرسل. */
  offerPopup?: unknown;
  linkConfig?: unknown;
}): Promise<AnnouncementActionResult> {
  const supabase = await requireAdmin();

  const title = input.title.trim();

  if (!title) {
    return {
      success: false,
      message: "عنوان الإعلان مطلوب.",
    };
  }

  const startsAt = normalizeNullableDate(input.startsAt);
  const endsAt = normalizeNullableDate(input.endsAt);

  if (
    startsAt &&
    endsAt &&
    new Date(endsAt) <= new Date(startsAt)
  ) {
    return {
      success: false,
      message: "تاريخ انتهاء الإعلان يجب أن يكون بعد تاريخ البداية.",
    };
  }

  const { data: created, error } = await supabase
    .from("platform_announcements")
    .insert({
      type: input.type,
      title,
      title_en: input.titleEn?.trim() || null,
      description: input.description?.trim() || null,
      description_en: input.descriptionEn?.trim() || null,
      button_text: input.buttonText?.trim() || "التفاصيل",
      button_text_en: input.buttonTextEn?.trim() || "Details",
      href: input.href?.trim() || "#",
      opens_chat: Boolean(input.opensChat),
      chat_reply: input.chatReply?.trim() || null,
      chat_reply_en: input.chatReplyEn?.trim() || null,
      is_active: input.isActive ?? true,
      display_order: Number(input.displayOrder ?? 0),
      starts_at: startsAt,
      ends_at: endsAt,
      ...(input.chatCourseId !== undefined ? { chat_course_id: input.chatCourseId.trim() || null } : {}),
      ...(input.chatOptions !== undefined ? { chat_options: input.chatOptions === "main" ? "main" : "course" } : {}),
      ...(input.offerPopup !== undefined ? { offer_popup: input.offerPopup } : {}),
      ...(input.linkConfig !== undefined ? { link_config: input.linkConfig } : {}),
    })
    .select("id")
    .single();

  if (error) {
    return {
      success: false,
      message: error.message,
    };
  }

  // زرار «يفتح صورة الإعلان المنبثق»: الرابط محتاج رقم الإعلان اللي لسه اتعمل.
  const createdId = created?.id as string | undefined;
  const createdHref = input.href?.trim() || "#";
  if (createdId && resolveOfferSelf(createdHref, createdId) !== createdHref) {
    await supabase
      .from("platform_announcements")
      .update({ href: resolveOfferSelf(createdHref, createdId) })
      .eq("id", createdId);
  }

  revalidatePath("/admin/content/announcements");
  revalidatePath("/");

  return {
    success: true,
    message: "تم إنشاء الإعلان بنجاح.",
    id: created?.id as string | undefined,
  };
}

export async function updatePlatformAnnouncement(
  id: string,
  input: {
    type: PlatformAnnouncementType;
    title: string;
    titleEn?: string;
    description?: string;
    descriptionEn?: string;
    buttonText?: string;
    buttonTextEn?: string;
    href?: string;
    opensChat?: boolean;
    chatReply?: string;
    chatReplyEn?: string;
    chatCourseId?: string;
  chatOptions?: string;
    isActive?: boolean;
    displayOrder?: number;
    startsAt?: string;
    endsAt?: string;
    offerPopup?: unknown;
    linkConfig?: unknown;
  },
): Promise<AnnouncementActionResult> {
  const supabase = await requireAdmin();

  if (!id) {
    return {
      success: false,
      message: "رقم الإعلان غير موجود.",
    };
  }

  const title = input.title.trim();

  if (!title) {
    return {
      success: false,
      message: "عنوان الإعلان مطلوب.",
    };
  }

  const startsAt = normalizeNullableDate(input.startsAt);
  const endsAt = normalizeNullableDate(input.endsAt);

  if (
    startsAt &&
    endsAt &&
    new Date(endsAt) <= new Date(startsAt)
  ) {
    return {
      success: false,
      message: "تاريخ انتهاء الإعلان يجب أن يكون بعد تاريخ البداية.",
    };
  }

  const { error } = await supabase
    .from("platform_announcements")
    .update({
      type: input.type,
      title,
      title_en: input.titleEn?.trim() || null,
      description: input.description?.trim() || null,
      description_en: input.descriptionEn?.trim() || null,
      button_text: input.buttonText?.trim() || "التفاصيل",
      button_text_en: input.buttonTextEn?.trim() || "Details",
      href: resolveOfferSelf(input.href?.trim() || "#", id) || "#",
      opens_chat: Boolean(input.opensChat),
      chat_reply: input.chatReply?.trim() || null,
      chat_reply_en: input.chatReplyEn?.trim() || null,
      is_active: input.isActive ?? true,
      display_order: Number(input.displayOrder ?? 0),
      starts_at: startsAt,
      ends_at: endsAt,
      ...(input.chatCourseId !== undefined ? { chat_course_id: input.chatCourseId.trim() || null } : {}),
      ...(input.chatOptions !== undefined ? { chat_options: input.chatOptions === "main" ? "main" : "course" } : {}),
      ...(input.offerPopup !== undefined ? { offer_popup: input.offerPopup } : {}),
      ...(input.linkConfig !== undefined ? { link_config: input.linkConfig } : {}),
    })
    .eq("id", id);

  if (error) {
    return {
      success: false,
      message: error.message,
    };
  }

  revalidatePath("/admin/content/announcements");
  revalidatePath("/");

  return {
    success: true,
    message: "تم حفظ تعديلات الإعلان.",
  };
}

export async function togglePlatformAnnouncement(
  id: string,
  isActive: boolean,
): Promise<AnnouncementActionResult> {
  const supabase = await requireAdmin();

  const { error } = await supabase
    .from("platform_announcements")
    .update({
      is_active: isActive,
    })
    .eq("id", id);

  if (error) {
    return {
      success: false,
      message: error.message,
    };
  }

  revalidatePath("/admin/content/announcements");
  revalidatePath("/");

  return {
    success: true,
    message: isActive
      ? "تم تفعيل الإعلان."
      : "تم إيقاف الإعلان.",
  };
}

export async function deletePlatformAnnouncement(
  id: string,
): Promise<AnnouncementActionResult> {
  const supabase = await requireAdmin();

  const { error } = await supabase
    .from("platform_announcements")
    .delete()
    .eq("id", id);

  if (error) {
    return {
      success: false,
      message: error.message,
    };
  }

  revalidatePath("/admin/content/announcements");
  revalidatePath("/");

  return {
    success: true,
    message: "تم حذف الإعلان.",
  };
}
/** حفظ ترتيب ظهور الإعلانات (الأقل أولًا). يستقبل الصفوف التي تغيّر ترتيبها فقط. */
export async function reorderPlatformAnnouncements(
  items: Array<{ id: string; displayOrder: number }>,
): Promise<AnnouncementActionResult> {
  const supabase = await requireAdmin();

  const list = Array.isArray(items) ? items.slice(0, 200) : [];
  const uuid = /^[0-9a-f-]{36}$/i;
  if (
    list.some(
      (item) =>
        !uuid.test(String(item?.id ?? "")) ||
        !Number.isInteger(item.displayOrder) ||
        item.displayOrder < 0 ||
        item.displayOrder > 100000,
    )
  ) {
    return { success: false, message: "بيانات الترتيب غير صحيحة." };
  }

  for (const item of list) {
    const { error } = await supabase
      .from("platform_announcements")
      .update({ display_order: item.displayOrder })
      .eq("id", item.id);
    if (error) {
      return { success: false, message: error.message };
    }
  }

  revalidatePath("/admin/content/announcements");
  revalidatePath("/");

  return { success: true, message: "تم حفظ ترتيب الإعلانات." };
}
