-- إشعارات الطلاب على الموبايل (منى 31/12/2026).
-- أجهزة الطلاب اللي فعّلت الإشعارات في جدول منفصل عن أجهزة الأدمن (push_subscriptions)،
-- علشان إشعارات الأدمن ما توصلش للطلاب.
-- رجوع: drop trigger trg_push_student_notification on public.notification_recipients;
--       drop function public.push_student_notification(); drop table public.student_push_subscriptions;

create table if not exists public.student_push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now(),
  last_success_at timestamptz
);

create index if not exists student_push_subscriptions_user_idx on public.student_push_subscriptions (user_id);

alter table public.student_push_subscriptions enable row level security;

-- الطالب يشوف ويمسح أجهزته بس. الإضافة بتتم من السيرفر (service role).
drop policy if exists "student push: own select" on public.student_push_subscriptions;
create policy "student push: own select" on public.student_push_subscriptions
  for select to authenticated using (user_id = auth.uid());
drop policy if exists "student push: own delete" on public.student_push_subscriptions;
create policy "student push: own delete" on public.student_push_subscriptions
  for delete to authenticated using (user_id = auth.uid());

-- أي إشعار بيوصل لطالب على المنصة → الموقع يبعته على أجهزته (لو فعّل الإشعارات).
create or replace function public.push_student_notification()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_secret text;
  v_url text;
  v_type text;
begin
  if not exists (select 1 from public.student_push_subscriptions where user_id = new.user_id) then
    return new;
  end if;
  select type into v_type from public.notifications where id = new.notification_id;
  -- إشعارات الأدمن ليها إشعار موبايل خاص بيها.
  if coalesce(v_type, '') like 'admin\_%' then
    return new;
  end if;
  select value into v_secret from public.app_private_settings where key = 'push_webhook_secret';
  select value into v_url from public.app_private_settings where key = 'push_webhook_url';
  if v_secret is null or v_url is null then
    return new;
  end if;
  begin
    perform net.http_post(
      url := replace(v_url, '/api/push/admin-event', '/api/push/student-event'),
      body := jsonb_build_object('user_id', new.user_id, 'notification_id', new.notification_id),
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', v_secret),
      timeout_milliseconds := 5000
    );
  exception when others then
    null;
  end;
  return new;
end;
$$;

revoke all on function public.push_student_notification() from public, anon, authenticated;

drop trigger if exists trg_push_student_notification on public.notification_recipients;
create trigger trg_push_student_notification
  after insert on public.notification_recipients
  for each row execute function public.push_student_notification();
