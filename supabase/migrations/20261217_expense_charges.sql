-- =====================================================================
-- الخصومات الفعلية لكل مصروف (طلب منى 16/12/2026)
--
-- كل خدمة / مصروف = صف واحد في جدول المصروفات، وتحته الخصومات الفعلية عبر الشهور
-- (تاريخ الخصم، المبلغ، العملة، سعر التحويل يوم الخصم، المبلغ بالجنيه).
-- لو المصروف له خصومات: الإجمالي والشهور بيتحسبوا منها بس (مش من «10$ كل شهر»)،
-- فما فيش صرف بيتحسب مرتين.
--
-- 1) جدول finance_expense_charges (RLS للأدمن).
-- 2) المبلغ بالجنيه بيتحسب تلقائيًا: المبلغ × سعر التحويل (أو السعر العام لو فاضي).
-- 3) صف المصروف بيتحدث تلقائيًا من خصوماته (الإجمالي، العدد، من/إلى).
-- 4) دمج المكرر ونقل الخصومات من الإيميل بسعر يوم الخصم:
--    DigitalOcean (3 خصومات) · Bunny.net (2) · Namecheap (1) · إعلان افتتاح المنصة (2).
--    الصفوف المكررة اللي اتدمجت (DigitalOcean فاتورة نوفمبر، Bunny شحن 15/12،
--    إعلان الافتتاح بالجنيه) بتتشال بعد ما خصوماتها تتنقل للصف الأساسي.
--
-- رجوع: drop table public.finance_expense_charges cascade; (الصفوف المدموجة ترجع يدوي)
-- =====================================================================

create table if not exists public.finance_expense_charges (
  id uuid primary key default gen_random_uuid(),
  expense_id uuid not null references public.finance_expenses(id) on delete cascade,
  charge_date date not null,
  amount numeric not null check (amount >= 0),
  currency text not null default 'USD',
  fx_rate numeric check (fx_rate is null or fx_rate > 0),
  amount_egp numeric not null default 0,
  note text,
  source_ref text unique,
  created_at timestamptz not null default now()
);
create index if not exists finance_expense_charges_expense on public.finance_expense_charges (expense_id, charge_date);

alter table public.finance_expense_charges enable row level security;
drop policy if exists finance_expense_charges_admin on public.finance_expense_charges;
create policy finance_expense_charges_admin on public.finance_expense_charges
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
grant select, insert, update, delete on public.finance_expense_charges to authenticated, service_role;

-- المبلغ بالجنيه = المبلغ × سعر التحويل يوم الخصم (أو السعر العام).
create or replace function public.expense_charge_egp()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.currency := upper(coalesce(nullif(trim(new.currency), ''), 'USD'));
  if new.currency = 'EGP' then
    new.fx_rate := null;
    new.amount_egp := round(new.amount, 2);
  else
    new.amount_egp := round(new.amount * coalesce(
      new.fx_rate,
      (select rate_to_egp from finance_exchange_rates where currency = new.currency),
      0), 2);
  end if;
  return new;
end;
$$;

drop trigger if exists trg_expense_charge_egp on public.finance_expense_charges;
create trigger trg_expense_charge_egp
  before insert or update on public.finance_expense_charges
  for each row execute function public.expense_charge_egp();

-- صف المصروف = مجموع خصوماته.
create or replace function public.expense_charges_sync(p_expense_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare s record;
begin
  select count(*) n, sum(amount_egp) egp, sum(amount) amt,
         count(distinct currency) ncur, min(currency) cur,
         min(charge_date) first_d, max(charge_date) last_d
    into s
    from finance_expense_charges where expense_id = p_expense_id;
  if coalesce(s.n, 0) = 0 then return; end if;
  update finance_expenses e
     set total_egp = round(s.egp, 2),
         total_amount = case when s.ncur = 1 then round(s.amt, 2) else round(s.egp, 2) end,
         currency = case when s.ncur = 1 then s.cur else 'EGP' end,
         fx_rate = case when s.ncur = 1 and s.n = 1 then (select fx_rate from finance_expense_charges where expense_id = p_expense_id limit 1) else null end,
         months_count = s.n,
         start_month = s.first_d,
         end_month = case when e.is_running then e.end_month else s.last_d end
   where e.id = p_expense_id;
end;
$$;
revoke all on function public.expense_charges_sync(uuid) from public, anon, authenticated;
grant execute on function public.expense_charges_sync(uuid) to service_role;

create or replace function public.expense_charges_after()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'DELETE' then
    perform expense_charges_sync(old.expense_id);
    return old;
  end if;
  perform expense_charges_sync(new.expense_id);
  if tg_op = 'UPDATE' and old.expense_id <> new.expense_id then
    perform expense_charges_sync(old.expense_id);
  end if;
  return new;
end;
$$;

drop trigger if exists trg_expense_charges_after on public.finance_expense_charges;
create trigger trg_expense_charges_after
  after insert or update or delete on public.finance_expense_charges
  for each row execute function public.expense_charges_after();

-- =====================================================================
-- البيانات: الخصومات الفعلية من الإيميل بسعر يوم الخصم (USD/EGP)
-- 7/7 ‏48.812 · 7/8 ‏49.69 · 9/9 ‏51.240 (الريال = ÷3.75 = 13.664) · 1/10 ‏52.3148
-- 1/11 ‏56.0030 · 1/12 ‏53.9392 · 15/12 ‏54.3124
-- =====================================================================

-- DigitalOcean: الصف الأساسي (المرتبط بجدول الخدمات) + 3 فواتير مدفوعة.
insert into public.finance_expense_charges (expense_id, charge_date, amount, currency, fx_rate, note, source_ref)
select 'addd361f-06aa-477b-8f44-e383ffa40de3'::uuid, v.d, v.a, 'USD', v.fx, v.note, v.ref
  from (values
    (date '2026-10-01', 10.59::numeric, 52.3148::numeric, 'فاتورة سبتمبر 2026', 'gmail:1a0f6fe94dd31c6e'),
    (date '2026-11-01', 11.40::numeric, 56.0030::numeric, 'فاتورة أكتوبر 2026', 'gmail:1a19651e3d66e217'),
    (date '2026-12-01',  7.19::numeric, 53.9392::numeric, 'فاتورة نوفمبر 2026', 'gmail:1a230ae786975380')
  ) as v(d, a, fx, note, ref)
 where exists (select 1 from public.finance_expenses where id = 'addd361f-06aa-477b-8f44-e383ffa40de3')
on conflict (source_ref) do nothing;
-- الصف المكرر «DigitalOcean — فاتورة نوفمبر 2026» (خصمه اتنقل فوق).
delete from public.finance_expenses
 where id = 'd0fe0a01-17f4-435c-8e2e-a97fb785bdef'
   and exists (select 1 from public.finance_expense_charges where source_ref = 'gmail:1a230ae786975380');

-- Bunny.net: صف واحد بالدولار + شحنين.
update public.finance_expenses
   set payee = 'Bunny.net (شحن رصيد)', currency = 'USD', monthly_amount = 10, billing_period = 'monthly'
 where id = '65dd532a-8933-4152-993d-6531304a5a60';
insert into public.finance_expense_charges (expense_id, charge_date, amount, currency, fx_rate, note, source_ref)
select '65dd532a-8933-4152-993d-6531304a5a60'::uuid, v.d, v.a, 'USD', v.fx, v.note, v.ref
  from (values
    (date '2026-08-07', 25::numeric, 49.69::numeric,   'شحن رصيد', 'gmail:19fdb92a8483e141'),
    (date '2026-12-15', 10::numeric, 54.3124::numeric, 'شحن رصيد تلقائي', 'gmail:1a279ab0148f4418')
  ) as v(d, a, fx, note, ref)
 where exists (select 1 from public.finance_expenses where id = '65dd532a-8933-4152-993d-6531304a5a60')
on conflict (source_ref) do nothing;
delete from public.finance_expenses
 where id = '11394898-0beb-472d-bb16-787f988344b5'
   and exists (select 1 from public.finance_expense_charges where source_ref = 'gmail:1a279ab0148f4418');

-- Namecheap (الدومين): خصم 7 يوليو.
insert into public.finance_expense_charges (expense_id, charge_date, amount, currency, fx_rate, note, source_ref)
select '2782fd9b-de90-446f-8a82-28603eef0512'::uuid, date '2026-07-07', 11.18, 'USD', 48.812, 'تسجيل الدومين سنة', 'gmail:19f3b577616a580b'
 where exists (select 1 from public.finance_expenses where id = '2782fd9b-de90-446f-8a82-28603eef0512')
on conflict (source_ref) do nothing;

-- إعلان افتتاح المنصة وخصم 40%: صف واحد بفترتين.
update public.finance_expenses
   set payee = 'Meta Ads — اعلان افتتاح المنصه وخصم 40 %'
 where id = 'f20c14de-5b33-4773-a426-74672e28e39d';
insert into public.finance_expense_charges (expense_id, charge_date, amount, currency, fx_rate, note, source_ref)
select 'f20c14de-5b33-4773-a426-74672e28e39d'::uuid, v.d, v.a, v.cur, v.fx, v.note, v.ref
  from (values
    (date '2026-09-04', 600::numeric, null::numeric, 'EGP', '4–8 سبتمبر', 'merge:b93f6c5e-9618-47a2-8b2b-accb67a879e1'),
    (date '2026-09-09',  80::numeric, 13.664::numeric, 'SAR', '9–17 سبتمبر · 8 أيام × 10 ريال', 'merge:f20c14de-9-17')
  ) as v(d, a, fx, cur, note, ref)
 where exists (select 1 from public.finance_expenses where id = 'f20c14de-5b33-4773-a426-74672e28e39d')
on conflict (source_ref) do nothing;
delete from public.finance_expenses
 where id = 'b93f6c5e-9618-47a2-8b2b-accb67a879e1'
   and exists (select 1 from public.finance_expense_charges where source_ref = 'merge:b93f6c5e-9618-47a2-8b2b-accb67a879e1');
