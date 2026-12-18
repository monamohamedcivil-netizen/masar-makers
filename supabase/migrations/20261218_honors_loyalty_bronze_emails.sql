-- تكريمات يوم الأحد 20 ديسمبر 2026:
--   1) أسماء البادجات: «البادج الذهبي» و«البادج البرونزي» (في الإشعارات).
--   2) إيميل للقائمة البرونزية كمان (مش إشعار بس).
--   3) تكريم لطالب لسه ما عملش حساب (بالإيميل): الإيميل بيتبعت يوم النشر،
--      ولما يسجل على المنصة بنفس الإيميل التكريم بيتربط بحسابه ويوصله البادج والإشعار.
--   4) «شهادة الوفاء والامتنان» (kind = loyalty): صورة جاهزة بالاسم، من غير بادج، إشعار + إيميل،
--      وبتظهر أول شهادة عند الطالب. أول واحدة: عماد عباس مهدي العلي، الساعة 10:10 (بعد الامتنان بعشر دقايق).
--
-- الرجوع: الأعمدة الجديدة اختيارية والكود القديم بيتجاهلها؛ لإلغاء شهادة الوفاء امسحي صفها من student_honors قبل النشر.

alter table public.student_honors add column if not exists kind text not null default 'gratitude';
alter table public.student_honors drop constraint if exists student_honors_kind_check;
alter table public.student_honors add constraint student_honors_kind_check check (kind in ('gratitude', 'loyalty'));

alter table public.student_honors add column if not exists image_path text;
alter table public.student_honors add column if not exists email text;
alter table public.student_honors alter column user_id drop not null;
alter table public.student_honors drop constraint if exists student_honors_owner_check;
alter table public.student_honors add constraint student_honors_owner_check check (user_id is not null or email is not null);

create index if not exists student_honors_email_idx on public.student_honors (lower(email)) where user_id is null;

-- ===================== إشعار تكريم واحد (بيستخدمه النشر وربط الحساب) =====================
create or replace function public.honors_notify(p_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  h record;
  nid uuid;
  first_name text;
  t text;
  b text;
begin
  select * into h from public.student_honors where id = p_id;
  if h.id is null or h.user_id is null or h.notified_at is not null or h.publish_at > now() then
    return;
  end if;

  select nullif(split_part(trim(coalesce(p.full_name, '')), ' ', 1), '') into first_name
    from public.profiles p where p.id = h.user_id;
  first_name := coalesce(first_name, 'بطل');

  if h.kind = 'loyalty' then
    t := '💛 شهادة الوفاء والامتنان';
    b := 'شكرًا لك يا ' || first_name || ' على رحلتك المتميزة مع صناع المسار، ونقدّر التزامك ودعمك المستمر لنجاحنا معًا. أصدرنا لك «شهادة الوفاء والامتنان». اضغط لعرض شهادتك وتحميلها.';
  elsif h.tier = 'gold' then
    t := '🏅 مبروك! البادج الذهبي وشهادة الامتنان';
    b := 'مبروك يا ' || first_name || '! تقديرًا لالتزامك وجهودك المخلصة في رحلتك التعليمية معنا، أضفنا «البادج الذهبي» لصفحتك، وأصدرنا لك «شهادة الامتنان». اضغط لعرض شهادتك وتحميلها.';
  else
    t := '🎖️ مبروك! البادج البرونزي';
    b := 'مبروك يا ' || first_name || '! تقديرًا لالتزامك ومواصلتك لرحلتك التعليمية معنا، أضفنا «البادج البرونزي» لصفحتك. إنت قربت جدًا من إتمام رحلات مسار تصميم الطرق، ومستنيينك تكمّل الرحلة.';
  end if;

  insert into public.notifications (title, body, type, action_url)
  values (t, b, 'announcement', '/dashboard?panel=certificates')
  returning id into nid;
  insert into public.notification_recipients (notification_id, user_id) values (nid, h.user_id);
  update public.student_honors set notified_at = now() where id = h.id;
end;
$$;

revoke all on function public.honors_notify(uuid) from public, anon, authenticated;

-- ===================== النشر (كل 10 دقايق يوم النشر) =====================
create or replace function public.honors_publish_tick()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  r record;
begin
  if not exists (select 1 from public.student_honors where publish_at <= now()) then
    return;
  end if;

  -- أمان: بعد يوم من آخر موعد نشر (من غير التكريمات المؤجلة 2099) الجدولة بتمسح نفسها.
  if now() > (select max(publish_at) from public.student_honors where publish_at < timestamptz '2090-01-01') + interval '1 day' then
    perform cron.unschedule('honors-publish');
    return;
  end if;

  update public.student_honors
     set issued_at = publish_at
   where has_certificate and issued_at is null and publish_at <= now();

  -- الإشعارات بالترتيب: الامتنان/البادجات الأول وبعدها الوفاء.
  for r in
    select id from public.student_honors
     where publish_at <= now() and notified_at is null and user_id is not null
     order by publish_at, (kind = 'loyalty'), tier desc
  loop
    perform public.honors_notify(r.id);
  end loop;

  -- الإيميلات: الشهادات الصادرة + البرونزي (حتى اللي لسه ما عملش حساب).
  if exists (
    select 1 from public.student_honors
     where emailed_at is null and publish_at <= now()
       and (issued_at is not null or not has_certificate)
  ) then
    perform net.http_post(
      url := 'https://masarmakers.com/api/cron/honors-publish',
      headers := '{"Content-Type": "application/json"}'::jsonb,
      body := '{}'::jsonb
    );
  elsif not exists (
    select 1 from public.student_honors
     where publish_at > now() and publish_at < timestamptz '2090-01-01'
  ) then
    perform cron.unschedule('honors-publish');
  end if;
end;
$$;

-- ===================== ربط التكريم بالحساب لما الطالب يسجل بنفس الإيميل =====================
create or replace function public.honors_link_by_email()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  r record;
begin
  if new.email is null or trim(new.email) = '' then
    return new;
  end if;

  begin
    for r in
      update public.student_honors h
         set user_id = new.id
       where h.user_id is null
         and lower(h.email) = lower(trim(new.email))
         and not exists (
           select 1 from public.student_honors o where o.user_id = new.id and o.season = h.season
         )
      returning h.id
    loop
      perform public.honors_notify(r.id);
    end loop;
  exception when others then
    -- التسجيل نفسه ما يتأثرش أبدًا لو حصلت مشكلة في الربط.
    raise warning 'honors_link_by_email: %', sqlerrm;
  end;

  return new;
end;
$$;

drop trigger if exists trg_honors_link_by_email on public.profiles;
create trigger trg_honors_link_by_email
  after insert or update of email on public.profiles
  for each row execute function public.honors_link_by_email();

-- ===================== القوائم =====================
-- زكريا البكوري (لسه ما عملش حساب): البادج البرونزي + إيميل يوم الأحد.
insert into public.student_honors (user_id, email, season, tier, has_certificate, publish_at)
select null, 'zakariabakoure@gmail.com', '2026', 'bronze', false, timestamptz '2026-12-20 10:00:00+03'
where not exists (
  select 1 from public.student_honors where lower(email) = 'zakariabakoure@gmail.com' and season = '2026'
)
and not exists (
  select 1 from public.student_honors h join public.profiles p on p.id = h.user_id
   where lower(p.email) = 'zakariabakoure@gmail.com' and h.season = '2026'
);

-- لو زكريا سجّل قبل ما الكود ده يشتغل: نربطه بحسابه على طول.
update public.student_honors h
   set user_id = p.id
  from public.profiles p
 where h.user_id is null and lower(h.email) = lower(p.email);

-- عماد عباس مهدي العلي: شهادة الوفاء والامتنان (الصورة الجاهزة)، الساعة 10:10 بعد شهادة الامتنان.
insert into public.student_honors (user_id, season, kind, tier, has_certificate, certificate_number, publish_at, image_path)
values (
  '462ac627-b4e7-4a12-80f1-032d811e9a23', '2026-loyalty', 'loyalty', 'gold', true, 'MM-LOY-2026-00001',
  timestamptz '2026-12-20 10:10:00+03', '/certificates/honors/loyalty-79da16b8e850d1d9.webp'
)
on conflict (user_id, season) do nothing;

-- التأكد إن جدولة يوم الأحد موجودة (10:00 لـ 11:50 بتوقيت السعودية).
do $$
begin
  if not exists (select 1 from cron.job where jobname = 'honors-publish') then
    perform cron.schedule('honors-publish', '*/10 7-8 20 12 *', 'select public.honors_publish_tick()');
  end if;
end;
$$;
