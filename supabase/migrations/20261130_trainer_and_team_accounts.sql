-- حساب «مدرب» + «فريق MM» + أسعار المدربين
-- آمن لإعادة التشغيل. لا يحذف أي بيانات.
--
-- المدرب  = profiles.role = 'instructor' (القيمة موجودة أصلًا ولا تعطي أي صلاحية إضافية).
-- فريق MM = profiles.is_internal = true (يُستبعد من إحصائيات لوحة التحكم والتقارير).
--
-- خطة الرجوع (لو احتجتِ):
--   alter table public.profiles drop column is_internal;
--   drop table public.trainer_price_overrides;
--   alter table public.price_offer_settings drop column trainer_discount_percent;
--   ثم إعادة دالة guard_profile_student_sensitive_updates بدون سطر is_internal،
--   ودالة web_chat_is_team لنسختها في 20261116_web_chat_followup_team_multi_course.sql،
--   ودالة notify_admins_whatsapp_human_mode بشرط role = 'admin' فقط.

-- 1) عمود فريق MM
alter table public.profiles
  add column if not exists is_internal boolean not null default false;

-- 2) الحسابات الستة المستبعدة حاليًا من الإحصائيات (نفس قائمة lib/admin/internal-accounts.ts)
update public.profiles
set is_internal = true
where lower(trim(email)) in (
  'mona.mohamed.civil@gmail.com',
  'mona_abdallah2013@hotmail.com',
  'mona.abdallah.civil@gmail.com',
  'mobility.makers.civil@gmail.com',
  'mino.moor22@gmail.com',
  'm.f.sherif@gmail.com'
)
and is_internal = false;

-- 3) الطالب لا يستطيع تغيير is_internal لنفسه (role محمي أصلًا)
create or replace function public.guard_profile_student_sensitive_updates()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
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

-- 4) نسبة خصم المدرب العامة (20% افتراضيًا)
alter table public.price_offer_settings
  add column if not exists trainer_discount_percent numeric not null default 20;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'price_offer_settings_trainer_pct_chk'
  ) then
    alter table public.price_offer_settings
      add constraint price_offer_settings_trainer_pct_chk
      check (trainer_discount_percent >= 0 and trainer_discount_percent <= 100);
  end if;
end $$;

-- 5) تعديلات يدوية لأسعار المدربين لكورس/مستوى/عملة بعينه
--    (نسبة خاصة أو سعر ثابت). بدون صف = السعر الأصلي × (100 - النسبة العامة).
create table if not exists public.trainer_price_overrides (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('course', 'oneday')),
  course_id uuid not null,
  variant_id uuid,
  currency_code text not null,
  discount_percent numeric check (discount_percent is null or (discount_percent >= 0 and discount_percent <= 100)),
  price numeric check (price is null or price > 0),
  updated_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists trainer_price_overrides_key
  on public.trainer_price_overrides (
    kind,
    course_id,
    coalesce(variant_id, '00000000-0000-0000-0000-000000000000'::uuid),
    upper(currency_code)
  );

alter table public.trainer_price_overrides enable row level security;

drop policy if exists "admins manage trainer prices" on public.trainer_price_overrides;
create policy "admins manage trainer prices"
  on public.trainer_price_overrides
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- 6) شات المنصة: «فريق MM» = profiles.is_internal (بدل قائمة web_chat_settings.team_emails)
--    نفس الحسابات الستة بعد الخطوة 2، وأي تعديل من جدول الطلاب ينعكس على الشات.
create or replace function public.web_chat_is_team(p_user uuid, p_contact uuid default null)
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $function$
  select exists (
    select 1
      from profiles p
     where p.id in (
             p_user,
             (select c.user_id from web_chat_contacts c where c.id = p_contact)
           )
       and (
             p.role::text in ('admin', 'super_admin')
             or p.is_internal = true
           )
  );
$function$;

-- 7) تنبيه «العميل طلب خدمة العملاء من واتساب» يصل للأدمن والسوبر أدمن
create or replace function public.notify_admins_whatsapp_human_mode()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
DECLARE
  v_notification_id uuid;
  v_course_title text;
  v_body text;
BEGIN
  -- Only notify when entering Human Mode.
  IF NEW.mode IS DISTINCT FROM 'human' THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' AND OLD.mode IS NOT DISTINCT FROM 'human' THEN
    RETURN NEW;
  END IF;

  -- Optional course context.
  IF NEW.current_course_id IS NOT NULL THEN
    SELECT COALESCE(whatsapp_label, title)
      INTO v_course_title
    FROM public.whatsapp_courses
    WHERE id = NEW.current_course_id
    LIMIT 1;
  END IF;

  v_body :=
    'العميل ' || NEW.phone ||
    ' طلب التحدث مع خدمة العملاء عبر WhatsApp.' ||
    CASE
      WHEN v_course_title IS NOT NULL
        THEN ' الكورس الحالي: ' || v_course_title || '.'
      ELSE ''
    END;

  INSERT INTO public.notifications (
    title,
    body,
    type,
    action_url
  )
  VALUES (
    'طلب خدمة عملاء من WhatsApp',
    v_body,
    'admin_whatsapp_human_support',
    '/admin/whatsapp-sales'
  )
  RETURNING id INTO v_notification_id;

  INSERT INTO public.notification_recipients (
    notification_id,
    user_id,
    is_read
  )
  SELECT
    v_notification_id,
    p.id,
    false
  FROM public.profiles p
  WHERE
    p.role in ('admin', 'super_admin')
    AND p.is_active = true;

  RETURN NEW;
END;
$function$;
