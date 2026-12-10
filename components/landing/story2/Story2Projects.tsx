"use client";

import { useState } from "react";

import ProjectGalleryModal, { type ProjectGalleryData } from "@/components/projects/ProjectGalleryModal";
import type { HomeProject } from "@/lib/projects/home-projects";

/* مشاريع الطلاب من المنصة نفسها: الضغط على المشروع يفتح نفس نافذة المنصة (صور + فيديو + تفاصيل). */
export default function Story2Projects({ projects }: { projects: HomeProject[] }) {
  const [selected, setSelected] = useState<ProjectGalleryData | null>(null);

  const open = (p: HomeProject) =>
    setSelected({
      id: p.id,
      title: p.title,
      description: p.description,
      studentName: p.student,
      studentCountry: p.country,
      courseTitle: p.software,
      images: p.images.length ? p.images : p.image ? [p.image] : [],
      projectLink: p.projectLink,
      videoUrl: p.videoUrl,
    });

  if (projects.length === 0) return null;

  return (
    <>
      <div className="s2-projects">
        {projects.map((p) => (
          <button key={p.id} type="button" className="s2-pj" onClick={() => open(p)}>
            <span className="s2-pj-cv">
              {p.image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={p.image} alt={p.title} loading="lazy" />
              ) : null}
              <span className="s2-pj-badge">{p.software}</span>
              {p.video ? <span className="s2-pj-vid">▶ فيديو</span> : null}
            </span>
            <span className="s2-pj-b">
              <span className="s2-pj-t">{p.title}</span>
              <span className="s2-pj-s">م. {p.student}</span>
            </span>
          </button>
        ))}
      </div>
      <ProjectGalleryModal project={selected} onClose={() => setSelected(null)} />
    </>
  );
}
