-- إيميلات تجربة للتكريمات: الأدمن يحط صف هنا (التكريم + إيميله)، ومسار /api/cron/honors-publish
-- يبعتله نفس إيميل الطالب بالظبط (الشهادة والبادج جوه الإيميل وكمرفقات) و«[تجربة]» في العنوان.
-- مفيش وصول من المتصفح خالص (RLS من غير سياسات)؛ السيرفر بس بيقرا ويكتب.
-- الرجوع: drop table public.honor_email_tests;

create table if not exists public.honor_email_tests (
  id uuid primary key default gen_random_uuid(),
  honor_id uuid not null references public.student_honors(id) on delete cascade,
  to_email text not null,
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  error text
);

alter table public.honor_email_tests enable row level security;
revoke all on public.honor_email_tests from anon, authenticated;
