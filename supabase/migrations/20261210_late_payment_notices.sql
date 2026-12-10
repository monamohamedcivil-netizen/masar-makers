-- إشعارات التأخير في السداد (4 إشعارات كل يومين) — تُفعَّل يدويًا لكل طالب/كورس من نظام المتابعة.
-- 1) تذكير  2) تذكير + غرامة 5%  3) إشعار أخير  4) إيقاف مؤقت للكورس + غرامة 10%.
-- كل إشعار بعد يومين من اللي قبله، أو أسرع لو الطالب شغّل محاضرات الكورس أثناء الإنذار:
-- بعد الإنذار: المحاضرة الثانية = الإشعار التالي فورًا، والمحاضرة الثالثة = الإشعار الرابع + الإيقاف مباشرة.
-- لو الدفعات اتسجّلت «مدفوع» في أي وقت: تتوقف الإشعارات، ويرجع الوصول تلقائيًا لو كان موقوف.
-- آمن لإعادة التشغيل. لا يحذف بيانات.

create table if not exists public.finance_late_notices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  course_id uuid references public.courses(id) on delete set null,
  course_title text,
  student_name text,
  payment_ids uuid[] not null,
  currency text not null default 'EGP',
  due_amount numeric not null check (due_amount >= 0),
  due_date date,
  subscription_value numeric not null check (subscription_value >= 0),
  fine_1 numeric not null default 0,
  fine_2 numeric not null default 0,
  stage integer not null default 0 check (stage between 0 and 4),
  video_escalations integer not null default 0,
  next_at timestamptz,
  status text not null default 'active' check (status in ('active', 'suspended', 'paid', 'cancelled')),
  suspended_enrollment_ids uuid[] not null default '{}',
  started_by uuid,
  started_at timestamptz not null default now(),
  last_sent_at timestamptz,
  closed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- رحلة واحدة شغالة لكل طالب في نفس الكورس.
create unique index if not exists finance_late_notices_one_open
  on public.finance_late_notices (user_id, course_id)
  where status in ('active', 'suspended');
create index if not exists finance_late_notices_due on public.finance_late_notices (next_at) where status = 'active';
create index if not exists finance_late_notices_user_active on public.finance_late_notices (user_id) where status = 'active';
-- لو الجدول اتعمل قبل كده من نسخة سابقة من الملف.
alter table public.finance_late_notices add column if not exists video_escalations integer not null default 0;

alter table public.finance_late_notices enable row level security;
drop policy if exists finance_late_notices_admin on public.finance_late_notices;
create policy finance_late_notices_admin on public.finance_late_notices
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
grant select, insert, update on public.finance_late_notices to service_role;
grant select, insert, update on public.finance_late_notices to authenticated;

-- إرسال إشعار منصة لمستخدم واحد.
create or replace function public.late_notice_send(p_user uuid, p_title text, p_body text, p_url text default '/dashboard')
returns void
language plpgsql
security definer
set search_path = public
as $$
declare nid uuid;
begin
  insert into notifications (title, body, type, action_url)
  values (p_title, p_body, 'announcement', p_url)
  returning id into nid;
  insert into notification_recipients (notification_id, user_id) values (nid, p_user);
end;
$$;

-- إرسال الإشعار التالي لرحلة واحدة (1 تذكير، 2 غرامة 5%، 3 أخير، 4 إيقاف + غرامة 10%).
create or replace function public.late_notice_step(p_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  r record;
  cur text;
  first_name text;
  course text;
  due_txt text;
  months text[] := array['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
  suspended uuid[];
  admin_id uuid;
  nid uuid;
begin
  select * into r from finance_late_notices where id = p_id and status = 'active' for update;
  if not found or r.stage >= 4 then return; end if;

  cur := case upper(r.currency) when 'SAR' then 'ريال' when 'USD' then 'دولار' else 'جنيه' end;
  first_name := coalesce(nullif(split_part(trim(coalesce(r.student_name, '')), ' ', 1), ''), 'بك');
  course := coalesce(r.course_title, 'الكورس');
  due_txt := case when r.due_date is null then ''
    else format(' من يوم %s %s', extract(day from r.due_date)::int, months[extract(month from r.due_date)::int]) end;

  if r.stage = 0 then
    perform late_notice_send(r.user_id,
      format('تذكير بسداد اشتراكك في %s', course),
      format('أهلًا م. %s 👋 نتمنى تكون مستمتع برحلتك معانا في %s. حابين نفكّرك إن فيه مبلغ %s %s مستحق على اشتراكك%s. لو دفعت خلاص، تجاهل الرسالة دي. ولو محتاج أي مساعدة في طريقة الدفع، كلمنا على واتساب وإحنا معاك.',
        first_name, course, to_char(r.due_amount, 'FM999,999,990'), cur, due_txt));
  elsif r.stage = 1 then
    perform late_notice_send(r.user_id,
      format('تذكير ثاني: اشتراكك في %s', course),
      format('م. %s، لسه مستنيين سداد المبلغ المستحق (%s %s). حسب شروط الاشتراك، اتضافت غرامة تأخير %s %s (5%% من قيمة الاشتراك)، فالمطلوب دلوقتي %s %s. ياريت تكمّل الدفع في أقرب وقت علشان رحلتك تفضل مستمرة.',
        first_name, to_char(r.due_amount, 'FM999,999,990'), cur, to_char(r.fine_1, 'FM999,999,990'), cur,
        to_char(r.due_amount + r.fine_1, 'FM999,999,990'), cur));
  elsif r.stage = 2 then
    perform late_notice_send(r.user_id,
      format('إشعار أخير بخصوص اشتراكك في %s', course),
      format('م. %s، ده آخر تذكير بخصوص المبلغ المستحق على اشتراكك في %s. المطلوب: %s %s (المبلغ المستحق + غرامة التأخير). إحنا حريصين إنك تكمّل رحلتك معانا، فلو فيه أي ظرف كلمنا على واتساب ونشوف حل مع بعض.',
        first_name, course, to_char(r.due_amount + r.fine_1, 'FM999,999,990'), cur));
  else
    -- إيقاف مؤقت: اشتراكات الكورس المرتبطة بالدفعات + المدفوعة من نفس الكورس (غير المجانية).
    with target as (
      select e.id from enrollments e
       where e.status = 'active'
         and (
           e.id in (select enrollment_id from finance_payments where id = any(r.payment_ids) and enrollment_id is not null)
           or (r.course_id is not null and e.user_id = r.user_id and e.course_id = r.course_id
               and lower(coalesce(e.journey_type, '')) in ('fundamental', 'advanced', 'integrated', 'professional'))
         )
    ), upd as (
      update enrollments e set status = 'suspended', updated_at = now()
        from target t where e.id = t.id
      returning e.id
    )
    select coalesce(array_agg(id), '{}') into suspended from upd;

    perform late_notice_send(r.user_id,
      format('رحلتك في %s متوقفة مؤقتًا', course),
      format('م. %s، كنا نتمنى تكمّل معانا من غير ما نوصل للخطوة دي 🤍 وصولك لكورس %s اتوقف مؤقتًا لحد ما تكمّل الدفع. كل تقدّمك ومشاريعك محفوظين ومش هيضيعوا. غرامة التأخير بقت %s %s (10%% من قيمة الاشتراك)، والمطلوب لإعادة التفعيل %s %s. أول ما تدفع، هنرجّعلك الوصول فورًا وتكمّل من مكانك.',
        first_name, course, to_char(r.fine_2, 'FM999,999,990'), cur, to_char(r.due_amount + r.fine_2, 'FM999,999,990'), cur));

    insert into notifications (title, body, type, action_url)
    values ('تم إيقاف وصول طالب لعدم السداد',
            format('تم إيقاف وصول %s لكورس %s مؤقتًا (الإشعار الرابع). المطلوب %s %s.',
                   coalesce(r.student_name, 'طالب'), course, to_char(r.due_amount + r.fine_2, 'FM999,999,990'), cur),
            'announcement', '/admin/reports')
    returning id into nid;
    for admin_id in select id from profiles where role in ('admin', 'super_admin') and is_active loop
      insert into notification_recipients (notification_id, user_id) values (nid, admin_id);
    end loop;

    update finance_late_notices
       set stage = 4, status = 'suspended', next_at = null, last_sent_at = now(),
           suspended_enrollment_ids = suspended, updated_at = now()
     where id = r.id;
    return;
  end if;

  -- الإشعار التالي بعد يومين من آخر إشعار.
  update finance_late_notices
     set stage = r.stage + 1, next_at = now() + interval '2 days',
         last_sent_at = now(), updated_at = now()
   where id = r.id;
end;
$$;

-- لو كل دفعات الرحلة اتسجّلت «مدفوع»: يقفلها ويرجّع الوصول لو كان موقوف. يرجّع true لو اتقفلت.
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
  select bool_and(payment_status = 'paid') into all_paid from finance_payments where id = any(r.payment_ids);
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

-- المشغّل: كل ساعة (pg_cron) وفور التفعيل من لوحة التحكم.
create or replace function public.run_late_payment_notices()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare r record; sent integer := 0;
begin
  for r in
    select id, status, next_at from finance_late_notices
     where status in ('active', 'suspended')
     order by started_at
     limit 200
  loop
    if late_notice_close_if_paid(r.id) then continue; end if;
    if r.status = 'active' and r.next_at is not null and r.next_at <= now() then
      perform late_notice_step(r.id);
      sent := sent + 1;
    end if;
  end loop;
  return sent;
end;
$$;

-- مشاهدة أثناء فترة الإنذار: بعد أول إشعار، المحاضرة الثانية من الكورس تبعت الإشعار التالي فورًا،
-- والمحاضرة الثالثة تبعت الإشعار الرابع وتوقف الكورس مباشرة. المحاضرات المجانية لا تُحسب.
create or replace function public.late_notice_on_play()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare n record; plays integer; needed integer;
begin
  if not exists (
    select 1 from finance_late_notices
     where user_id = new.user_id and status = 'active' and stage between 1 and 3
  ) then
    return new;
  end if;

  begin
    for n in
      select fl.* from finance_late_notices fl
        join lessons l on l.id = new.lesson_id
       where fl.user_id = new.user_id and fl.status = 'active' and fl.stage between 1 and 3
         and fl.course_id = l.course_id
    loop
      if late_notice_close_if_paid(n.id) then continue; end if;

      select count(*) into plays
        from lesson_play_counts pc
        join lessons l2 on l2.id = pc.lesson_id
       where pc.user_id = n.user_id
         and l2.course_id = n.course_id
         and pc.last_played_at > n.last_sent_at
         and not exists (
           select 1 from lesson_journeys lj join journeys j on j.id = lj.journey_id
            where lj.lesson_id = l2.id
              and lower(coalesce(j.journey_type, '')) in ('free','free_session','free-session','free_journey','free-journey')
         );

      needed := case when n.video_escalations = 0 then 2 else 1 end;
      if plays >= needed then
        if n.video_escalations >= 1 then
          -- المحاضرة الثالثة: الإشعار الرابع والإيقاف مباشرة.
          update finance_late_notices set stage = 3, updated_at = now() where id = n.id;
        end if;
        perform late_notice_step(n.id);
        update finance_late_notices
           set video_escalations = video_escalations + 1, updated_at = now()
         where id = n.id;
      end if;
    end loop;
  exception when others then
    -- لا نوقف تشغيل الفيديو أبدًا بسبب خطأ هنا.
    raise warning 'late_notice_on_play: %', sqlerrm;
  end;
  return new;
end;
$$;

drop trigger if exists trg_late_notice_on_play on public.lesson_play_counts;
create trigger trg_late_notice_on_play
  after insert or update of play_count on public.lesson_play_counts
  for each row execute function public.late_notice_on_play();

-- إلغاء الرحلة من لوحة التحكم: يوقف الإشعارات ويرجّع الوصول لو كان موقوف.
create or replace function public.cancel_late_payment_notices(p_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare r record;
begin
  if auth.uid() is not null and not public.is_admin() then
    raise exception 'FORBIDDEN';
  end if;
  select * into r from finance_late_notices where id = p_id and status in ('active', 'suspended');
  if not found then return; end if;
  if cardinality(r.suspended_enrollment_ids) > 0 then
    update enrollments set status = 'active', updated_at = now()
     where id = any(r.suspended_enrollment_ids) and status = 'suspended';
  end if;
  update finance_late_notices
     set status = 'cancelled', next_at = null, closed_at = now(), updated_at = now()
   where id = p_id;
end;
$$;

-- الدوال دي للخادم فقط.
revoke all on function public.late_notice_send(uuid, text, text, text) from public, anon, authenticated;
revoke all on function public.run_late_payment_notices() from public, anon, authenticated;
revoke all on function public.late_notice_step(uuid) from public, anon, authenticated;
revoke all on function public.late_notice_close_if_paid(uuid) from public, anon, authenticated;
revoke all on function public.late_notice_on_play() from public, anon, authenticated;
revoke all on function public.cancel_late_payment_notices(uuid) from public, anon, authenticated;
grant execute on function public.run_late_payment_notices() to service_role;
grant execute on function public.cancel_late_payment_notices(uuid) to service_role;

-- كل ساعة (الدقيقة 23).
select cron.unschedule('late-payment-notices') where exists (select 1 from cron.job where jobname = 'late-payment-notices');
select cron.schedule('late-payment-notices', '23 * * * *', $cron$select public.run_late_payment_notices()$cron$);

-- تحقق
select count(*) as late_notices from public.finance_late_notices;
