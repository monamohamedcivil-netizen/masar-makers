"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ImageUp, Loader2 } from "lucide-react";

import { uploadCourseCertificateImage, type CourseImageRow } from "@/lib/actions/admin/certificate-images";
import { toWebp } from "@/lib/certificates/to-webp";

/*
 * «صور الشهادات»: اختاري الكورس من القائمة، تظهر صورة شهادته (بتتحمّل بس بعد الاختيار)،
 * وتقدري ترفعي صورة جديدة. الصورة بتتحوّل WebP في المتصفح قبل الرفع.
 */

const KIND_LABEL = { F: "الأساسيات", A: "المتقدم / المتكامل" } as const;

function imageUrl(course: CourseImageRow, kind: "F" | "A") {
  const uploaded = course.uploaded[kind];
  return uploaded
    ? `/api/certificates/course-template/${course.id}/${kind}?v=${new Date(uploaded).getTime()}`
    : `/certificates/templates/${course.courseCode}/${kind}.webp`;
}

function Slot({ course, kind }: { course: CourseImageRow; kind: "F" | "A" }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [pending, start] = useTransition();
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [broken, setBroken] = useState(false);
  const src = imageUrl(course, kind);

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-black text-[#07152E]">{course.split ? KIND_LABEL[kind] : "شهادة الكورس"}</p>
          <p className="text-[11px] font-bold text-slate-400">
            {course.uploaded[kind] ? "صورة مرفوعة من لوحة التحكم" : "الصورة الأصلية في الموقع"}
          </p>
        </div>
        <button
          type="button"
          disabled={pending}
          onClick={() => input.current?.click()}
          className="inline-flex items-center gap-2 rounded-xl bg-[#F7B548] px-4 py-2 text-sm font-black text-[#07152E] disabled:opacity-60"
        >
          {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImageUp className="h-4 w-4" />}
          {broken ? "رفع صورة" : "تغيير الصورة"}
        </button>
        <input
          ref={input}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file) return;
            setMessage(null);
            start(async () => {
              try {
                const webp = await toWebp(file);
                const fd = new FormData();
                fd.set("courseId", course.id);
                fd.set("kind", kind);
                fd.set("file", webp);
                const res = await uploadCourseCertificateImage(fd);
                if (!res.success) throw new Error(res.message);
                setBroken(false);
                setMessage({ ok: true, text: `اترفعت (${Math.round(webp.size / 1024)} KB) ✓` });
                router.refresh();
              } catch (err) {
                setMessage({ ok: false, text: err instanceof Error ? err.message : "تعذر الرفع" });
              }
            });
          }}
        />
      </div>

      {broken ? (
        <div className="flex aspect-[1.414/1] items-center justify-center rounded-xl border-2 border-dashed border-slate-200 bg-slate-50 text-sm font-bold text-slate-400">
          مفيش صورة لشهادة الكورس ده
        </div>
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={src}
          src={src}
          alt=""
          loading="lazy"
          onError={() => setBroken(true)}
          className="w-full rounded-xl border border-slate-100"
        />
      )}
      {message ? (
        <p className={`mt-2 text-sm font-black ${message.ok ? "text-emerald-700" : "text-red-600"}`}>{message.text}</p>
      ) : null}
    </div>
  );
}

export default function CertificateImagesManager({ courses, missing }: { courses: CourseImageRow[]; missing: boolean }) {
  const [courseId, setCourseId] = useState("");
  const course = courses.find((c) => c.id === courseId) ?? null;

  if (missing) {
    return (
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm font-bold text-amber-900">
        شغّلي ملف <code dir="ltr">20261213_certificate_images.sql</code> في Supabase وبعدين افتحي الصفحة تاني.
      </div>
    );
  }

  return (
    <div dir="rtl" className="space-y-4">
      <div className="rounded-2xl border border-slate-200 bg-white p-5">
        <label className="block text-sm font-black text-[#07152E]">
          اختاري الكورس
          <select
            value={courseId}
            onChange={(e) => setCourseId(e.target.value)}
            className="mt-2 h-12 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 text-sm font-bold text-[#07152E] outline-none focus:border-[#F7B548]"
          >
            <option value="">— اختاري كورس لعرض صورة شهادته —</option>
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
                {Object.keys(c.uploaded).length ? " ✓" : ""}
              </option>
            ))}
          </select>
        </label>
        <p className="mt-2 text-[12px] font-bold leading-6 text-slate-500">
          الصورة بتتحوّل WebP أوتوماتيك قبل الرفع، وبتتحمّل بس لما تفتحي كورس أو حد يفتح شهادة. الاسم والـ QR ورقم الشهادة
          بيتكتبوا عليها في نفس أماكنهم، فخلي تصميم الصورة الجديدة بنفس ترتيب القديمة.
        </p>
      </div>

      {course ? (
        <div className={`grid gap-4 ${course.split ? "lg:grid-cols-2" : ""}`}>
          {(course.split ? (["F", "A"] as const) : (["A"] as const)).map((kind) => (
            <Slot key={`${course.id}-${kind}`} course={course} kind={kind} />
          ))}
        </div>
      ) : null}
    </div>
  );
}
