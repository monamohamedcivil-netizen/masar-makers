-- مستويات الاحتراف (منى 31/12/2026):
-- 1) profiles.masar_level: مستوى الطالب الحالي (Explorer / Professional / Expert / Mentor). بيتحدّث من غير أي جدولة
--    كل ما مستوى الطالب يتحسب أصلًا (صفحة الطالب، جدول الطلاب في لوحة التحكم، رسالة السنة الجديدة).
-- 2) profiles.masar_level_congratulated: آخر مستوى اتبعتت عليه تهنئة، علشان التهنئة ما تتكررش.
--    الحسابات الحالية بتفضل فاضية لحد رسالة السنة الجديدة (1/1/2027 الساعة 10 الصبح بتوقيت السعودية)،
--    والحسابات الجديدة بتبدأ بـ Explorer.
-- 3) تحقق شهري يوم 1 من كل شهر الساعة 10 الصبح بتوقيت السعودية: أي طالب اترقّى ولسه ما وصلتوش التهنئة تتبعت له.
--    ويوم 1/1/2027 بس: رسالة السنة الجديدة لكل طالب بمستواه وتشجيع للمستوى اللي بعده.
--
-- رجوع:
--   select cron.unschedule('levels-monthly');
--   drop function if exists public.levels_monthly_tick();
--   delete from public.app_private_settings where key = 'levels_new_year_on';
--   alter table public.profiles drop column if exists masar_level, drop column if exists masar_level_congratulated;
--   (وإرجاع guard_profile_student_sensitive_updates بدون السطرين الجداد)

alter table public.profiles
  add column if not exists masar_level text,
  add column if not exists masar_level_congratulated text;

-- الافتراضي بعد الإضافة: الصفوف الحالية تفضل null، والحسابات الجديدة تبدأ Explorer.
alter table public.profiles
  alter column masar_level_congratulated set default 'Explorer';

-- الطالب ما يقدرش يغيّر مستواه ولا آخر تهنئة (نفس حماية role و is_mm_team).
CREATE OR REPLACE FUNCTION public.guard_profile_student_sensitive_updates()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if auth.uid() is null or public.current_actor_is_admin() then
    return new;
  end if;

  if old.id = auth.uid() then
    if new.id is distinct from old.id
       or new.email is distinct from old.email
       or new.role is distinct from old.role
       or new.is_active is distinct from old.is_active
       or new.is_internal is distinct from old.is_internal
       or new.is_mm_team is distinct from old.is_mm_team
       or new.masar_level is distinct from old.masar_level
       or new.masar_level_congratulated is distinct from old.masar_level_congratulated
       or new.created_at is distinct from old.created_at
       or new.redeemed_rewards is distinct from old.redeemed_rewards
       or new.last_reward_course_id is distinct from old.last_reward_course_id
       or new.last_reward_course_title is distinct from old.last_reward_course_title
       or new.last_reward_redeemed_at is distinct from old.last_reward_redeemed_at
    then
      raise exception 'PROFILE_PROTECTED_FIELD';
    end if;
  end if;

  return new;
end;
$function$;

-- التحقق الشهري: الموقع بيحسب مستوى كل طالب ويبعت التهنئات الناقصة (ورسالة السنة الجديدة يوم 1/1/2027 بس).
create or replace function public.levels_monthly_tick()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  perform net.http_post(
    url := 'https://masarmakers.com/api/cron/levels-monthly',
    headers := '{"Content-Type": "application/json"}'::jsonb,
    body := '{}'::jsonb,
    timeout_milliseconds := 280000
  );
end;
$$;

revoke all on function public.levels_monthly_tick() from public, anon, authenticated;

insert into public.app_private_settings (key, value, updated_at)
values ('levels_new_year_on', '2027-01-01', now())
on conflict (key) do update set value = excluded.value, updated_at = now();

-- يوم 1 من كل شهر الساعة 07:00 UTC = 10 الصبح بتوقيت السعودية.
select cron.schedule('levels-monthly', '0 7 1 * *', 'select public.levels_monthly_tick()');
