"use client";

import { useEffect, useRef, useState } from "react";

export type Story2Review = { name: string; tag: string; text: string };

function Review({ r }: { r: Story2Review }) {
  const ref = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [long, setLong] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const check = () => {
      if (!open) setLong(el.scrollHeight > el.clientHeight + 2);
    };
    check();
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, [open]);

  return (
    <div className={`s2-rv${open ? " open" : ""}`}>
      <div className="s2-stars" aria-label="5 من 5">★★★★★</div>
      <div ref={ref} className="s2-rv-tx">
        {r.text}
      </div>
      {long || open ? (
        <button type="button" className="s2-more" onClick={() => setOpen((v) => !v)}>
          {open ? "عرض أقل" : "اقرأ المزيد"}
        </button>
      ) : null}
      <div className="s2-who">
        <b>{r.name}</b>
        <span>{r.tag}</span>
      </div>
    </div>
  );
}

export default function Story2Reviews({ reviews }: { reviews: Story2Review[] }) {
  return (
    <div className="s2-reviews">
      {reviews.map((r) => (
        <Review key={r.name + r.tag} r={r} />
      ))}
    </div>
  );
}
