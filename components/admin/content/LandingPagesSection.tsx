import LandingPagesList from "@/components/admin/landing/LandingPagesList";
import { countLandingLeads } from "@/lib/actions/landing-leads";
import { listLandingPages } from "@/lib/actions/landing-pages";
import { createAdminClient } from "@/lib/supabase/server";

/*
 * صفحات هبوط مبرمجة في الكود (مش من المحرر)، بتظهر في نفس القائمة علشان تبقى كلها في مكان واحد.
 * عدّاد «التسجيلات» = الحسابات اللي اتعملت من فورم الصفحة (signup_page في بيانات التسجيل).
 */
const FIXED_PAGES = [
  { slug: "story2", title: "القصة 2 — إيه اللي بيميز Masar Makers؟ (إنشاء حساب)", signupPage: "lp/story2" },
];

async function countSignupsByPage(): Promise<Record<string, number>> {
  const counts: Record<string, number> = {};
  try {
    const admin = createAdminClient();
    for (let page = 1; page <= 20; page += 1) {
      const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
      if (error) break;
      for (const user of data.users) {
        const source = String((user.user_metadata as Record<string, unknown> | null)?.signup_page ?? "");
        if (source) counts[source] = (counts[source] ?? 0) + 1;
      }
      if (data.users.length < 1000) break;
    }
  } catch {
    // العدّاد مش أساسي: لو فشل، القائمة تظهر من غيره.
  }
  return counts;
}

export default async function LandingPagesSection() {
  const [pages, leads, signups] = await Promise.all([listLandingPages(), countLandingLeads(), countSignupsByPage()]);

  return (
    <div>
      <p className="mb-4 text-sm font-bold text-slate-500">صفحة لكل إعلان مدفوع على الرابط masarmakers.com/lp/&lt;الرابط&gt;. أي صفحة جديدة تبدأ نسخة من صفحة موجودة وتعدّلي كلامها وصورها.</p>
      <LandingPagesList
        pages={pages.map((page) => ({
          id: page.id,
          slug: page.slug,
          title: page.title,
          status: page.status,
          leads: leads[page.id] ?? 0,
          updatedAt: page.updated_at,
        }))}
        fixedPages={FIXED_PAGES.map((page) => ({
          slug: page.slug,
          title: page.title,
          signups: signups[page.signupPage] ?? 0,
        }))}
      />
    </div>
  );
}
