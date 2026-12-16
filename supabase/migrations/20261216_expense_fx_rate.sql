-- =====================================================================
-- سعر التحويل لكل مصروف (يوم الخصم)
-- عمود fx_rate في finance_expenses: سعر تحويل عملة المصروف (دولار / ريال ...) للجنيه
-- في يوم الخصم. لو مكتوب، «الإجمالي بالجنيه» يتحسب بيه بدل السعر العام في الإعدادات.
-- فاضي (null) = السعر العام زي ما هو دلوقتي، فالمصروفات القديمة ما بتتغيرش.
-- لا يحذف أي بيانات. رجوع: alter table public.finance_expenses drop column fx_rate;
-- =====================================================================
alter table public.finance_expenses
  add column if not exists fx_rate numeric;

do $$ begin
  alter table public.finance_expenses
    add constraint finance_expenses_fx_rate_check check (fx_rate is null or fx_rate > 0);
exception when duplicate_object then null; end $$;

comment on column public.finance_expenses.fx_rate is
  'سعر تحويل عملة المصروف للجنيه يوم الخصم (null = السعر العام من finance_exchange_rates)';

-- =====================================================================
-- مصروفات ديسمبر (طلب منى 16/12/2026) — بسعر التحويل يوم الخصم
-- (USD/EGP من exchangerates247؛ الريال = الدولار ÷ 3.75 لأنه مربوط بالدولار)
-- كل صف بيتضاف مرة واحدة بس (التحقق بالعلامة اللي في الملاحظات).
-- =====================================================================
insert into public.finance_expenses
  (payee, category, billing_period, start_month, end_month, months_count, currency,
   monthly_amount, total_amount, fx_rate, total_egp, is_running, notes)
select v.payee, v.category, v.period, v.s, v.e, v.n, v.cur, v.amt, v.total, v.fx, round(v.total * v.fx, 2), false, v.notes
  from (values
    ('Meta Ads — MM | Story2 | Retarget Story1 Road Engineers | Platform Signups | Dec 2026', 'ads', 'daily',
     date '2026-12-10', date '2026-12-16', 7, 'SAR', 10::numeric, 70::numeric, 14.4641::numeric,
     'ميزانية الإعلان 10 ريال/يوم (صرف Meta الفعلي 49.72 ريال) | سعر الريال يوم البداية 10/12 | meta:52636166614977'),
    ('DigitalOcean — فاتورة نوفمبر 2026', 'platform', 'monthly',
     date '2026-12-01', date '2026-12-01', 1, 'USD', 7.19::numeric, 7.19::numeric, 53.9392::numeric,
     'تسجيل من الإيميل: DigitalOcean - Received $7.19 payment | gmail:1a230ae786975380'),
    ('Bunny.net — شحن رصيد تلقائي', 'platform', 'monthly',
     date '2026-12-15', date '2026-12-15', 1, 'USD', 10::numeric, 10::numeric, 54.3124::numeric,
     'تسجيل من الإيميل: Your payment was successful! | gmail:1a279ab0148f4418')
  ) as v(payee, category, period, s, e, n, cur, amt, total, fx, notes)
 where not exists (
   select 1 from public.finance_expenses x
    where x.notes like '%' || substring(v.notes from '(meta:[0-9]+|gmail:[0-9a-f]+)') || '%'
 );
