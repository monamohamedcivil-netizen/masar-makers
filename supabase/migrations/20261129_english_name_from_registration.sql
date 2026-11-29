-- الاسم الإنجليزي من بيانات التسجيل الأول -> profiles + الطلبات + الشهادات
-- آمن لإعادة التشغيل. لا يحذف شيئًا ولا يستبدل اسمًا إنجليزيًا موجودًا.

-- 1) تعبئة profiles.full_name_en الفاضي من بيانات التسجيل (ثم member_profiles)
update public.profiles p
set full_name_en = coalesce(
  nullif(trim(u.raw_user_meta_data ->> 'full_name_en'), ''),
  nullif(trim(m.english_name), '')
)
from auth.users u
left join public.member_profiles m on m.user_id = u.id
where u.id = p.id
  and coalesce(trim(p.full_name_en), '') = ''
  and coalesce(
        nullif(trim(u.raw_user_meta_data ->> 'full_name_en'), ''),
        nullif(trim(m.english_name), '')
      ) is not null;

-- 2) أي حساب جديد (أو تعديل بيانات التسجيل) يملأ profiles.full_name_en تلقائيًا
create or replace function public.sync_profile_name_en()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_en text;
begin
  v_en := nullif(trim(coalesce(new.raw_user_meta_data ->> 'full_name_en', '')), '');

  if v_en is not null then
    update public.profiles
    set full_name_en = v_en
    where id = new.id
      and coalesce(trim(full_name_en), '') = '';
  end if;

  return new;
end;
$$;

drop trigger if exists zzz_sync_profile_name_en on auth.users;

create trigger zzz_sync_profile_name_en
after insert or update of raw_user_meta_data on auth.users
for each row execute function public.sync_profile_name_en();

-- 3) الطلبات الجديدة تأخذ الاسم الإنجليزي من الحساب ثم بيانات التسجيل
create or replace function public.fill_enrollment_student_snapshot()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_full_name text;
  v_full_name_en text;
  v_email text;
  v_meta_en text;
begin
  select p.full_name, p.full_name_en, p.email
  into v_full_name, v_full_name_en, v_email
  from public.profiles p
  where p.id = new.user_id;

  select nullif(trim(u.raw_user_meta_data ->> 'full_name_en'), '')
  into v_meta_en
  from auth.users u
  where u.id = new.user_id;

  new.student_name := coalesce(new.student_name, v_full_name);
  new.student_name_en := coalesce(
    nullif(trim(new.student_name_en), ''),
    nullif(trim(v_full_name_en), ''),
    v_meta_en
  );
  new.student_email := coalesce(new.student_email, v_email);

  return new;
end;
$$;

-- 4) الطلبات القديمة الفاضية
update public.enrollments e
set student_name_en = p.full_name_en
from public.profiles p
where p.id = e.user_id
  and coalesce(trim(e.student_name_en), '') = ''
  and coalesce(trim(p.full_name_en), '') <> '';

-- 5) الشهادات: الاسم الإنجليزي بدل العربي/الفاضي (لا نغيّر اسمًا إنجليزيًا موجودًا)
update public.certificates c
set student_name_en = p.full_name_en
from public.profiles p
where p.id = c.user_id
  and coalesce(trim(p.full_name_en), '') <> ''
  and (coalesce(trim(c.student_name_en), '') = '' or c.student_name_en ~ '[ء-ي]');

update public.certificates c
set student_name_on_certificate = c.student_name_en
where coalesce(trim(c.student_name_on_certificate), '') = ''
  and coalesce(trim(c.student_name_en), '') <> ''
  and c.student_name_en !~ '[ء-ي]';
