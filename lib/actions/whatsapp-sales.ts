"use server";

import { revalidatePath } from "next/cache";

import { createAdminClient, createClient } from "@/lib/supabase/server";

const PAGE =
  "/admin/whatsapp-sales";

async function adminClient() {
  const supabase =
    await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    throw new Error("غير مصرح.");
  }

  const { data: profile } =
    await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .single();

  if (!["admin", "super_admin"].includes(String(profile?.role ?? ""))) {
    throw new Error(
      "هذه العملية للإدارة فقط.",
    );
  }

  return supabase;
}

function text(
  formData: FormData,
  key: string,
) {
  return String(
    formData.get(key) ?? "",
  ).trim();
}

function nullable(
  formData: FormData,
  key: string,
) {
  const value = text(
    formData,
    key,
  );

  return value || null;
}

function checked(
  formData: FormData,
  key: string,
) {
  return (
    formData.get(key) === "on"
  );
}

function number(
  formData: FormData,
  key: string,
  fallback = 0,
) {
  const value = Number(
    formData.get(key),
  );

  return Number.isFinite(value)
    ? value
    : fallback;
}

/** Optional columns (English text, picture/video links): only the ones present in the form; empty = cleared. */
function extra(
  formData: FormData,
  keys: string[],
) {
  const out: Record<string, string | null> = {};
  for (const key of keys) {
    if (formData.has(key)) {
      out[key] = nullable(formData, key);
    }
  }
  return out;
}

function refresh() {
  revalidatePath(PAGE);
}

/**
 * Offer names written in the chat price menus also appear in «العروض والخصومات»
 * (payments tab) so they can be picked for payments. Added with 0% (fixed-price offer);
 * never fails the price save.
 */
async function syncFinanceOffer(label: string | null | undefined) {
  const name = String(label ?? "").trim();
  if (!name || name.startsWith("مكافأة")) return;
  try {
    const admin = createAdminClient();
    const { data: found } = await admin
      .from("finance_offers")
      .select("id")
      .eq("name", name)
      .limit(1)
      .maybeSingle();
    if (found?.id) return;
    await admin
      .from("finance_offers")
      .insert({ name, discount_percent: 0, sort_order: 100, is_active: true });
    revalidatePath("/admin/finance/payments");
  } catch {
    // The price itself is saved; the offer list can be updated later.
  }
}

/* =========================
   SETTINGS
========================= */

async function updateBotSettingsImpl(
  formData: FormData,
) {
  const supabase =
    await adminClient();

  const { error } =
    await supabase
      .from(
        "whatsapp_bot_settings",
      )
      .update({
        bot_enabled:
          checked(
            formData,
            "bot_enabled",
          ),

        greeting_text:
          text(
            formData,
            "greeting_text",
          ),

        human_mode_hours:
          number(
            formData,
            "human_mode_hours",
            24,
          ),

        unknown_message_behavior:
          text(
            formData,
            "unknown_message_behavior",
          ),

        updated_at:
          new Date().toISOString(),
      })
      .eq("id", 1);

  if (error) {
    throw new Error(
      error.message,
    );
  }

  refresh();
}

/* =========================
   COURSES
========================= */

async function createCourseImpl(
  formData: FormData,
) {
  const supabase =
    await adminClient();

  const courseKey =
    text(
      formData,
      "course_key",
    );

  const title =
    text(
      formData,
      "title",
    );

  const whatsappLabel =
    text(
      formData,
      "whatsapp_label",
    ) || title;

  if (
    whatsappLabel.length > 24
  ) {
    throw new Error(
      "اسم الكورس الظاهر في قائمة WhatsApp يجب ألا يتجاوز 24 حرفًا.",
    );
  }

  const {
    data: course,
    error,
  } = await supabase
    .from("whatsapp_courses")
    .insert({
      ...extra(formData, ["short_description_en","details_en","variants_prompt_en","outline_video_url"]),
      course_key: courseKey,
      title,

      whatsapp_label:
        whatsappLabel,

      track:
        nullable(
          formData,
          "track",
        ),

      short_description:
        nullable(
          formData,
          "short_description",
        ),

      details:
        nullable(
          formData,
          "details",
        ),

      intro_video_url:
        nullable(
          formData,
          "intro_video_url",
        ),

      course_url:
        nullable(
          formData,
          "course_url",
        ),

      has_variants:
        checked(
          formData,
          "has_variants",
        ),

      variants_prompt:
        text(
          formData,
          "variants_prompt",
        ) ||
        "أنواع الكورس",

      sort_order:
        number(
          formData,
          "sort_order",
          100,
        ),

      is_active: true,
      whatsapp_visible: true,
    })
    .select("id")
    .single();

  if (error || !course) {
    throw new Error(
      error?.message ??
        "تعذر إنشاء الكورس.",
    );
  }

  
  }

  refresh();


async function updateCourseImpl(
  formData: FormData,
) {
  const supabase =
    await adminClient();

  const id =
    text(
      formData,
      "id",
    );

  const title =
    text(
      formData,
      "title",
    );

  const whatsappLabel =
    text(
      formData,
      "whatsapp_label",
    ) || title;

  if (
    whatsappLabel.length > 24
  ) {
    throw new Error(
      "اسم WhatsApp يجب ألا يتجاوز 24 حرفًا.",
    );
  }

  const visible =
    checked(
      formData,
      "whatsapp_visible",
    );

  const active =
    checked(
      formData,
      "is_active",
    );

  const sortOrder =
    number(
      formData,
      "sort_order",
    );

  const { error } =
    await supabase
      .from("whatsapp_courses")
      .update({
        ...extra(formData, ["short_description_en","details_en","variants_prompt_en","outline_video_url"]),
        title,
        whatsapp_label:
          whatsappLabel,

        track:
          nullable(
            formData,
            "track",
          ),

        short_description:
          nullable(
            formData,
            "short_description",
          ),

        details:
          nullable(
            formData,
            "details",
          ),

        intro_video_url:
          nullable(
            formData,
            "intro_video_url",
          ),

        course_url:
          nullable(
            formData,
            "course_url",
          ),

        has_variants:
          checked(
            formData,
            "has_variants",
          ),

        variants_prompt:
          text(
            formData,
            "variants_prompt",
          ) ||
          "أنواع الكورس",

        sort_order:
          sortOrder,

        is_active:
          active,

        whatsapp_visible:
          visible,

        updated_at:
          new Date().toISOString(),
      })
      .eq("id", id);

  if (error) {
    throw new Error(
      error.message,
    );
  }

  await supabase
    .from(
      "whatsapp_menu_items",
    )
    .update({
      label:
        whatsappLabel,

      sort_order:
        sortOrder,

      is_active:
        active &&
        visible,

      updated_at:
        new Date().toISOString(),
    })
    .eq("course_id", id)
    .eq(
      "action_type",
      "open_course",
    );

  refresh();
}

/* =========================
   VARIANTS
========================= */

async function createCourseVariantImpl(
  formData: FormData,
) {
  const supabase =
    await adminClient();

  const { error } =
    await supabase
      .from(
        "whatsapp_course_variants",
      )
      .insert({
        ...extra(formData, ["title_en","short_description_en","details_en"]),
        course_id:
          text(
            formData,
            "course_id",
          ),

        variant_key:
          text(
            formData,
            "variant_key",
          ),

        title:
          text(
            formData,
            "title",
          ),

        short_description:
          nullable(
            formData,
            "short_description",
          ),

        details:
          nullable(
            formData,
            "details",
          ),

        intro_video_url:
          nullable(
            formData,
            "intro_video_url",
          ),

        course_url:
          nullable(
            formData,
            "course_url",
          ),

        sort_order:
          number(
            formData,
            "sort_order",
            100,
          ),

        is_active: true,
        whatsapp_visible: true,
      });

  if (error) {
    throw new Error(
      error.message,
    );
  }

  refresh();
}

async function updateCourseVariantImpl(
  formData: FormData,
) {
  const supabase =
    await adminClient();

  const { error } =
    await supabase
      .from(
        "whatsapp_course_variants",
      )
      .update({
        ...extra(formData, ["title_en","short_description_en","details_en"]),
        title:
          text(
            formData,
            "title",
          ),

        short_description:
          nullable(
            formData,
            "short_description",
          ),

        details:
          nullable(
            formData,
            "details",
          ),

        intro_video_url:
          nullable(
            formData,
            "intro_video_url",
          ),

        course_url:
          nullable(
            formData,
            "course_url",
          ),

        sort_order:
          number(
            formData,
            "sort_order",
          ),

        is_active:
          checked(
            formData,
            "is_active",
          ),

        whatsapp_visible:
          checked(
            formData,
            "whatsapp_visible",
          ),

        updated_at:
          new Date().toISOString(),
      })
      .eq(
        "id",
        text(
          formData,
          "id",
        ),
      );

  if (error) {
    throw new Error(
      error.message,
    );
  }

  refresh();
}

/* =========================
   PRICES
========================= */

async function savePriceImpl(
  formData: FormData,
) {
  const supabase =
    await adminClient();

  const courseId =
    text(
      formData,
      "course_id",
    );

  const variantId =
    nullable(
      formData,
      "variant_id",
    );

  const currencyCode =
    text(
      formData,
      "currency_code",
    ).toUpperCase();

  let existingQuery =
    supabase
      .from(
        "whatsapp_course_prices",
      )
      .select("id")
      .eq(
        "course_id",
        courseId,
      )
      .eq(
        "currency_code",
        currencyCode,
      );

  existingQuery =
    variantId
      ? existingQuery.eq(
          "variant_id",
          variantId,
        )
      : existingQuery.is(
          "variant_id",
          null,
        );

  const {
    data: existing,
    error: lookupError,
  } =
    await existingQuery.maybeSingle();

  if (lookupError) {
    throw new Error(
      lookupError.message,
    );
  }

  const originalText =
    text(
      formData,
      "original_price",
    );

  const offerStart =
    text(
      formData,
      "offer_start",
    );

  const offerEnd =
    text(
      formData,
      "offer_end",
    );

  const payload = {
    course_id:
      courseId,

    variant_id:
      variantId,

    currency_code:
      currencyCode,

    currency_label:
      text(
        formData,
        "currency_label",
      ),

    current_price:
      number(
        formData,
        "current_price",
      ),

    original_price:
      originalText
        ? Number(
            originalText,
          )
        : null,

    offer_label:
      nullable(
        formData,
        "offer_label",
      ),

    ...extra(formData, ["offer_label_en"]),

    offer_active:
      checked(
        formData,
        "offer_active",
      ),

    offer_start:
      offerStart
        ? new Date(
            offerStart,
          ).toISOString()
        : null,

    offer_end:
      offerEnd
        ? new Date(
            offerEnd,
          ).toISOString()
        : null,

    is_active:
      checked(
        formData,
        "is_active",
      ),

    sort_order:
      number(
        formData,
        "sort_order",
        100,
      ),

    updated_at:
      new Date().toISOString(),
  };

  const result =
    existing
      ? await supabase
          .from(
            "whatsapp_course_prices",
          )
          .update(payload)
          .eq(
            "id",
            existing.id,
          )
      : await supabase
          .from(
            "whatsapp_course_prices",
          )
          .insert(payload);

  if (result.error) {
    throw new Error(
      result.error.message,
    );
  }

  await syncFinanceOffer(payload.offer_label);

  refresh();
}

/** One-day journey price: the course's general price (no lesson_id) or a special price for one lecture. */
async function saveOneDayPriceImpl(
  formData: FormData,
) {
  const supabase =
    await adminClient();

  const courseId = text(formData, "course_id");
  const lessonId = nullable(formData, "lesson_id");
  const currencyCode = text(formData, "currency_code").toUpperCase();

  if (!courseId || !currencyCode) {
    throw new Error("اختاري الكورس والعملة.");
  }

  let existingQuery = supabase
    .from("whatsapp_oneday_prices")
    .select("id")
    .eq("course_id", courseId)
    .eq("currency_code", currencyCode);

  existingQuery = lessonId
    ? existingQuery.eq("lesson_id", lessonId)
    : existingQuery.is("lesson_id", null);

  const { data: existing, error: lookupError } =
    await existingQuery.maybeSingle();

  if (lookupError) {
    throw new Error(
      /whatsapp_oneday_prices/.test(lookupError.message)
        ? "جدول أسعار اليوم الواحد غير موجود بعد — يجب تطبيق ملف الترحيل 20261028_web_chat_oneday_prices.sql أولًا."
        : lookupError.message,
    );
  }

  const originalText = text(formData, "original_price");
  const offerStart = text(formData, "offer_start");
  const offerEnd = text(formData, "offer_end");

  const payload = {
    course_id: courseId,
    lesson_id: lessonId,
    currency_code: currencyCode,
    currency_label: text(formData, "currency_label"),
    current_price: number(formData, "current_price"),
    original_price: originalText ? Number(originalText) : null,
    offer_label: nullable(formData, "offer_label"),
    ...extra(formData, ["offer_label_en"]),
    offer_active: checked(formData, "offer_active"),
    offer_start: offerStart ? new Date(offerStart).toISOString() : null,
    offer_end: offerEnd ? new Date(offerEnd).toISOString() : null,
    is_active: checked(formData, "is_active"),
    sort_order: number(formData, "sort_order", 100),
    updated_at: new Date().toISOString(),
  };

  const result = existing
    ? await supabase.from("whatsapp_oneday_prices").update(payload).eq("id", existing.id)
    : await supabase.from("whatsapp_oneday_prices").insert(payload);

  if (result.error) {
    throw new Error(result.error.message);
  }

  await syncFinanceOffer(payload.offer_label);

  refresh();
}

/** Removes a lecture's special one-day price (the lecture goes back to the course's general price). */
async function deleteOneDayPriceImpl(
  formData: FormData,
) {
  const supabase =
    await adminClient();

  const id = text(formData, "id");
  if (!id) throw new Error("السعر غير موجود.");

  const { error } = await supabase
    .from("whatsapp_oneday_prices")
    .delete()
    .eq("id", id)
    .not("lesson_id", "is", null);

  if (error) {
    throw new Error(error.message);
  }

  refresh();
}

/** One-click offer control for ALL courses (per-course offers stay editable in the price editor). */
async function setGlobalOfferImpl(
  formData: FormData,
) {
  const supabase =
    await adminClient();

  const mode =
    text(formData, "mode");

  if (mode !== "enable" && mode !== "disable") {
    throw new Error("اختاري تفعيل أو إيقاف العرض.");
  }

  const patch: Record<string, unknown> = {
    offer_active: mode === "enable",
    updated_at: new Date().toISOString(),
  };

  if (mode === "enable") {
    const label = text(formData, "offer_label");
    if (label) patch.offer_label = label;
    const labelEn = text(formData, "offer_label_en");
    if (labelEn) patch.offer_label_en = labelEn;

    const start = text(formData, "offer_start");
    const end = text(formData, "offer_end");
    // Empty date = no date limit (clears an old one).
    patch.offer_start = start ? new Date(start).toISOString() : null;
    patch.offer_end = end ? new Date(end).toISOString() : null;

    if (
      start &&
      end &&
      new Date(end).getTime() <= new Date(start).getTime()
    ) {
      throw new Error("نهاية العرض يجب أن تكون بعد بدايته.");
    }
  }

  const { error } = await supabase
    .from("whatsapp_course_prices")
    .update(patch)
    .not("id", "is", null);

  if (error) {
    throw new Error(error.message);
  }

  if (mode === "enable") {
    await syncFinanceOffer(text(formData, "offer_label"));
  }

  refresh();
}

/* =========================
   ANSWERS
========================= */

async function createAnswerImpl(
  formData: FormData,
) {
  const supabase =
    await adminClient();

  const { error } =
    await supabase
      .from("whatsapp_answers")
      .insert({
        ...extra(formData, ["message_text_en","video_url"]),
        answer_key:
          text(
            formData,
            "answer_key",
          ),

        admin_name:
          text(
            formData,
            "admin_name",
          ),

        message_text:
          text(
            formData,
            "message_text",
          ),

        is_active: true,
      });

  if (error) {
    throw new Error(
      error.message,
    );
  }

  refresh();
}

async function updateAnswerImpl(
  formData: FormData,
) {
  const supabase =
    await adminClient();

  const { error } =
    await supabase
      .from("whatsapp_answers")
      .update({
        ...extra(formData, ["message_text_en","video_url"]),
        admin_name:
          text(
            formData,
            "admin_name",
          ),

        message_text:
          text(
            formData,
            "message_text",
          ),

        is_active:
          checked(
            formData,
            "is_active",
          ),

        updated_at:
          new Date().toISOString(),
      })
      .eq(
        "id",
        text(
          formData,
          "id",
        ),
      );

  if (error) {
    throw new Error(
      error.message,
    );
  }

  refresh();
}

/* =========================
   MENUS
========================= */

async function menuLimits(
  menuId: string,
) {
  const supabase =
    await adminClient();

  const { data, error } =
    await supabase
      .from("whatsapp_menus")
      .select(
        "interaction_type",
      )
      .eq("id", menuId)
      .single();

  if (error || !data) {
    throw new Error(
      "القائمة غير موجودة.",
    );
  }

  return {
    max:
      data.interaction_type ===
      "buttons"
        ? 3
        : 10,

    titleMax:
      data.interaction_type ===
      "buttons"
        ? 20
        : 24,
  };
}

async function createMenuImpl(
  formData: FormData,
) {
  const supabase =
    await adminClient();

  const type =
    text(
      formData,
      "interaction_type",
    );

  const { error } =
    await supabase
      .from("whatsapp_menus")
      .insert({
        ...extra(formData, ["header_text_en","body_text_en","footer_text_en"]),
        menu_key:
          text(
            formData,
            "menu_key",
          ),

        admin_name:
          text(
            formData,
            "admin_name",
          ),

        interaction_type:
          type,

        header_text:
          nullable(
            formData,
            "header_text",
          ),

        body_text:
          text(
            formData,
            "body_text",
          ),

        footer_text:
          nullable(
            formData,
            "footer_text",
          ),

        open_button_text:
          type === "list"
            ? nullable(
                formData,
                "open_button_text",
              )
            : null,

        sort_order:
          number(
            formData,
            "sort_order",
            100,
          ),

        is_active: true,
      });

  if (error) {
    throw new Error(
      error.message,
    );
  }

  refresh();
}

async function updateMenuImpl(
  formData: FormData,
) {
  const supabase =
    await adminClient();

  const type =
    text(
      formData,
      "interaction_type",
    );

  const { error } =
    await supabase
      .from("whatsapp_menus")
      .update({
        ...extra(formData, ["header_text_en","body_text_en","footer_text_en"]),
        admin_name:
          text(
            formData,
            "admin_name",
          ),

        interaction_type:
          type,

        header_text:
          nullable(
            formData,
            "header_text",
          ),

        body_text:
          text(
            formData,
            "body_text",
          ),

        footer_text:
          nullable(
            formData,
            "footer_text",
          ),

        open_button_text:
          type === "list"
            ? nullable(
                formData,
                "open_button_text",
              )
            : null,

        sort_order:
          number(
            formData,
            "sort_order",
          ),

        is_active:
          checked(
            formData,
            "is_active",
          ),

        updated_at:
          new Date().toISOString(),
      })
      .eq(
        "id",
        text(
          formData,
          "id",
        ),
      );

  if (error) {
    throw new Error(
      error.message,
    );
  }

  refresh();
}

async function createMenuItemImpl(
  formData: FormData,
) {
  const supabase =
    await adminClient();

  const menuId =
    text(
      formData,
      "menu_id",
    );

  const limits =
    await menuLimits(
      menuId,
    );

  const label =
    text(
      formData,
      "label",
    );

  if (
    label.length >
    limits.titleMax
  ) {
    throw new Error(
      `النص يتجاوز ${limits.titleMax} حرفًا.`,
    );
  }

  const { count } =
    await supabase
      .from(
        "whatsapp_menu_items",
      )
      .select("*", {
        count: "exact",
        head: true,
      })
      .eq(
        "menu_id",
        menuId,
      )
      .eq(
        "is_active",
        true,
      );

  if (
    (count ?? 0) >=
    limits.max
  ) {
    throw new Error(
      `وصلت القائمة إلى الحد الأقصى ${limits.max}.`,
    );
  }

  const { error } =
    await supabase
      .from(
        "whatsapp_menu_items",
      )
      .insert({
        ...extra(formData, ["label_en","description_en"]),
        menu_id:
          menuId,

        item_key:
          text(
            formData,
            "item_key",
          ),

        label,

        description:
          nullable(
            formData,
            "description",
          ),

        action_type:
          text(
            formData,
            "action_type",
          ),

        target_menu_id:
          nullable(
            formData,
            "target_menu_id",
          ),

        answer_id:
          nullable(
            formData,
            "answer_id",
          ),

        course_id:
          nullable(
            formData,
            "course_id",
          ),

        action_value:
          nullable(
            formData,
            "action_value",
          ),

        url:
          nullable(
            formData,
            "url",
          ),

        sort_order:
          number(
            formData,
            "sort_order",
            100,
          ),

        is_active: true,
      });

  if (error) {
    throw new Error(
      error.message,
    );
  }

  refresh();
}

async function updateMenuItemImpl(
  formData: FormData,
) {
  const supabase =
    await adminClient();

  const menuId =
    text(
      formData,
      "menu_id",
    );

  const limits =
    await menuLimits(
      menuId,
    );

  const label =
    text(
      formData,
      "label",
    );

  if (
    label.length >
    limits.titleMax
  ) {
    throw new Error(
      `النص يتجاوز ${limits.titleMax} حرفًا.`,
    );
  }

  const { error } =
    await supabase
      .from(
        "whatsapp_menu_items",
      )
      .update({
        ...extra(formData, ["label_en","description_en"]),
        label,

        description:
          nullable(
            formData,
            "description",
          ),

        action_type:
          text(
            formData,
            "action_type",
          ),

        target_menu_id:
          nullable(
            formData,
            "target_menu_id",
          ),

        answer_id:
          nullable(
            formData,
            "answer_id",
          ),

        course_id:
          nullable(
            formData,
            "course_id",
          ),

        action_value:
          nullable(
            formData,
            "action_value",
          ),

        url:
          nullable(
            formData,
            "url",
          ),

        sort_order:
          number(
            formData,
            "sort_order",
          ),

        updated_at:
          new Date().toISOString(),
      })
      .eq(
        "id",
        text(
          formData,
          "id",
        ),
      );

  if (error) {
    throw new Error(
      error.message,
    );
  }

  refresh();
}

async function toggleMenuItemImpl(
  formData: FormData,
) {
  const supabase =
    await adminClient();

  const id =
    text(
      formData,
      "id",
    );

  const menuId =
    text(
      formData,
      "menu_id",
    );

  const current =
    text(
      formData,
      "current_active",
    ) === "true";

  if (!current) {
    const limits =
      await menuLimits(
        menuId,
      );

    const { count } =
      await supabase
        .from(
          "whatsapp_menu_items",
        )
        .select("*", {
          count: "exact",
          head: true,
        })
        .eq(
          "menu_id",
          menuId,
        )
        .eq(
          "is_active",
          true,
        );

    if (
      (count ?? 0) >=
      limits.max
    ) {
      throw new Error(
        "لا توجد مساحة لتفعيل هذا الاختيار.",
      );
    }
  }

  const { error } =
    await supabase
      .from(
        "whatsapp_menu_items",
      )
      .update({
        is_active:
          !current,

        updated_at:
          new Date().toISOString(),
      })
      .eq("id", id);

  if (error) {
    throw new Error(
      error.message,
    );
  }

  refresh();
}

/* =========================
   HUMAN SUPPORT
========================= */

async function returnCustomerToBotImpl(
  formData: FormData,
) {
  const supabase =
    await adminClient();

  const { error } =
    await supabase
      .from(
        "whatsapp_bot_sessions",
      )
      .upsert({
        phone:
          text(
            formData,
            "phone",
          ),

        mode: "bot",

        current_menu_key:
          "main_menu",

        current_course_id:
          null,

        current_variant_id:
          null,

        current_track:
          null,

        human_mode_until:
          null,

        updated_at:
          new Date().toISOString(),
      });

  if (error) {
    throw new Error(
      error.message,
    );
  }

  refresh();
}
/* =========================
   EXPORTED ACTIONS
   Errors are returned (not thrown): in production Next.js hides thrown messages,
   so the admin would only see an English "Server Components render" error.
========================= */

export type ActionResult = { ok: true } | { ok: false; error: string };

async function run(impl: (formData: FormData) => Promise<unknown>, formData: FormData): Promise<ActionResult> {
  try {
    await impl(formData);
    return { ok: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error ?? "");
    console.error("whatsapp-sales action failed:", message);
    return { ok: false, error: message || "حدث خطأ غير متوقع أثناء الحفظ." };
  }
}

export async function updateBotSettings(formData: FormData) {
  return run(updateBotSettingsImpl, formData);
}

export async function createCourse(formData: FormData) {
  return run(createCourseImpl, formData);
}

export async function updateCourse(formData: FormData) {
  return run(updateCourseImpl, formData);
}

export async function createCourseVariant(formData: FormData) {
  return run(createCourseVariantImpl, formData);
}

export async function updateCourseVariant(formData: FormData) {
  return run(updateCourseVariantImpl, formData);
}

export async function savePrice(formData: FormData) {
  return run(savePriceImpl, formData);
}

export async function saveOneDayPrice(formData: FormData) {
  return run(saveOneDayPriceImpl, formData);
}

export async function deleteOneDayPrice(formData: FormData) {
  return run(deleteOneDayPriceImpl, formData);
}

export async function setGlobalOffer(formData: FormData) {
  return run(setGlobalOfferImpl, formData);
}

export async function createAnswer(formData: FormData) {
  return run(createAnswerImpl, formData);
}

export async function updateAnswer(formData: FormData) {
  return run(updateAnswerImpl, formData);
}

export async function createMenu(formData: FormData) {
  return run(createMenuImpl, formData);
}

export async function updateMenu(formData: FormData) {
  return run(updateMenuImpl, formData);
}

export async function createMenuItem(formData: FormData) {
  return run(createMenuItemImpl, formData);
}

export async function updateMenuItem(formData: FormData) {
  return run(updateMenuItemImpl, formData);
}

export async function toggleMenuItem(formData: FormData) {
  return run(toggleMenuItemImpl, formData);
}

export async function returnCustomerToBot(formData: FormData) {
  return run(returnCustomerToBotImpl, formData);
}
