-- =====================================================================
-- نظام الأقساط (للاشتراكات الجديدة فقط)
--
-- 1) عمود payment_plan في finance_payments: full (دفع كامل) / installments (أقساط).
-- 2) جدول finance_installments: قسط لكل صف (الرقم، التاريخ، القيمة، الحالة).
-- 3) كل ساعة (والإرسال الفعلي بعد 10 الصبح بتوقيت السعودية):
--    - تذكير قبل موعد القسط بـ 5 أيام.
--    - تذكير صباح يوم القسط.
--    - بعد يومين من الموعد بدون دفع: تبدأ إشعارات التأخير تلقائيًا (plan = installments)
--      على قيمة القسط: الأول تذكير، ثم 5% ثم 10% ثم 20% + إيقاف الكورس (كل يومين).
-- 4) كل إشعار من دول بيتبعت كمان إيميل، وكمان كل إشعارات التأخير (أقساط أو دفعة واحدة)
--    (طابور finance_payment_emails، والموقع يبعته عبر /api/cron/payment-emails).
-- 5) لما القسط يتعلّم «مدفوع» تتقفل إشعارات التأخير بتاعته ويرجع الوصول للكورس.
--
-- لا يحذف أي بيانات. الاشتراكات الحالية كلها تفضل «دفع كامل».
-- رجوع: select cron.unschedule('installments-tick'); ثم تجاهل الجداول الجديدة.
-- =====================================================================

-- 1) نوع الدفع
alter table public.finance_payments
  add column if not exists payment_plan text not null default 'full';
do $$ begin
  alter table public.finance_payments
    add constraint finance_payments_payment_plan_check check (payment_plan in ('full', 'installments'));
exception when duplicate_object then null; end $$;

-- 2) الأقساط
create table if not exists public.finance_installments (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null references public.finance_payments(id) on delete cascade,
  enrollment_id uuid,
  user_id uuid,
  course_id uuid,
  seq integer not null check (seq >= 1),
  due_date date not null,
  amount numeric not null check (amount >= 0),
  currency text not null default 'EGP',
  status text not null default 'pending' check (status in ('pending', 'paid', 'cancelled')),
  paid_at timestamptz,
  reminder_before_at timestamptz,
  reminder_due_at timestamptz,
  late_notice_id uuid references public.finance_late_notices(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists finance_installments_payment on public.finance_installments (payment_id, seq);
create index if not exists finance_installments_pending on public.finance_installments (due_date) where status = 'pending';

alter table public.finance_installments enable row level security;
drop policy if exists finance_installments_admin on public.finance_installments;
create policy finance_installments_admin on public.finance_installments
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
grant select, insert, update on public.finance_installments to authenticated, service_role;

-- ربط إشعارات التأخير بالقسط
alter table public.finance_late_notices
  add column if not exists installment_id uuid references public.finance_installments(id) on delete set null;

-- 3) طابور إيميلات الدفع (تذكيرات الأقساط + إشعارات التأخير)
create table if not exists public.finance_payment_emails (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  installment_id uuid references public.finance_installments(id) on delete set null,
  kind text not null,
  title text not null,
  body text not null,
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  attempts integer not null default 0,
  error text
);
create index if not exists finance_payment_emails_pending
  on public.finance_payment_emails (created_at) where sent_at is null;

alter table public.finance_payment_emails enable row level security;
drop policy if exists finance_payment_emails_admin on public.finance_payment_emails;
create policy finance_payment_emails_admin on public.finance_payment_emails
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
grant select, insert, update on public.finance_payment_emails to service_role;
grant select on public.finance_payment_emails to authenticated;

-- 4) قفل إشعارات التأخير: لو مربوطة بقسط → تتقفل لما القسط يتدفع.
create or replace function public.late_notice_close_if_paid(p_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare r record; all_paid boolean;
begin
  select * into r from finance_late_notices where id = p_id and status in ('active', 'suspended');
  if not found then return false; end if;

  if r.installment_id is not null then
    select status in ('paid', 'cancelled') into all_paid from finance_installments where id = r.installment_id;
  else
    select bool_and(payment_status = 'paid') into all_paid from finance_payments where id = any(r.payment_ids);
  end if;
  if not coalesce(all_paid, false) then return false; end if;

  if r.status = 'suspended' and cardinality(r.suspended_enrollment_ids) > 0 then
    update enrollments set status = 'active', updated_at = now()
     where id = any(r.suspended_enrollment_ids) and status = 'suspended';
    perform late_notice_send(r.user_id,
      format('رجعنا رحلتك في %s 🎉', coalesce(r.course_title, 'الكورس')),
      format('أهلًا م. %s، شكرًا لإتمام الدفع. وصولك لكورس %s رجع تاني، وتقدر تكمّل من مكانك.',
        coalesce(nullif(split_part(trim(coalesce(r.student_name, '')), ' ', 1), ''), 'بك'),
        coalesce(r.course_title, 'الكورس')));
  end if;
  update finance_late_notices
     set status = 'paid', next_at = null, closed_at = now(), updated_at = now()
   where id = r.id;
  return true;
end;
$$;
revoke all on function public.late_notice_close_if_paid(uuid) from public, anon, authenticated;

-- كل إشعار تأخير (أقساط أو دفعة واحدة) → إيميل بنفس نص آخر إشعار وصل للطالب.
create or replace function public.late_notice_email()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare n record;
begin
  if new.stage <= coalesce(old.stage, 0) then return new; end if;
  select nt.title, nt.body into n
    from notifications nt
    join notification_recipients nr on nr.notification_id = nt.id
   where nr.user_id = new.user_id and nt.created_at > now() - interval '5 minutes'
   order by nt.created_at desc
   limit 1;
  if found then
    insert into finance_payment_emails (user_id, installment_id, kind, title, body)
    values (new.user_id, new.installment_id, 'late_' || new.stage, n.title, n.body);
  end if;
  return new;
exception when others then
  raise warning 'late_notice_email: %', sqlerrm;
  return new;
end;
$$;
revoke all on function public.late_notice_email() from public, anon, authenticated;

drop trigger if exists trg_late_notice_email on public.finance_late_notices;
create trigger trg_late_notice_email
  after update of stage on public.finance_late_notices
  for each row execute function public.late_notice_email();

-- 5) المشغّل
create or replace function public.installments_tick()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  i record;
  done integer := 0;
  riyadh timestamp := now() at time zone 'Asia/Riyadh';
  today date := (now() at time zone 'Asia/Riyadh')::date;
  months text[] := array['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
  cur text;
  first_name text;
  course text;
  amount_txt text;
  day_txt text;
  t text;
  b text;
  unit numeric;
  nid uuid;
begin
  -- الإرسال من 10 الصبح بتوقيت السعودية.
  if extract(hour from riyadh) >= 10 then
    for i in
      select fi.*, coalesce(fi.user_id, fp.user_id) as uid, coalesce(fi.course_id, fp.course_id) as cid,
             coalesce(c.title, fp.course_code, 'الكورس') as course_title,
             coalesce(nullif(trim(pr.full_name), ''), fp.student_name) as full_name
        from finance_installments fi
        join finance_payments fp on fp.id = fi.payment_id
        left join courses c on c.id = coalesce(fi.course_id, fp.course_id)
        left join profiles pr on pr.id = coalesce(fi.user_id, fp.user_id)
       where fi.status = 'pending'
         and fp.payment_plan = 'installments'
         and coalesce(fi.user_id, fp.user_id) is not null
         and fi.due_date <= today + 5
       order by fi.due_date, fi.seq
       limit 300
    loop
      cur := case upper(i.currency) when 'SAR' then 'ريال' when 'USD' then 'دولار' else 'جنيه' end;
      first_name := coalesce(nullif(split_part(trim(coalesce(i.full_name, '')), ' ', 1), ''), 'بك');
      course := i.course_title;
      amount_txt := to_char(i.amount, 'FM999,999,990');
      day_txt := format('%s %s', extract(day from i.due_date)::int, months[extract(month from i.due_date)::int]);

      -- قبل الموعد بـ 5 أيام (أو أقل لو القسط اتضاف متأخر)
      if i.reminder_before_at is null and i.due_date > today then
        t := 'تذكير بموعد قسطك القادم 🗓️';
        b := format('أهلًا م. %s، القسط رقم %s من اشتراكك في كورس %s بقيمة %s %s موعده يوم %s. ادفعه قبل الموعد علشان رحلتك تكمل من غير توقف.',
                    first_name, i.seq, course, amount_txt, cur, day_txt);
        perform late_notice_send(i.uid, t, b);
        insert into finance_payment_emails (user_id, installment_id, kind, title, body)
        values (i.uid, i.id, 'before', t, b);
        update finance_installments set reminder_before_at = now(), updated_at = now() where id = i.id;
        done := done + 1;
      end if;

      -- صباح يوم القسط (ولو فات يومه بيوم بنبعته برضه قبل بداية إشعارات التأخير)
      if i.reminder_due_at is null and i.due_date <= today and today < i.due_date + 2 then
        t := 'النهارده موعد قسطك 📌';
        b := format('أهلًا م. %s، النهارده موعد القسط رقم %s من اشتراكك في كورس %s بقيمة %s %s. لو دفعت خلاص تجاهل الرسالة دي، ولو محتاج مساعدة كلّمنا.',
                    first_name, i.seq, course, amount_txt, cur);
        if i.due_date < today then
          t := 'تذكير: موعد قسطك كان امبارح 📌';
          b := format('أهلًا م. %s، القسط رقم %s من اشتراكك في كورس %s بقيمة %s %s كان موعده يوم %s. ياريت تدفعه النهارده علشان رحلتك تكمل من غير توقف.',
                      first_name, i.seq, course, amount_txt, cur, day_txt);
        end if;
        perform late_notice_send(i.uid, t, b);
        insert into finance_payment_emails (user_id, installment_id, kind, title, body)
        values (i.uid, i.id, 'due', t, b);
        update finance_installments set reminder_due_at = now(), updated_at = now() where id = i.id;
        done := done + 1;
      end if;

      -- بعد يومين من الموعد بدون دفع → إشعارات التأخير على قيمة القسط.
      -- (لو فيه إشعارات تأخير شغالة لنفس الطالب في نفس الكورس، القسط ده يستنى لحد ما تتقفل.)
      if i.late_notice_id is null and today >= i.due_date + 2 and not exists (
        select 1 from finance_late_notices ln
         where ln.user_id = i.uid
           and ln.course_id is not distinct from i.cid
           and ln.status in ('active', 'suspended')
      ) then
        unit := case when upper(i.currency) = 'EGP' then 100 else 10 end;
        insert into finance_late_notices (
          user_id, course_id, course_title, student_name, payment_ids, currency,
          due_amount, due_date, subscription_value, fine_1, fine_2, fine_3,
          plan, list_value, promo_value, promo_label, stage, next_at, status, installment_id
        )
        select i.uid, i.cid, course, i.full_name,
               coalesce((select array_agg(p2.id) from finance_payments p2
                          where fp.enrollment_id is not null and p2.enrollment_id = fp.enrollment_id), array[fp.id]),
               i.currency, i.amount, i.due_date,
               coalesce((select sum(coalesce(p2.amount_total, 0)) from finance_payments p2
                          where fp.enrollment_id is not null and p2.enrollment_id = fp.enrollment_id), fp.amount_total, i.amount),
               round(i.amount * 0.05 / unit) * unit,
               round(i.amount * 0.10 / unit) * unit,
               round(i.amount * 0.20 / unit) * unit,
               'installments', null, 0, null, 0, now(), 'active', i.id
          from finance_payments fp
         where fp.id = i.payment_id
        returning id into nid;

        update finance_installments set late_notice_id = nid, updated_at = now() where id = i.id;
        perform late_notice_step(nid);
        done := done + 1;
      end if;
    end loop;
  end if;

  -- إيميلات مستنية → الموقع يبعتها
  if exists (select 1 from finance_payment_emails where sent_at is null and attempts < 3) then
    perform net.http_post(
      url := 'https://masarmakers.com/api/cron/payment-emails',
      headers := '{"Content-Type": "application/json"}'::jsonb,
      body := '{}'::jsonb
    );
  end if;

  return done;
end;
$$;
revoke all on function public.installments_tick() from public, anon, authenticated;
grant execute on function public.installments_tick() to service_role;

-- كل ساعة عند الدقيقة 35 (بعد إشعارات التأخير اللي عند الدقيقة 23، فإيميلاتها تطلع في نفس الساعة).
select cron.unschedule('installments-tick') where exists (select 1 from cron.job where jobname = 'installments-tick');
select cron.schedule('installments-tick', '35 * * * *', $cron$select public.installments_tick()$cron$);

-- =====================================================================
-- حالات قائمة (طلب منى 14/12/2026)
-- =====================================================================

-- عماد حماد: نظام أقساط 6 × 2,150 من 1 ديسمبر (على صف CSD-F).
-- القسط الأول مربوط بإشعارات التأخير الشغالة (التالي بكرة 15/12 بغرامة 10% + إيميل)،
-- وتتقفل أول ما القسط الأول يتعلّم «مدفوع».
do $$
declare
  pid uuid := '61e16f29-f754-46e2-afbd-a8284d421e52';
  lid uuid := '562d3334-e0ee-486e-9a85-77ba2afec9b1';
  first_id uuid;
begin
  if exists (select 1 from finance_payments where id = pid)
     and not exists (select 1 from finance_installments where payment_id = pid) then
    update finance_payments set payment_plan = 'installments', updated_at = now() where id = pid;
    insert into finance_installments (payment_id, enrollment_id, user_id, course_id, seq, due_date, amount, currency, status,
                                      reminder_before_at, reminder_due_at)
    select pid, p.enrollment_id, p.user_id, p.course_id, g,
           (date '2026-12-01' + make_interval(months => g - 1))::date, 2150, 'EGP', 'pending',
           case when g = 1 then now() end, case when g = 1 then now() end
      from finance_payments p, generate_series(1, 6) g
     where p.id = pid;
    select id into first_id from finance_installments where payment_id = pid and seq = 1;
    if exists (select 1 from finance_late_notices where id = lid and status in ('active', 'suspended')) then
      update finance_installments set late_notice_id = lid where id = first_id;
      update finance_late_notices set installment_id = first_id, updated_at = now() where id = lid;
    end if;
  end if;
end $$;

-- محمد حمدي: قسط 1 = 1,500 مدفوع (23/10)، قسط 2 = 4,500 من 1 نوفمبر (مربوط بالإيقاف الحالي).
do $$
declare
  pid uuid := '838934fe-7fa8-4c50-a345-d7087f93ed6d';
  lid uuid := '393a826f-c52e-47ac-88c6-a64e0c85447a';
  second_id uuid;
begin
  if exists (select 1 from finance_payments where id = pid)
     and not exists (select 1 from finance_installments where payment_id = pid) then
    update finance_payments set payment_plan = 'installments', updated_at = now() where id = pid;
    insert into finance_installments (payment_id, enrollment_id, user_id, course_id, seq, due_date, amount, currency, status,
                                      paid_at, reminder_before_at, reminder_due_at)
    select pid, p.enrollment_id, p.user_id, p.course_id, x.seq, x.due, x.amount, 'EGP', x.status,
           x.paid_at, now(), now()
      from finance_payments p,
           (values (1, date '2026-10-23', 1500::numeric, 'paid', timestamptz '2026-10-23 12:00+03'),
                   (2, date '2026-11-01', 4500::numeric, 'pending', null::timestamptz)) as x(seq, due, amount, status, paid_at)
     where p.id = pid;
    select id into second_id from finance_installments where payment_id = pid and seq = 2;
    if exists (select 1 from finance_late_notices where id = lid and status in ('active', 'suspended')) then
      update finance_installments set late_notice_id = lid where id = second_id;
      update finance_late_notices set installment_id = second_id, updated_at = now() where id = lid;
    end if;
  end if;
end $$;

-- محمد حمدي: إيميل بالإنذار الرابع والإيقاف (نفس نص الإشعار اللي وصله 11/12).
insert into public.finance_payment_emails (user_id, kind, title, body)
select '5dc24dd0-df73-486a-8eae-babaf4627ce9', 'late_4', n.title, n.body
  from public.notifications n
 where n.id = '1ff283e0-cd9d-4384-bf59-fae60dd03d6a'
   and not exists (select 1 from public.finance_payment_emails e
                    where e.user_id = '5dc24dd0-df73-486a-8eae-babaf4627ce9' and e.kind = 'late_4');

-- طه عريبي: تشغيل إشعارات التأخير من جديد (دفعة واحدة، 8,800) وإرسال الإنذار الأول دلوقتي (+ إيميل).
do $$
declare nid uuid;
begin
  if not exists (select 1 from finance_late_notices
                  where user_id = 'b0a61c27-e4a0-4202-87c6-50b606e85888' and status in ('active', 'suspended')) then
    insert into finance_late_notices (
      user_id, course_id, course_title, student_name, payment_ids, currency, due_amount, due_date,
      subscription_value, fine_1, fine_2, fine_3, plan, list_value, promo_value, promo_label,
      stage, next_at, status)
    select user_id, course_id, course_title, student_name, payment_ids, currency, due_amount, due_date,
           subscription_value, fine_1, fine_2, fine_3, plan, list_value, promo_value, promo_label,
           0, now(), 'active'
      from finance_late_notices
     where id = '9ae88683-37b1-43f3-9519-55b6a4199c43'
    returning id into nid;
    if nid is not null then
      perform late_notice_step(nid);
    end if;
  end if;
end $$;

-- تشغيل أول مرة (يبعت الإيميلات المستنية فورًا).
select public.installments_tick();
