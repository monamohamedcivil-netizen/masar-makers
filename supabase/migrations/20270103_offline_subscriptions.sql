-- اشتراكات المشاهدة دون اتصال (منى 31/12/2026):
-- - offline_subscriptions: صف واحد لكل طالب. نوع التفعيل (كورس كامل = مستوى واحد / 10 محاضرات من كورسات متنوعة)،
--   الكورس المختار، المحاضرات المختارة، نوع الجهاز (موبايل / كمبيوتر)، الحالة، وتاريخ البداية والانتهاء (30 يوم من التفعيل).
-- - offline_subscription_payments: كل تفعيل أو تجديد بقيمته وتاريخه، ومربوط بسطر «دخل منفصل» في finance_other_income.
-- - offline_devices.device_kind: نوع الجهاز اللي اتربط فعلًا.
-- - lessons.offline_video_id: رقم فيديو المحاضرة في مكتبة الأوفلاين (فيها العلامة مطبوعة). المحاضرة مش هتتنزل غير لما يتملي.
-- - offline_downloads.lesson_id: المحاضرة اللي اتنزلت (في التجربة بيبقى فاضي).
-- كل الجداول الجديدة: RLS مفعّل من غير سياسات (القراءة والكتابة من السيرفر بس).
--
-- رجوع:
--   drop table if exists public.offline_subscription_payments;
--   drop table if exists public.offline_subscriptions;
--   alter table public.offline_devices drop column if exists device_kind;
--   alter table public.offline_downloads drop column if exists lesson_id;
--   alter table public.lessons drop column if exists offline_video_id;

create table if not exists public.offline_subscriptions (
  user_id uuid primary key references auth.users(id) on delete cascade,
  mode text check (mode in ('course', 'lectures')),
  course_id uuid references public.courses(id) on delete set null,
  course_part text check (course_part in ('fundamentals', 'advanced', 'single', 'all')),
  lesson_ids uuid[] not null default '{}',
  device_kind text check (device_kind in ('mobile', 'desktop')),
  status text not null default 'inactive' check (status in ('inactive', 'active', 'stopped')),
  starts_at timestamptz,
  expires_at timestamptz,
  amount numeric,
  currency text,
  paid_on date,
  renewal_reminded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint offline_lessons_max check (coalesce(array_length(lesson_ids, 1), 0) <= 10)
);

create table if not exists public.offline_subscription_payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('activate', 'renew')),
  amount numeric,
  currency text,
  paid_on date,
  starts_at timestamptz not null,
  expires_at timestamptz not null,
  mode text,
  course_id uuid,
  course_part text,
  lesson_ids uuid[] not null default '{}',
  device_kind text,
  other_income_id uuid references public.finance_other_income(id) on delete set null,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists offline_subscription_payments_user_idx
  on public.offline_subscription_payments (user_id, created_at desc);

alter table public.offline_devices add column if not exists device_kind text check (device_kind in ('mobile', 'desktop'));
alter table public.offline_downloads add column if not exists lesson_id uuid references public.lessons(id) on delete set null;
alter table public.lessons add column if not exists offline_video_id text;

alter table public.offline_subscriptions enable row level security;
alter table public.offline_subscription_payments enable row level security;
