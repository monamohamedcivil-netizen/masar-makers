-- نوع حساب جديد «MM Team» (منى 24/12/2026): غير «فريق MM» (حسابات التجربة) وغير المدرب والأدمن.
-- صلاحياته صلاحيات طالب، وبيظهر له بادج MM Team في صفحته.
-- رجوع: alter table public.profiles drop column is_mm_team; (وإرجاع الدالة بدون السطر الجديد)

alter table public.profiles
  add column if not exists is_mm_team boolean not null default false;

-- الطالب ما يقدرش يحوّل نفسه MM Team (نفس حماية role و is_internal).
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
