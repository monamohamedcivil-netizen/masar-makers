"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { FolderKanban, Lightbulb, X } from "lucide-react";

import { getProjectIdeas } from "@/lib/actions/project-ideas";
import { projectIdeasFor, type ProjectIdea } from "@/lib/projects/project-ideas";
import useMasarLocale from "@/components/i18n/useMasarLocale";
import type { StudentCareerPathProgress } from "@/lib/queries/student-dashboard";

/*
 * «أفكار مشاريع»: تابات المسارات المفتوحة للطالب، وتحت كل تاب كروت الكورسات
 * (الأيقونة + الاسم + أفكار قصيرة). الشاشة كلها داخل حدود الشاشة بدون نزول (على الكمبيوتر).
 */

type Props = {
  open: boolean;
  onClose: () => void;
  paths: StudentCareerPathProgress[];
};

const isOpenStation = (station: StudentCareerPathProgress["stations"][number]) =>
  (station.isEnrolled && station.status !== "pending") || Boolean(station.hasOneDayAccess);

export default function ProjectIdeasDialog({ open, onClose, paths }: Props) {
  const openPaths = paths
    .map((path) => ({ ...path, stations: path.stations.filter(isOpenStation) }))
    .filter((path) => path.stations.length > 0);

  const [activeId, setActiveId] = useState<string>(openPaths[0]?.pathId ?? "");
  const active = openPaths.find((p) => p.pathId === activeId) ?? openPaths[0];
  const locale = useMasarLocale();
  const en = locale === "en";

  // الأفكار من لوحة التحكم (course_project_ideas)، وإلا الأفكار الافتراضية في الكود.
  const [dbIdeas, setDbIdeas] = useState<Record<string, ProjectIdea[]> | null>(null);
  const courseIdsKey = openPaths.flatMap((p) => p.stations.map((s) => s.courseId)).join(",");
  useEffect(() => {
    if (!open || !courseIdsKey) return;
    let cancelled = false;
    void getProjectIdeas(courseIdsKey.split(","))
      .then((result) => {
        if (!cancelled) setDbIdeas(result);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [open, courseIdsKey]);

  const ideasOf = (station: StudentCareerPathProgress["stations"][number]) => {
    const fromDb = dbIdeas?.[station.courseId];
    return fromDb && fromDb.length ? fromDb : projectIdeasFor(station.stationSlug, station.title);
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  if (!open || typeof document === "undefined") return null;

  const count = active?.stations.length ?? 0;
  const grid =
    count <= 1 ? "grid-cols-1" : count === 2 ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3";

  return createPortal(
    <div
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-label="أفكار مشاريع"
      className="fixed inset-0 z-[300] flex items-center justify-center bg-[#07152E]/70 p-3 backdrop-blur-[2px]"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[calc(100dvh-24px)] w-full max-w-5xl flex-col overflow-hidden rounded-3xl bg-white shadow-2xl">
        {/* الرأس */}
        <div className="flex items-center justify-between gap-3 bg-[#07152E] px-4 py-3 text-white sm:px-6">
          <div className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#F7B548] text-[#07152E]">
              <Lightbulb size={18} />
            </span>
            <div>
              <h3 className="text-base font-black">أفكار مشاريع</h3>
              <p className="text-[11px] font-bold text-white/70">
                اختار فكرة ونفّذها بالبرنامج، وبعدين ارفعها من «إضافة مشروع».
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 hover:bg-[#F7B548] hover:text-[#07152E]"
          >
            <X size={18} />
          </button>
        </div>

        {openPaths.length === 0 ? (
          <p className="p-8 text-center text-sm font-bold text-slate-500">
            لا توجد مسارات مفتوحة لك بعد.
          </p>
        ) : (
          <>
            {/* تابات المسارات */}
            {openPaths.length > 1 ? (
              <div className="flex gap-1 overflow-x-auto border-b border-slate-200 bg-slate-50 px-3 pt-2 sm:px-6" role="tablist">
                {openPaths.map((path) => {
                  const selected = path.pathId === active?.pathId;
                  return (
                    <button
                      key={path.pathId}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => setActiveId(path.pathId)}
                      className={`shrink-0 rounded-t-xl px-4 py-2 text-xs font-black ${
                        selected ? "bg-white text-[#07152E] shadow-[0_-2px_8px_rgba(7,21,46,0.08)]" : "text-slate-500 hover:text-[#07152E]"
                      }`}
                    >
                      {path.title}
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="border-b border-slate-200 bg-slate-50 px-4 py-2 text-xs font-black text-[#07152E] sm:px-6">
                {active?.title}
              </div>
            )}

            {/* كروت الكورسات */}
            <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-5">
              <div className={`grid gap-3 ${grid}`}>
                {active?.stations.map((station) => (
                  <div key={station.courseId || station.stationId} className="rounded-2xl border border-slate-200 bg-white p-3">
                    <div className="mb-2 flex items-center gap-2">
                      {station.iconUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={station.iconUrl} alt="" className="h-9 w-9 shrink-0 rounded-xl object-contain" />
                      ) : (
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FFF4DF] text-[#C88712]">
                          <FolderKanban size={18} />
                        </span>
                      )}
                      <h4 className="min-w-0 truncate text-sm font-black text-[#07152E]">{station.title}</h4>
                    </div>
                    <ul className="space-y-1">
                      {ideasOf(station).map((idea) => (
                        <li key={idea.ar} className="flex gap-1.5 text-[12px] font-semibold leading-5 text-slate-600">
                          <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-[#F7B548]" />
                          <span>{en && idea.en ? idea.en : idea.ar}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}
