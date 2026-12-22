"use client";

import { useEffect, useState } from "react";

import {
  listStorageProjectVideos,
  moveProjectVideoToBunny,
  type StorageProjectVideo,
} from "@/lib/actions/admin/project-videos-bunny";

type Status = { state: "working" | "done" | "failed"; note?: string };

/*
 * نقل فيديوهات مشاريع الطلاب القديمة من Supabase لـ Bunny (منى 22/12/2026).
 */
export default function ProjectVideosBunnyTool() {
  const [videos, setVideos] = useState<StorageProjectVideo[] | null>(null);
  const [configured, setConfigured] = useState(true);
  const [movedCount, setMovedCount] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<Record<string, Status>>({});
  const [running, setRunning] = useState(false);

  const load = async () => {
    setError(null);
    const result = await listStorageProjectVideos();
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setVideos(result.videos);
    setConfigured(result.configured);
    setMovedCount(result.movedCount);
  };

  useEffect(() => {
    void load();
  }, []);

  const moveAll = async () => {
    if (!videos?.length) return;
    setRunning(true);
    for (const video of videos) {
      if (status[video.projectId]?.state === "done") continue;
      setStatus((prev) => ({ ...prev, [video.projectId]: { state: "working" } }));
      const result = await moveProjectVideoToBunny(video.projectId);
      setStatus((prev) => ({
        ...prev,
        [video.projectId]: result.ok ? { state: "done" } : { state: "failed", note: result.error },
      }));
    }
    setRunning(false);
  };

  return (
    <section className="mt-6 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm" dir="rtl">
      <h2 className="text-lg font-black text-[#07152E]">نقل فيديوهات مشاريع الطلاب لـ Bunny</h2>
      <p className="mt-1 text-sm font-bold leading-7 text-slate-500">
        تشغيل فيديوهات المشاريع من Supabase بيستهلك الباقة الشهرية. بعد النقل الفيديو بيتعرض من مكتبة مشاريع
        Bunny مضغوط (لحد 720p). الملف الأصلي بيفضل في Supabase ومش بيتحذف. Bunny بياخد دقايق يجهّز كل فيديو.
      </p>

      {!configured ? (
        <p className="mt-4 rounded-2xl bg-amber-50 p-3 text-sm font-black text-amber-800">
          مكتبة مشاريع Bunny مش متظبطة لسه: ضيفي BUNNY_PROJECTS_LIBRARY_ID و BUNNY_PROJECTS_API_KEY و
          BUNNY_PROJECTS_CDN_HOSTNAME في إعدادات DigitalOcean.
        </p>
      ) : null}

      {error ? <p className="mt-4 text-sm font-black text-red-600">{error}</p> : null}

      {videos ? (
        <>
          <p className="mt-4 text-sm font-black text-slate-600">
            على Supabase: {videos.length} فيديو · اتنقل لـ Bunny قبل كده: {movedCount}
          </p>
          <ul className="mt-3 space-y-2">
            {videos.map((video) => {
              const s = status[video.projectId];
              return (
                <li key={video.projectId} className="flex items-center justify-between gap-3 rounded-2xl border border-slate-100 bg-slate-50 px-4 py-3 text-sm">
                  <span className="font-black text-[#07152E]">
                    {video.projectTitle}
                    <span className="mr-2 text-xs font-bold text-slate-400">{video.sizeMb ? `${video.sizeMb} MB` : ""}</span>
                  </span>
                  <span
                    className={`text-xs font-black ${
                      s?.state === "done" ? "text-emerald-600" : s?.state === "failed" ? "text-red-600" : "text-slate-400"
                    }`}
                  >
                    {s?.state === "working" ? "بينقل…" : s?.state === "done" ? "اتنقل ✓" : s?.state === "failed" ? s.note : "لسه"}
                  </span>
                </li>
              );
            })}
          </ul>
          <button
            type="button"
            disabled={running || !configured || videos.length === 0}
            onClick={() => void moveAll()}
            className="mt-4 rounded-xl bg-[#07152E] px-5 py-3 text-sm font-black text-white transition hover:bg-[#F7B548] hover:text-[#07152E] disabled:cursor-not-allowed disabled:opacity-40"
          >
            {running ? "جاري النقل…" : "نقل كل الفيديوهات لـ Bunny"}
          </button>
        </>
      ) : !error ? (
        <p className="mt-4 text-sm font-bold text-slate-400">جاري التحميل…</p>
      ) : null}
    </section>
  );
}
