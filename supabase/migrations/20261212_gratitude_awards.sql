-- جوائز الامتنان (تكريم رفاق الرحلة) — تبويب «جوائز الامتنان» في الإعلانات + عرضها في زرار الهدايا.
-- الحالات:
--   draft    : مخفية تمامًا عن الطلاب والزوار (التجربة من لوحة التحكم فقط)
--   closed   : الظرف والرسالتين ظاهرين مقفولين للجميع، والأسماء لا تُرسل للمتصفح
--   live     : نفس المقفول للجميع، والأدمن فقط يقدر يفتح (وقت العرض المباشر)
--   revealed : الكروت مفتوحة بالأسماء للجميع
-- القراءة والكتابة للأدمن فقط (RLS)؛ العرض العام يتم من السيرفر حسب الحالة.

create table if not exists public.gratitude_awards (
  id uuid primary key default gen_random_uuid(),
  season text not null unique,
  status text not null default 'draft' check (status in ('draft', 'closed', 'live', 'revealed')),
  envelope_title text not null default 'جائزة الوفاء والامتنان',
  envelope_reasons text[] not null default '{}',
  winner_user_id uuid references auth.users(id) on delete set null,
  winner_name text,
  winner_country text,
  winner_prizes text[] not null default '{}',
  gold_title text not null default 'القائمة الذهبية',
  gold_caption text not null default '',
  gold_prizes text[] not null default '{}',
  bronze_title text not null default 'القائمة البرونزية',
  bronze_caption text not null default '',
  bronze_prizes text[] not null default '{}',
  updated_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.gratitude_award_members (
  id uuid primary key default gen_random_uuid(),
  award_id uuid not null references public.gratitude_awards(id) on delete cascade,
  tier text not null check (tier in ('gold', 'bronze')),
  user_id uuid references auth.users(id) on delete set null,
  display_name text not null check (length(trim(display_name)) > 0),
  country text,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists gratitude_award_members_award_idx
  on public.gratitude_award_members (award_id, tier, sort_order);

alter table public.gratitude_awards enable row level security;
alter table public.gratitude_award_members enable row level security;

drop policy if exists gratitude_awards_admin_all on public.gratitude_awards;
create policy gratitude_awards_admin_all on public.gratitude_awards
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists gratitude_award_members_admin_all on public.gratitude_award_members;
create policy gratitude_award_members_admin_all on public.gratitude_award_members
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- البيانات الأولى (موسم 2026) — كلها قابلة للتعديل من تبويب «جوائز الامتنان».
do $$
declare
  a uuid;
begin
  if exists (select 1 from public.gratitude_awards where season = '2026') then
    return;
  end if;

  insert into public.gratitude_awards (
    season, status, envelope_title, envelope_reasons,
    winner_user_id, winner_name, winner_country, winner_prizes,
    gold_title, gold_caption, gold_prizes,
    bronze_title, bronze_caption, bronze_prizes
  ) values (
    '2026', 'draft', 'جائزة الوفاء والامتنان',
    array[
      'إنهاء رحلات مسار تصميم الطرق',
      'حضور جميع الرحلات التفاعلية على مدار سنة كاملة',
      'رفع العديد من المشاريع المبهرة',
      'استكمال جميع استبياناته',
      'الحصول على 5 شهادات إتمام'
    ],
    '462ac627-b4e7-4a12-80f1-032d811e9a23', 'عماد عباس', 'العراق',
    array['تحديد موضوع الكورس القادم', 'خصم 20% على اشتراكه'],
    'القائمة الذهبية', 'رفاق رحلة مسار تصميم الطرق 2026',
    array['بادج الامتنان الذهبي', 'شهادة الوفاء والامتنان'],
    'القائمة البرونزية', 'الاقتراب من إنهاء رحلات المسار',
    array['بادج التشجيع البرونزي']
  ) returning id into a;

  insert into public.gratitude_award_members (award_id, tier, user_id, display_name, country, sort_order) values
    (a, 'gold', '462ac627-b4e7-4a12-80f1-032d811e9a23', 'عماد عباس العلي', 'العراق', 1),
    (a, 'gold', '7749d85e-9c5f-47c2-bb14-f687ca8d184d', 'محمود عبدالحكيم', 'مصر', 2),
    (a, 'gold', 'b0a61c27-e4a0-4202-87c6-50b606e85888', 'طه فتحي عريبي', 'ليبيا', 3),
    (a, 'gold', '4e7c19d5-be4e-4493-905e-60102c25bd2a', 'عماد حماد', 'السودان', 4),
    (a, 'gold', '35c4e7b4-c6a9-44d5-bce2-9038e5855f4f', 'ياسين محمد', 'السعودية', 5),
    (a, 'gold', 'b3d48e80-4407-4b4c-8d97-198d2205eefb', 'هبة عبدالله', 'مصر', 6),
    (a, 'gold', 'febdd681-cc90-4965-9c25-f24628d97103', 'محمد شريف', 'السعودية', 7),
    (a, 'gold', 'ad181b45-7301-4803-9cea-1a784860aba6', 'عبدالرحمن شريف', 'السعودية', 8),
    (a, 'gold', '3c88da4e-47bc-4093-8a11-e874012745f7', 'إسلام أحمد', 'السعودية', 9),
    (a, 'bronze', 'c5099c30-1b86-4dc6-a204-cb4e251128c2', 'ناصر علي ناصر', 'الإمارات', 1),
    (a, 'bronze', '99894ca6-f89b-48f1-ae44-752196f49ba2', 'أحمد الهزامي', 'السعودية', 2),
    (a, 'bronze', '75d6987b-f60e-45e9-a362-17505e58b5bd', 'سهيل راجح', 'لبنان', 3),
    (a, 'bronze', 'd70591be-a8bd-4236-82a3-c818ace30b51', 'شوقي سفيان', 'السعودية', 4),
    (a, 'bronze', '54db5f90-0a4c-499f-8255-060248461018', 'مراد صالح', 'السعودية', 5);
end $$;

-- خطة الرجوع (لو احتجنا): drop table public.gratitude_award_members; drop table public.gratitude_awards;
