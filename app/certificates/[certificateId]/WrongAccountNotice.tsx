"use client";

import { useState } from "react";

import { createClient } from "@/lib/supabase/client";

/*
 * الشهادة موجودة بس الحساب المفتوح في المتصفح مش حساب صاحبها
 * (زي لما الإيميل يتفتح على موبايل داخل على حساب تاني) — بدل صفحة 404.
 */
export default function WrongAccountNotice({
  maskedEmail,
  nextPath,
  currentEmail,
}: {
  maskedEmail: string;
  nextPath: string;
  currentEmail: string;
}) {
  const [busy, setBusy] = useState(false);

  async function switchAccount() {
    setBusy(true);
    try {
      await createClient().auth.signOut();
    } finally {
      window.location.assign(`/login?next=${encodeURIComponent(nextPath)}`);
    }
  }

  return (
    <main dir="rtl" className="flex min-h-screen items-center justify-center bg-slate-100 px-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
        <p className="text-4xl">🎓</p>
        <h1 className="mt-3 text-lg font-black text-[#07152E]">الشهادة دي مسجّلة على حساب تاني</h1>
        <p className="mt-3 text-sm font-semibold leading-7 text-slate-600">
          الشهادة موجودة، بس انت داخل دلوقتي بحساب <span dir="ltr" className="font-black">{currentEmail}</span>.
          علشان تشوفها، ادخل بالحساب المسجّل عليه الشهادة:
        </p>
        <p dir="ltr" className="mt-2 rounded-xl bg-slate-50 px-3 py-2 text-sm font-black text-[#07152E]">
          {maskedEmail}
        </p>
        <button
          type="button"
          onClick={switchAccount}
          disabled={busy}
          className="mt-5 inline-flex h-11 w-full items-center justify-center rounded-xl bg-[#F7B548] text-sm font-black text-[#07152E] disabled:opacity-60"
        >
          {busy ? "جاري الخروج..." : "خروج والدخول بالحساب ده"}
        </button>
      </div>
    </main>
  );
}
