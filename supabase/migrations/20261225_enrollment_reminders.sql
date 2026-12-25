-- تذكيرات «أكمل اشتراكك» (منى 25/12/2026):
-- 3 تذكيرات (إشعار + إيميل) بعد يومين و4 و6 أيام من طلب الاشتراك، طول ما الطلب «قيد المراجعة».
-- رجوع: select cron.unschedule('enrollment-reminders'); drop trigger trg_set_pending_since on public.enrollments;
--       drop function public.enrollment_reminders_tick(); drop function public.set_enrollment_pending_since();
--       alter table public.enrollments drop column pending_since, drop column pending_reminders_sent;

alter table public.enrollments
  add column if not exists pending_since timestamptz,
  add column if not exists pending_reminders_sent integer not null default 0;

-- كل مرة الطلب يبقى «قيد المراجعة» (طلب جديد أو إعادة إرسال بعد رفض) العدّاد يبدأ من الأول.
create or replace function public.set_enrollment_pending_since()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.status = 'pending'::public.enrollment_status
     and (tg_op = 'INSERT' or old.status is distinct from 'pending'::public.enrollment_status) then
    new.pending_since := now();
    new.pending_reminders_sent := 0;
  end if;
  return new;
end;
$$;

-- الاسم بيبدأ بـ trg_set علشان يشتغل بعد trg_guard_student_enrollment_writes (الترتيب أبجدي).
drop trigger if exists trg_set_pending_since on public.enrollments;
create trigger trg_set_pending_since
  before insert or update of status on public.enrollments
  for each row execute function public.set_enrollment_pending_since();

-- الطلبات المستنية دلوقتي (منى: «طبّق على كل اللي طلبوا قبل كده»):
-- اللي عدّى على طلبه يومين أو أكتر ياخد أول تذكير في أول تشغيل، والباقي بعد يومين من طلبه.
update public.enrollments
   set pending_since = case when created_at <= now() - interval '2 days'
                            then now() - interval '2 days'
                            else created_at end,
       pending_reminders_sent = 0
 where status = 'pending' and pending_since is null;

-- كل ساعة: لو فيه تذكير مستحق، الموقع يبعته.
create or replace function public.enrollment_reminders_tick()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if exists (
    select 1 from public.enrollments e
     where e.status = 'pending'
       and e.user_id is not null
       and e.pending_since is not null
       and e.pending_reminders_sent < 3
       and lower(coalesce(e.journey_type, '')) not in ('free','free_session','free-session','free_journey','free-journey')
       and e.pending_since + make_interval(days => 2 * (e.pending_reminders_sent + 1)) <= now()
  ) then
    perform net.http_post(
      url := 'https://masarmakers.com/api/cron/enrollment-reminders',
      headers := '{"Content-Type": "application/json"}'::jsonb,
      body := '{}'::jsonb
    );
  end if;
end;
$$;

revoke all on function public.enrollment_reminders_tick() from public, anon, authenticated;

select cron.schedule('enrollment-reminders', '41 * * * *', 'select public.enrollment_reminders_tick()');
