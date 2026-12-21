-- تبويب «الإيميلات» في لوحة الإدارة:
--   1) software_licenses: رخص البرامج التعليمية (CSD) — رمز لكل طالب، بداية/نهاية 90 يوم، تاريخ الإرسال، الحالة، ملاحظات.
--      بتتملا من الرموز اللي اتستوردت من الإكسيل في جدول المدفوعات (نسخة، والمدفوعات زي ما هي).
--   2) staff_hires: الموظفين والمدربين الجدد + ملف العقد (PDF) اللي بيتبعت مرفق في إيميل التوظيف.
--   3) مساحة تخزين خاصة email-attachments للعقود ومرفقات إيميلات الهدايا والإعلانات.
--   4) admin_email_campaigns: نوع الإيميل (إعلان/هدية) والمرفقات.
-- كل الجداول الجديدة عليها RLS: الإدارة بس.
-- الرجوع: drop table public.software_licenses, public.staff_hires; والأعمدة الجديدة اختيارية.

-- ===================== رخص البرامج =====================
create table if not exists public.software_licenses (
  id uuid primary key default gen_random_uuid(),
  program text not null default 'CSD',
  user_id uuid references auth.users(id) on delete set null,
  student_email text,
  student_name text,
  activation_key text,
  starts_on date,
  expires_on date,
  email_sent_at timestamptz,
  status_override text check (status_override in ('not_needed')),
  notes text,
  source text not null default 'platform',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint software_licenses_owner_check check (user_id is not null or student_email is not null)
);

create unique index if not exists software_licenses_user_uniq
  on public.software_licenses (program, user_id) where user_id is not null;
create unique index if not exists software_licenses_email_uniq
  on public.software_licenses (program, lower(student_email)) where user_id is null;

alter table public.software_licenses enable row level security;
drop policy if exists software_licenses_admin_all on public.software_licenses;
create policy software_licenses_admin_all on public.software_licenses
  for all using (public.is_admin()) with check (public.is_admin());

-- ===================== التوظيف =====================
create table if not exists public.staff_hires (
  id uuid primary key default gen_random_uuid(),
  full_name_ar text not null,
  full_name_en text,
  email text not null,
  phone text,
  nationality text,
  country text,
  job_title text not null,
  specialty text,
  contract_start date,
  contract_end date,
  contract_path text,
  contract_filename text,
  status text not null default 'draft' check (status in ('draft', 'sent', 'signed')),
  email_sent_at timestamptz,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.staff_hires enable row level security;
drop policy if exists staff_hires_admin_all on public.staff_hires;
create policy staff_hires_admin_all on public.staff_hires
  for all using (public.is_admin()) with check (public.is_admin());

-- ===================== المرفقات =====================
insert into storage.buckets (id, name, public, file_size_limit)
values ('email-attachments', 'email-attachments', false, 26214400)
on conflict (id) do nothing;

-- ===================== سجل الإيميلات =====================
alter table public.admin_email_campaigns add column if not exists kind text not null default 'announcement';
alter table public.admin_email_campaigns add column if not exists attachments jsonb;

-- ===================== تعبئة رخص CSD من الإكسيل المستورد =====================
with pay as (
  select
    fp.*,
    lower(trim(regexp_replace(split_part(coalesce(fp.email, ''), '&', 1), '\s.*$', ''))) as em,
    nullif(trim(replace(coalesce(fp.activation_key, ''), chr(160), ' ')), '') as k
  from public.finance_payments fp
  where upper(coalesce(fp.course_code, '')) = 'CSD'
),
resolved as (
  select
    pay.*,
    coalesce(pay.user_id, (select p.id from public.profiles p where lower(p.email) = pay.em limit 1)) as uid
  from pay
),
per as (
  select distinct on (coalesce(uid::text, em))
    uid, em, student_name, k, expires_at
  from resolved
  where coalesce(uid::text, em) <> ''
  order by coalesce(uid::text, em), (k is not null) desc, paid_at desc nulls last
)
insert into public.software_licenses
  (program, user_id, student_email, student_name, activation_key, expires_on, notes, status_override, source)
select
  'CSD',
  uid,
  case when uid is null then em end,
  nullif(trim(student_name), ''),
  case when k ~ '^[A-Za-z0-9]' then k end,
  expires_at,
  case when k is not null and k !~ '^[A-Za-z0-9]' then k end,
  case when k is not null and k !~ '^[A-Za-z0-9]' then 'not_needed' end,
  'import'
from per
where not exists (
  select 1 from public.software_licenses l
   where l.program = 'CSD'
     and ((per.uid is not null and l.user_id = per.uid) or (per.uid is null and lower(l.student_email) = per.em))
);

-- تاريخ إرسال الرمز من الإكسيل (عمود EMAIL SENT) = بداية التفعيل للرموز القديمة.
update public.software_licenses l
   set email_sent_at = v.sent::timestamptz,
       starts_on = coalesce(l.starts_on, v.sent)
  from (values
    ('FFH90-92200-4GD1A-Q8K8R-2Q6AU-UCVARG', date '2026-01-16'),
    ('FAHP0-W2400-4GD1A-K8G8J-2G6C9-IDJX6B', date '2026-01-16'),
    ('FJH80-G2E00-4GD1A-F8588-2X6QD-P6RRPQ', date '2026-01-16'),
    ('FBH60-22Q00-4GD1A-N8J8F-2T6MJ-KV2C5D', date '2026-01-16'),
    ('FZHR0-F2U00-4GD1A-G8A8S-236AT-JHZ963', date '2026-04-03'),
    ('FCH80-X2P00-4GD1A-F8283-2W6RF-P9N5QU', date '2026-04-03'),
    ('F5HP0-J2500-4GD1A-F8E8K-266GW-8VU7JV', date '2026-04-08'),
    ('F3HE0-U2Q00-5GC1A-C898Y-2T6MR-3UHR66', date '2026-04-11'),
    ('F3HQ0-H2S00-4GD1A-B8U8Q-246M4-8NQYUT', date '2026-04-25'),
    ('F8HS0-X2S00-4GD1A-D8P8B-2R6TH-NJYDTI', date '2026-04-25'),
    ('FWHE0-B2E00-4GD1A-D838A-266BB-5I9HYU', date '2026-04-26'),
    ('FEHV0-N2R00-9G21B-Q8H8Y-2Y6TF-B22GWQ', date '2026-06-03'),
    ('F5HN0-Q2400-9GE1A-F848Z-2W6EX-DJ8WVB', date '2026-06-15'),
    ('FCHK0-T2R00-AGC1A-I8R8U-2D6SG-MT7YUN', date '2026-07-13'),
    ('FFGP0U2U00B191AN8Z8Z2U7EYAN3QY3', date '2026-08-26'),
    ('F2GK0E2A00B191AR8W8Z247NV38Z7FQ', date '2026-08-26'),
    ('FPGF0K2E00B191AS858T2D7EZKZIG5C', date '2026-08-26'),
    ('F8GF032K00B191AE8G872S7J68E4BXE', date '2026-08-26'),
    ('F9H70-Q2A00-CGA1A-P8Z82-2H7R5-IMM4J2', date '2026-09-12'),
    ('FRGY0-32200-C141A-I8Q84-2Q7HF-DV7N8I', date '2026-09-21')
  ) as v(k, sent)
 where l.program = 'CSD'
   and l.email_sent_at is null
   and l.activation_key like v.k || '%';
