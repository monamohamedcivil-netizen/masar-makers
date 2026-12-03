"use server";

import { revalidatePath } from "next/cache";

import { requireAdmin } from "@/lib/auth/require-admin";
import { createAdminClient } from "@/lib/supabase/server";

/* أفكار المشاريع لكل كورس (course_project_ideas): إضافة وتعديل وإخفاء وترتيب. لا حذف. */

export type AdminProjectIdea = {
  id: string;
  courseId: string;
  ar: string;
  en: string;
  sortOrder: number;
  isActive: boolean;
};

export type ProjectIdeasAdminData = {
  ready: boolean;
  courses: Array<{ id: string; title: string; slug: string }>;
  ideas: AdminProjectIdea[];
};

type Result<T = undefined> = { ok: true; data?: T } | { ok: false; error: string };

const UUID = /^[0-9a-f-]{36}$/i;

const fail = (error: unknown): { ok: false; error: string } => {
  const message = error instanceof Error ? error.message : String((error as { message?: string })?.message ?? "");
  if (/course_project_ideas/.test(message)) {
    return { ok: false, error: "جدول أفكار المشاريع غير موجود بعد. شغّلي ملف 20261203_course_project_ideas.sql أولًا." };
  }
  return { ok: false, error: message || "تعذر الحفظ." };
};

const toIdea = (r: Record<string, unknown>): AdminProjectIdea => ({
  id: String(r.id),
  courseId: String(r.course_id),
  ar: String(r.idea_ar ?? ""),
  en: String(r.idea_en ?? ""),
  sortOrder: Number(r.sort_order ?? 0),
  isActive: r.is_active !== false,
});

function refresh() {
  revalidatePath("/admin/learning/lessons");
  revalidatePath("/dashboard");
}

export async function getProjectIdeasAdminData(): Promise<ProjectIdeasAdminData> {
  await requireAdmin();
  const admin = createAdminClient();
  const [{ data: courses }, ideasRes] = await Promise.all([
    admin.from("courses").select("id,title,slug,status").order("created_at", { ascending: true }),
    admin
      .from("course_project_ideas")
      .select("id,course_id,idea_ar,idea_en,sort_order,is_active")
      .order("sort_order", { ascending: true }),
  ]);
  return {
    ready: !ideasRes.error,
    courses: ((courses ?? []) as Array<Record<string, unknown>>).map((c) => ({
      id: String(c.id),
      title: String(c.title ?? c.slug ?? ""),
      slug: String(c.slug ?? ""),
    })),
    ideas: ideasRes.error ? [] : ((ideasRes.data ?? []) as Array<Record<string, unknown>>).map(toIdea),
  };
}

export async function addProjectIdea(input: {
  courseId: string;
  ar: string;
  en: string;
}): Promise<Result<AdminProjectIdea>> {
  try {
    await requireAdmin();
    const ar = input.ar.trim();
    if (!UUID.test(input.courseId)) return { ok: false, error: "الكورس غير صحيح." };
    if (!ar) return { ok: false, error: "اكتبي الفكرة بالعربي." };
    const admin = createAdminClient();
    const { data: last } = await admin
      .from("course_project_ideas")
      .select("sort_order")
      .eq("course_id", input.courseId)
      .order("sort_order", { ascending: false })
      .limit(1)
      .maybeSingle();
    const { data, error } = await admin
      .from("course_project_ideas")
      .insert({
        course_id: input.courseId,
        idea_ar: ar,
        idea_en: input.en.trim() || null,
        sort_order: Number(last?.sort_order ?? 0) + 1,
      })
      .select("id,course_id,idea_ar,idea_en,sort_order,is_active")
      .single();
    if (error) throw error;
    refresh();
    return { ok: true, data: toIdea(data as Record<string, unknown>) };
  } catch (error) {
    return fail(error);
  }
}

export async function updateProjectIdea(input: {
  id: string;
  ar?: string;
  en?: string;
  isActive?: boolean;
}): Promise<Result> {
  try {
    await requireAdmin();
    if (!UUID.test(input.id)) return { ok: false, error: "الفكرة غير صحيحة." };
    const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (input.ar !== undefined) {
      if (!input.ar.trim()) return { ok: false, error: "الفكرة بالعربي لا تكون فارغة." };
      patch.idea_ar = input.ar.trim();
    }
    if (input.en !== undefined) patch.idea_en = input.en.trim() || null;
    if (input.isActive !== undefined) patch.is_active = input.isActive;
    const { error } = await createAdminClient().from("course_project_ideas").update(patch).eq("id", input.id);
    if (error) throw error;
    refresh();
    return { ok: true };
  } catch (error) {
    return fail(error);
  }
}

export async function reorderProjectIdeas(courseId: string, orderedIds: string[]): Promise<Result> {
  try {
    await requireAdmin();
    if (!UUID.test(courseId)) return { ok: false, error: "الكورس غير صحيح." };
    const admin = createAdminClient();
    for (let index = 0; index < orderedIds.length; index++) {
      const id = orderedIds[index];
      if (!UUID.test(id)) continue;
      const { error } = await admin
        .from("course_project_ideas")
        .update({ sort_order: index + 1, updated_at: new Date().toISOString() })
        .eq("id", id)
        .eq("course_id", courseId);
      if (error) throw error;
    }
    refresh();
    return { ok: true };
  } catch (error) {
    return fail(error);
  }
}
