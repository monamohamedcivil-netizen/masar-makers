"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Eye, EyeOff, Plus } from "lucide-react";

import AccordionPanel from "@/components/admin/common/AccordionPanel";
import {
  addProjectIdea,
  getProjectIdeasAdminData,
  reorderProjectIdeas,
  updateProjectIdea,
  type AdminProjectIdea,
  type ProjectIdeasAdminData,
} from "@/lib/actions/admin/project-ideas";

/*
 * أفكار المشاريع لكل كورس: قائمة منسدلة لكل كورس، وفي كل سطر الفكرة بالعربي والإنجليزي،
 * مع ترتيب (أسهم) وإخفاء/إظهار وإضافة فكرة جديدة. تظهر للطالب في «مشاريعي» ← «أفكار مشاريع».
 */

const input =
  "h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-bold text-[#07152E] outline-none focus:border-[#F7B548]";

export default function ProjectIdeasManager() {
  const [data, setData] = useState<ProjectIdeasAdminData | null>(null);
  const [ideas, setIdeas] = useState<AdminProjectIdea[]>([]);
  const [openId, setOpenId] = useState<string | null>(null);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);
  const [drafts, setDrafts] = useState<Record<string, { ar: string; en: string }>>({});

  useEffect(() => {
    void getProjectIdeasAdminData().then((d) => {
      setData(d);
      setIdeas(d.ideas);
    });
  }, []);

  const flash = (text: string, error = false) => {
    setMessage({ text, error });
    window.setTimeout(() => setMessage(null), 2500);
  };

  const byCourse = useMemo(() => {
    const map = new Map<string, AdminProjectIdea[]>();
    for (const idea of ideas) {
      const list = map.get(idea.courseId) ?? [];
      list.push(idea);
      map.set(idea.courseId, list);
    }
    for (const list of map.values()) list.sort((a, b) => a.sortOrder - b.sortOrder);
    return map;
  }, [ideas]);

  if (!data) return <p className="p-6 text-sm font-bold text-slate-500">جارٍ التحميل…</p>;

  const save = async (idea: AdminProjectIdea, patch: { ar?: string; en?: string; isActive?: boolean }) => {
    if (
      (patch.ar !== undefined && patch.ar.trim() === idea.ar) ||
      (patch.en !== undefined && patch.en.trim() === idea.en)
    ) {
      return;
    }
    const result = await updateProjectIdea({ id: idea.id, ...patch });
    if (!result.ok) return flash(result.error, true);
    setIdeas((prev) =>
      prev.map((x) =>
        x.id === idea.id
          ? {
              ...x,
              ...(patch.ar !== undefined ? { ar: patch.ar.trim() } : {}),
              ...(patch.en !== undefined ? { en: patch.en.trim() } : {}),
              ...(patch.isActive !== undefined ? { isActive: patch.isActive } : {}),
            }
          : x,
      ),
    );
    flash("تم الحفظ");
  };

  const move = async (courseId: string, index: number, dir: -1 | 1) => {
    const list = [...(byCourse.get(courseId) ?? [])];
    const target = index + dir;
    if (target < 0 || target >= list.length) return;
    [list[index], list[target]] = [list[target], list[index]];
    const orderedIds = list.map((x) => x.id);
    setIdeas((prev) =>
      prev.map((x) => (x.courseId === courseId ? { ...x, sortOrder: orderedIds.indexOf(x.id) + 1 } : x)),
    );
    const result = await reorderProjectIdeas(courseId, orderedIds);
    if (!result.ok) flash(result.error, true);
  };

  const add = async (courseId: string) => {
    const draft = drafts[courseId] ?? { ar: "", en: "" };
    const result = await addProjectIdea({ courseId, ar: draft.ar, en: draft.en });
    if (!result.ok || !result.data) return flash(result.ok ? "تعذر الإضافة" : result.error, true);
    setIdeas((prev) => [...prev, result.data!]);
    setDrafts((prev) => ({ ...prev, [courseId]: { ar: "", en: "" } }));
    flash("تمت إضافة الفكرة");
  };

  return (
    <div className="space-y-3" dir="rtl">
      {!data.ready ? (
        <p className="rounded-xl bg-amber-50 p-3 text-xs font-bold text-amber-900">
          شغّلي ملف <span dir="ltr">20261203_course_project_ideas.sql</span> في Supabase أولًا. حتى ذلك الحين يرى الطلاب
          الأفكار الافتراضية المكتوبة في الكود.
        </p>
      ) : null}

      {message ? (
        <p className={`text-xs font-black ${message.error ? "text-red-600" : "text-emerald-600"}`}>{message.text}</p>
      ) : null}

      {data.courses.map((course) => {
        const list = byCourse.get(course.id) ?? [];
        const draft = drafts[course.id] ?? { ar: "", en: "" };
        const activeCount = list.filter((x) => x.isActive).length;
        return (
          <AccordionPanel
            key={course.id}
            title={course.title}
            hint={`${activeCount} فكرة ظاهرة${list.length > activeCount ? ` · ${list.length - activeCount} مخفية` : ""}`}
            open={openId === course.id}
            onToggle={() => setOpenId((v) => (v === course.id ? null : course.id))}
          >
            <div className="space-y-2 p-4">
              <div className="grid grid-cols-[1fr_1fr_auto] gap-2 px-1 text-[11px] font-black text-slate-500">
                <span>الفكرة بالعربي</span>
                <span dir="ltr" className="text-right">English</span>
                <span className="w-[108px]" />
              </div>

              {list.map((idea, index) => (
                <div
                  key={idea.id}
                  className={`grid grid-cols-[1fr_1fr_auto] items-center gap-2 rounded-xl p-1 ${
                    idea.isActive ? "" : "bg-slate-50 opacity-60"
                  }`}
                >
                  <input
                    className={input}
                    defaultValue={idea.ar}
                    disabled={!data.ready}
                    onBlur={(e) => void save(idea, { ar: e.currentTarget.value })}
                  />
                  <input
                    className={input}
                    dir="ltr"
                    defaultValue={idea.en}
                    disabled={!data.ready}
                    onBlur={(e) => void save(idea, { en: e.currentTarget.value })}
                  />
                  <div className="flex w-[108px] items-center justify-end gap-1">
                    <button
                      type="button"
                      title="لأعلى"
                      disabled={index === 0}
                      onClick={() => void move(course.id, index, -1)}
                      className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-600 disabled:opacity-30"
                    >
                      <ArrowUp size={14} />
                    </button>
                    <button
                      type="button"
                      title="لأسفل"
                      disabled={index === list.length - 1}
                      onClick={() => void move(course.id, index, 1)}
                      className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-600 disabled:opacity-30"
                    >
                      <ArrowDown size={14} />
                    </button>
                    <button
                      type="button"
                      title={idea.isActive ? "إخفاء عن الطلاب" : "إظهار للطلاب"}
                      onClick={() => void save(idea, { isActive: !idea.isActive })}
                      className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-600 hover:bg-[#FFF4DF]"
                    >
                      {idea.isActive ? <Eye size={14} /> : <EyeOff size={14} />}
                    </button>
                  </div>
                </div>
              ))}

              {list.length === 0 ? (
                <p className="px-1 text-[11px] font-bold text-slate-400">
                  لا توجد أفكار لهذا الكورس بعد (يرى الطلاب الأفكار الافتراضية).
                </p>
              ) : null}

              {/* فكرة جديدة */}
              <div className="grid grid-cols-[1fr_1fr_auto] items-center gap-2 rounded-xl border border-dashed border-[#F7B548] bg-[#FFFBF1] p-2">
                <input
                  className={input}
                  placeholder="فكرة جديدة بالعربي"
                  value={draft.ar}
                  disabled={!data.ready}
                  onChange={(e) => setDrafts((prev) => ({ ...prev, [course.id]: { ...draft, ar: e.target.value } }))}
                />
                <input
                  className={input}
                  dir="ltr"
                  placeholder="New idea in English"
                  value={draft.en}
                  disabled={!data.ready}
                  onChange={(e) => setDrafts((prev) => ({ ...prev, [course.id]: { ...draft, en: e.target.value } }))}
                />
                <button
                  type="button"
                  disabled={!data.ready || !draft.ar.trim()}
                  onClick={() => void add(course.id)}
                  className="inline-flex h-9 w-[108px] items-center justify-center gap-1 rounded-lg bg-[#07152E] text-xs font-black text-white disabled:opacity-40"
                >
                  <Plus size={14} /> إضافة
                </button>
              </div>
            </div>
          </AccordionPanel>
        );
      })}
    </div>
  );
}
