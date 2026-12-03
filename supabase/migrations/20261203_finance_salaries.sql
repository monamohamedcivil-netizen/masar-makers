-- جدول المرتبات (فريق Masar Makers والمدربين) داخل المصروفات
-- آمن لإعادة التشغيل. لا يحذف أي بيانات.
-- خطة الرجوع: drop table public.finance_salary_months; alter table public.finance_expenses drop column job_title;
--   ثم إعادة قيد الفئة بدون 'salary' (بعد تغيير أي صف مرتب لفئة أخرى).

-- 1) نوع صرف جديد «مرتب»
alter table public.finance_expenses drop constraint if exists finance_expenses_category_chk;
alter table public.finance_expenses
  add constraint finance_expenses_category_chk
  check (category = any (array['ads'::text, 'platform'::text, 'other'::text, 'salary'::text]));

-- 2) الوظيفة (للمرتبات)
alter table public.finance_expenses add column if not exists job_title text;

-- 3) مرتب كل شهر لكل شخص (المبلغ الفعلي وتاريخ الدفع) — بدون صف = المبلغ الشهري الأساسي
create table if not exists public.finance_salary_months (
  id uuid primary key default gen_random_uuid(),
  expense_id uuid not null references public.finance_expenses(id) on delete cascade,
  month date not null,
  amount numeric check (amount is null or amount >= 0),
  paid_on date,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (expense_id, month)
);

alter table public.finance_salary_months enable row level security;

drop policy if exists "admins manage salary months" on public.finance_salary_months;
create policy "admins manage salary months"
  on public.finance_salary_months
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- صلاحيات الخادم (لوحة الأدمن تكتب عبر service_role)
grant select, insert, update, delete on public.finance_salary_months to service_role;
grant select, insert, update, delete on public.finance_salary_months to authenticated;

-- تحقق
select count(*) as salary_rows from public.finance_salary_months;
