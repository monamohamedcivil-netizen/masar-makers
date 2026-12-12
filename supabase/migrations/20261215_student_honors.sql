-- تكريمات الطلاب (موسم 2026):
--   الذهبي  : بادج الامتنان + شهادة الامتنان + إيميل بإصدار الشهادة
--   البرونزي: بادج التشجيع
-- كل حاجة (البادج، الشهادة، الإشعارات، الإيميلات) تظهر/تتبعت في publish_at = الثلاثاء 15 ديسمبر 2026 الساعة 10 صباحًا بتوقيت السعودية.
-- جدولة Supabase يوم 15 بتصدر الشهادات وتبعت الإشعارات، وتنادي مسار الموقع /api/cron/honors-publish علشان الإيميلات، وبعدها تمسح نفسها.

create table if not exists public.student_honors (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  season text not null default '2026',
  tier text not null check (tier in ('gold', 'bronze')),
  has_certificate boolean not null default false,
  certificate_number text unique,
  verification_code uuid not null unique default gen_random_uuid(),
  publish_at timestamptz not null,
  issued_at timestamptz,
  notified_at timestamptz,
  emailed_at timestamptz,
  email_error text,
  created_at timestamptz not null default now(),
  unique (user_id, season)
);

create index if not exists student_honors_user_idx on public.student_honors (user_id);

alter table public.student_honors enable row level security;

-- الطالب يشوف تكريمه بس بعد موعد النشر، والأدمن يشوف ويعدّل الكل.
drop policy if exists student_honors_select_own on public.student_honors;
create policy student_honors_select_own on public.student_honors
  for select to authenticated
  using ((user_id = auth.uid() and publish_at <= now()) or public.is_admin());

drop policy if exists student_honors_admin_all on public.student_honors;
create policy student_honors_admin_all on public.student_honors
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- القوائم
insert into public.student_honors (user_id, tier, has_certificate, certificate_number, publish_at)
select v.user_id::uuid, v.tier, v.tier = 'gold',
       case when v.tier = 'gold' then 'MM-GRT-2026-' || lpad(v.n::text, 5, '0') end,
       timestamptz '2026-12-15 10:00:00+03'
from (values
  ('462ac627-b4e7-4a12-80f1-032d811e9a23', 'gold', 1),   -- عماد عباس
  ('7749d85e-9c5f-47c2-bb14-f687ca8d184d', 'gold', 2),   -- محمود عبدالحكيم
  ('b0a61c27-e4a0-4202-87c6-50b606e85888', 'gold', 3),   -- طه فتحي عريبي
  ('4e7c19d5-be4e-4493-905e-60102c25bd2a', 'gold', 4),   -- عماد حماد
  ('35c4e7b4-c6a9-44d5-bce2-9038e5855f4f', 'gold', 5),   -- ياسين محمد
  ('b3d48e80-4407-4b4c-8d97-198d2205eefb', 'gold', 6),   -- هبة عبدالله
  ('febdd681-cc90-4965-9c25-f24628d97103', 'gold', 7),   -- محمد شريف
  ('ad181b45-7301-4803-9cea-1a784860aba6', 'gold', 8),   -- عبدالرحمن شريف
  ('3c88da4e-47bc-4093-8a11-e874012745f7', 'gold', 9),   -- إسلام أحمد
  ('d5d65896-09c7-4f5f-8491-bab47271c760', 'gold', 10),  -- سارة أحمد
  ('c5099c30-1b86-4dc6-a204-cb4e251128c2', 'bronze', 0), -- ناصر علي ناصر
  ('99894ca6-f89b-48f1-ae44-752196f49ba2', 'bronze', 0), -- أحمد الهزامي
  ('75d6987b-f60e-45e9-a362-17505e58b5bd', 'bronze', 0), -- سهيل راجح
  ('d70591be-a8bd-4236-82a3-c818ace30b51', 'bronze', 0), -- شوقي سفيان
  ('54db5f90-0a4c-499f-8255-060248461018', 'bronze', 0)  -- مراد صالح
) as v(user_id, tier, n)
on conflict (user_id, season) do nothing;

-- النشر يوم 15: كل 10 دقايق من 10 لـ 12 الضهر بتوقيت السعودية.
--   1) إصدار الشهادات (issued_at)
--   2) إشعار تهنئة على المنصة لكل طالب في القائمتين (بيفتح صفحة الشهادات)
--   3) نداء مسار الموقع لإرسال إيميلات الشهادات للذهبي
-- ولما كل حاجة تخلص (أو يعدي يوم على الموعد) الجدولة بتمسح نفسها.
create or replace function public.honors_publish_tick()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  r record;
  nid uuid;
  first_name text;
begin
  if not exists (select 1 from public.student_honors where publish_at <= now()) then
    return;
  end if;

  if now() > (select max(publish_at) from public.student_honors) + interval '1 day' then
    perform cron.unschedule('honors-publish');
    return;
  end if;

  update public.student_honors
     set issued_at = publish_at
   where has_certificate and issued_at is null and publish_at <= now();

  for r in
    update public.student_honors h
       set notified_at = now()
     where h.publish_at <= now() and h.notified_at is null
    returning h.user_id, h.tier
  loop
    select nullif(split_part(trim(coalesce(p.full_name, '')), ' ', 1), '') into first_name
    from public.profiles p where p.id = r.user_id;

    if r.tier = 'gold' then
      insert into public.notifications (title, body, type, action_url)
      values (
        '🏅 مبروك! بادج الامتنان وشهادة الامتنان',
        'مبروك يا ' || coalesce(first_name, 'بطل') || '! تقديرًا لالتزامك وجهودك المخلصة في رحلتك التعليمية معنا، أضفنا «بادج الامتنان» الذهبي لصفحتك، وأصدرنا لك «شهادة الامتنان». اضغط لعرض شهادتك وتحميلها.',
        'announcement',
        '/dashboard?panel=certificates'
      ) returning id into nid;
    else
      insert into public.notifications (title, body, type, action_url)
      values (
        '🎖️ مبروك! بادج التشجيع',
        'مبروك يا ' || coalesce(first_name, 'بطل') || '! تقديرًا لالتزامك ومواصلتك لرحلتك التعليمية معنا، أضفنا «بادج التشجيع» لصفحتك. إنت قربت جدًا من إتمام رحلات مسار تصميم الطرق، ومستنيينك تكمّل الرحلة.',
        'announcement',
        '/dashboard?panel=certificates'
      ) returning id into nid;
    end if;

    insert into public.notification_recipients (notification_id, user_id) values (nid, r.user_id);
  end loop;

  if exists (
    select 1 from public.student_honors
     where has_certificate and issued_at is not null and emailed_at is null
  ) then
    perform net.http_post(
      url := 'https://masarmakers.com/api/cron/honors-publish',
      headers := '{"Content-Type": "application/json"}'::jsonb,
      body := '{}'::jsonb
    );
  else
    perform cron.unschedule('honors-publish');
  end if;
end;
$$;

revoke all on function public.honors_publish_tick() from public, anon, authenticated;

select cron.unschedule('honors-publish') where exists (select 1 from cron.job where jobname = 'honors-publish');
select cron.schedule('honors-publish', '*/10 7-8 15 12 *', 'select public.honors_publish_tick()');

-- خطة الرجوع: select cron.unschedule('honors-publish'); drop function public.honors_publish_tick(); drop table public.student_honors;
