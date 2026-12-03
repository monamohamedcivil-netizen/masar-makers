-- أفكار المشاريع لكل كورس (تُعدَّل من لوحة التحكم ← الدروس والمحتوى ← أفكار المشاريع)
-- آمن لإعادة التشغيل: البيانات الأولية تُضاف فقط للكورسات التي ليس لها أفكار بعد.
-- خطة الرجوع: drop table public.course_project_ideas;

create table if not exists public.course_project_ideas (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete cascade,
  idea_ar text not null,
  idea_en text,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists course_project_ideas_course_idx
  on public.course_project_ideas (course_id, sort_order);

alter table public.course_project_ideas enable row level security;

drop policy if exists "students read active project ideas" on public.course_project_ideas;
create policy "students read active project ideas"
  on public.course_project_ideas
  for select
  to authenticated
  using (is_active = true or public.is_admin());

drop policy if exists "admins manage project ideas" on public.course_project_ideas;
create policy "admins manage project ideas"
  on public.course_project_ideas
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- البيانات الأولية
insert into public.course_project_ideas (course_id, sort_order, idea_ar, idea_en)
select c.id, v.sort_order, v.idea_ar, v.idea_en
from (values
  ('civil-site-design', 1, 'تصميم طريق محلي: مسار أفقي ورأسي ومقاطع عرضية', 'Local road design: horizontal & vertical alignment with cross sections'),
  ('civil-site-design', 2, 'تصميم تقاطع T بحواف الأرصفة والمناسيب', 'T-intersection design with kerb returns and levels'),
  ('civil-site-design', 3, 'القطاعات الذكية (Smart Sections) لطريق', 'Smart cross sections for a road'),
  ('civil-site-design', 4, 'تصميم دوّار', 'Roundabout design'),
  ('civil-site-design', 5, 'تصميم نهايات الطرق (Cul-de-sac)', 'Road end (cul-de-sac) design'),
  ('civil-site-design', 6, 'تصميم مواقف سيارات', 'Car park design'),
  ('civil-site-design', 7, 'حساب كميات الحفر والردم', 'Cut & fill quantities'),
  ('civil-site-design', 8, 'الميل العرضي (Superelevation) لمنحنى أفقي', 'Superelevation for a horizontal curve'),
  ('civil-3d', 1, 'سطح أرض (Surface) من نقاط رفع مساحي', 'Surface from survey points'),
  ('civil-3d', 2, 'Corridor لطريق بقطاع عرضي مخصص (Assembly)', 'Road corridor with a custom assembly'),
  ('civil-3d', 3, 'القطاعات الذكية (Assemblies) لطريق', 'Smart cross sections (assemblies) for a road'),
  ('civil-3d', 4, 'تصميم دوّار', 'Roundabout design'),
  ('civil-3d', 5, 'تصميم نهايات الطرق (Cul-de-sac)', 'Road end (cul-de-sac) design'),
  ('civil-3d', 6, 'تصميم مواقف سيارات', 'Car park design'),
  ('civil-3d', 7, 'تسوية موقع (Grading) لقطعة أرض', 'Site grading for a plot'),
  ('civil-3d', 8, 'شبكة صرف أمطار (Pipe Network) لشارع', 'Storm drainage pipe network for a street'),
  ('vehicle-tracking', 1, 'اختبار دوران شاحنة في تقاطع قائم', 'Truck swept path at an existing intersection'),
  ('vehicle-tracking', 2, 'تصميم دوّار يستوعب مركبة التصميم', 'Roundabout designed for the design vehicle'),
  ('vehicle-tracking', 3, 'تصميم نهايات الطرق واختبار الدوران', 'Road end design with a turning check'),
  ('vehicle-tracking', 4, 'تصميم مواقف سيارات واختبار المناورة', 'Car park design with a manoeuvre check'),
  ('vehicle-tracking', 5, 'مسارات دخول وخروج محطة وقود', 'Fuel station entry and exit paths'),
  ('vehicle-tracking', 6, 'إضافة مكتبة جديدة (مواقف أو دوارات أو مركبات)', 'Add a new library (parking, roundabouts or vehicles)'),
  ('smart-project-deliverables', 1, 'لوحات Plan/Profile', 'Plan/Profile sheets'),
  ('smart-project-deliverables', 2, 'لوحة Plan-General', 'Plan-General sheet'),
  ('smart-project-deliverables', 3, 'لوحات Cross Sections', 'Cross Section sheets'),
  ('smart-project-deliverables', 4, 'لوحات Plan-Parts', 'Plan-Parts sheets'),
  ('smart-project-deliverables', 5, 'جداول كميات مرتبطة بالنموذج', 'Model-linked quantity tables'),
  ('smart-project-deliverables', 6, 'ملف تسليم كامل لمشروع صغير', 'Full deliverable set for a small project'),
  ('bim-roads', 1, 'فيديو قصير لنموذج ثلاثي الأبعاد لطريق أو شبكة طرق', 'Short video of a 3D road or road network model'),
  ('bim-roads', 2, 'عنصر مميز في الطريق أو فرش الطريق حوّلته لنموذج 3D', 'A distinctive road element or street furniture modelled in 3D'),
  ('bim-roads', 3, '3D Blocks لعلامات مرورية أو مطبات أو أشجار', '3D blocks for traffic signs, speed humps or trees'),
  ('bim-roads', 4, 'نموذج طريق داخل البيئة المحيطة', 'Road model within its surroundings'),
  ('sidra', 1, 'تحليل سعة تقاطع بإشارات ومستوى الخدمة', 'Signalised intersection capacity and level of service'),
  ('sidra', 2, 'مقارنة دوّار وتقاطع بإشارة لنفس الأحجام', 'Roundabout vs signals for the same volumes'),
  ('sidra', 3, 'تحسين أزمنة الإشارة لتقليل التأخير', 'Signal timing optimisation to cut delay'),
  ('synchro', 1, 'تنسيق إشارات ممر من 3 تقاطعات', 'Signal coordination along a 3-intersection corridor'),
  ('synchro', 2, 'تحليل ساعة الذروة واقتراح تحسينات', 'Peak-hour analysis with improvements'),
  ('synchro', 3, 'مقارنة الوضع الحالي بسيناريو مستقبلي', 'Existing vs future scenario'),
  ('vissim', 1, 'محاكاة تقاطع بإشارة وقياس الطوابير', 'Signalised intersection simulation with queue lengths'),
  ('vissim', 2, 'محاكاة حركة المشاة عند ممر عبور', 'Pedestrian crossing simulation'),
  ('vissim', 3, 'مقارنة بديلين لدوّار بالمحاكاة', 'Simulated comparison of two roundabout options'),
  ('cube', 1, 'نموذج تولّد وتوزيع رحلات لمدينة صغيرة', 'Trip generation and distribution for a small city'),
  ('cube', 2, 'أثر طريق جديد على أحجام المرور', 'Impact of a new road on traffic volumes'),
  ('cube', 3, 'تحديث مصفوفة الرحلات من العدّات المرورية', 'Updating the trip matrix from traffic counts'),
  ('visum', 1, 'شبكة طرق ونقل عام لمنطقة', 'Road and public transport network for an area'),
  ('visum', 2, 'تحميل المرور وتحديد الطرق المزدحمة', 'Traffic assignment and congested links'),
  ('visum', 3, 'أثر إضافة خط نقل عام على الشبكة', 'Impact of a new public transport line')
) as v(slug, sort_order, idea_ar, idea_en)
join public.courses c on c.slug = v.slug
where not exists (
  select 1 from public.course_project_ideas x where x.course_id = c.id
);
