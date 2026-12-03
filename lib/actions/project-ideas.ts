"use server";

import { createAdminClient, createClient } from "@/lib/supabase/server";
import type { ProjectIdea } from "@/lib/projects/project-ideas";

/**
 * أفكار المشاريع للكورسات المطلوبة (للطالب المسجّل). يرجع null لو الجدول غير موجود بعد
 * (فتُستخدم الأفكار الاحتياطية في الكود).
 */
export async function getProjectIdeas(
  courseIds: string[],
): Promise<Record<string, ProjectIdea[]> | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const ids = [...new Set(courseIds.filter((id) => /^[0-9a-f-]{36}$/i.test(id)))].slice(0, 50);
  if (!ids.length) return {};

  const { data, error } = await createAdminClient()
    .from("course_project_ideas")
    .select("course_id,idea_ar,idea_en,sort_order")
    .in("course_id", ids)
    .eq("is_active", true)
    .order("sort_order", { ascending: true });

  if (error) return null;

  const out: Record<string, ProjectIdea[]> = {};
  for (const r of (data ?? []) as Array<Record<string, unknown>>) {
    const key = String(r.course_id);
    (out[key] ??= []).push({ ar: String(r.idea_ar ?? ""), en: String(r.idea_en ?? "") });
  }
  return out;
}
