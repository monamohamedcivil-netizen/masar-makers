-- تذكيرات «أكمل اشتراكك» يوميًا الساعة 10 الصبح بتوقيت السعودية (07:00 UTC) — منى 25/12/2026.
-- + تذكير لمرة واحدة يوم 26/12/2026 لكل اللي طلبوا اشتراك قبل كده (حتى المرفوضين).
-- رجوع: select cron.unschedule('enrollment-reminders'); delete from public.app_private_settings where key = 'enrollment_reminder_blast_on';

create or replace function public.enrollment_reminders_tick()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  -- الموقع بيقرر مين مستحق النهارده (تذكيرات عادية أو التذكير لمرة واحدة).
  perform net.http_post(
    url := 'https://masarmakers.com/api/cron/enrollment-reminders',
    headers := '{"Content-Type": "application/json"}'::jsonb,
    body := '{}'::jsonb,
    timeout_milliseconds := 120000
  );
end;
$$;

revoke all on function public.enrollment_reminders_tick() from public, anon, authenticated;

insert into public.app_private_settings (key, value, updated_at)
values ('enrollment_reminder_blast_on', '2026-12-26', now())
on conflict (key) do update set value = excluded.value, updated_at = now();

select cron.schedule('enrollment-reminders', '0 7 * * *', 'select public.enrollment_reminders_tick()');
