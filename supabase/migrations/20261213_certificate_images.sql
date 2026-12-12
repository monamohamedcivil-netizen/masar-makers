-- ملف واحد لكل صور الشهادات (الامتنان + الكورسات).
-- شهادات الامتنان: قوالب قابلة للتغيير + سبب الإصدار
-- - gratitude_certificate_templates: صورة الشهادة (فاضية من الاسم والتاريخ؛ السيستم بيكتبهم في نفس المكان).
--   كل شهادة بتفضل مربوطة بالقالب اللي صدرت بيه، فتغيير الصورة بعد كده ما يغيّرش الشهادات القديمة.
-- - student_honors.reason: سبب الإصدار (بيظهر في جدول لوحة التحكم).
-- - student_honors.template_id: القالب اللي اتصدرت بيه الشهادة.

create table if not exists public.gratitude_certificate_templates (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  -- مسار يبدأ بـ "/" = صورة داخل الموقع (public). غير كده = مسار في تخزين certificate-templates.
  image_path text not null,
  mime_type text,
  is_active boolean not null default false,
  created_by uuid,
  created_at timestamptz not null default now()
);

-- قالب واحد بس يبقى الافتراضي للإصدارات الجديدة.
create unique index if not exists gratitude_templates_one_active
  on public.gratitude_certificate_templates ((true)) where is_active;

alter table public.gratitude_certificate_templates enable row level security;

drop policy if exists gratitude_templates_admin_all on public.gratitude_certificate_templates;
create policy gratitude_templates_admin_all on public.gratitude_certificate_templates
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

alter table public.student_honors
  add column if not exists reason text,
  add column if not exists template_id uuid references public.gratitude_certificate_templates(id) on delete set null;

-- القالب الأول: الشهادة الفاضية (الاسم والتاريخ بيتكتبوا أوتوماتيك).
do $$
declare
  t uuid;
begin
  select id into t from public.gratitude_certificate_templates
   where image_path = '/certificates/templates/gratitude/gratitude-blank.webp';
  if t is null then
    insert into public.gratitude_certificate_templates (name, image_path, mime_type, is_active)
    values ('شهادة الامتنان 2026', '/certificates/templates/gratitude/gratitude-blank.webp', 'image/webp', true)
    returning id into t;
  end if;

  update public.student_honors
     set template_id = coalesce(template_id, t),
         reason = coalesce(reason, 'تقديرًا للالتزام والمشاركة في رحلات مسار تصميم الطرق 2026')
   where has_certificate;
end $$;

-- خطة الرجوع: alter table public.student_honors drop column template_id, drop column reason; drop table public.gratitude_certificate_templates;

-- ============================================================
-- صور شهادات الكورسات (من تبويب «صور الشهادات» في لوحة التحكم)
-- لكل كورس صورة للأساسيات (F) وصورة للمتقدم/المتكامل (A).
-- لو مفيش صورة مرفوعة، الشهادة بتستخدم الصورة الموجودة في الموقع.
-- الصور بتتخزن WebP في مساحة certificate-templates (خاصة)، وبتتعرض من الموقع بكاش طويل
-- فمبتتحمّلش من قاعدة البيانات غير لما حد يفتح شهادة.
-- ============================================================

create table if not exists public.course_certificate_images (
  course_id uuid not null references public.courses(id) on delete cascade,
  kind text not null check (kind in ('F', 'A')),
  storage_path text not null,
  mime_type text,
  updated_by uuid,
  updated_at timestamptz not null default now(),
  primary key (course_id, kind)
);

alter table public.course_certificate_images enable row level security;

drop policy if exists course_certificate_images_admin_all on public.course_certificate_images;
create policy course_certificate_images_admin_all on public.course_certificate_images
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- خطة الرجوع: drop table public.course_certificate_images;
