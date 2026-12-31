-- إصلاح: الطالب مش قادر يحفظ تعديل اسمه (العربي أو الإنجليزي) أو إيميله في بياناته (منى 31/12/2026).
-- السبب: لما الاسم بيتغير، trg_sync_profile_data_to_enrollments بيحدّث الاسم المحفوظ في اشتراكات الطالب
-- (student_name / student_name_en / student_email)، وحماية الاشتراكات guard_student_enrollment_writes
-- بترفض أي تعديل من الطالب على اشتراكاته → INVALID_STUDENT_ENROLLMENT_UPDATE والحفظ كله بيتلغي.
-- الإصلاح: دالة المزامنة بتعلّم إنها تحديث داخلي (زي app.internal_progress_refresh الموجود)، والحماية بتسمح
-- في الحالة دي بتغيير الاسم والإيميل المحفوظين بس. أي عمود تاني يتغير → مرفوض زي الأول.
--
-- رجوع: إرجاع الدالتين لتعريفهم السابق (من غير app.internal_profile_sync).

create or replace function public.sync_profile_data_to_enrollments()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  perform set_config('app.internal_profile_sync', 'on', true);

  update public.enrollments
  set
    student_name = new.full_name,
    student_name_en = new.full_name_en,
    student_email = new.email,
    updated_at = now()
  where user_id = new.id
    and (
      student_name is distinct from new.full_name
      or student_name_en is distinct from new.full_name_en
      or student_email is distinct from new.email
    );

  perform set_config('app.internal_profile_sync', '', true);
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.guard_student_enrollment_writes()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_internal_progress_refresh boolean :=
    coalesce(current_setting('app.internal_progress_refresh', true), '') = 'on';
  v_internal_profile_sync boolean :=
    coalesce(current_setting('app.internal_profile_sync', true), '') = 'on';
BEGIN
  IF auth.uid() IS NULL OR public.current_actor_is_admin() THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.user_id IS DISTINCT FROM auth.uid() THEN
      RAISE EXCEPTION 'ENROLLMENT_USER_MISMATCH';
    END IF;

    IF NEW.status = 'pending'::public.enrollment_status THEN
      RETURN NEW;
    END IF;

    IF NEW.status = 'active'::public.enrollment_status
       AND lower(coalesce(NEW.journey_type, '')) IN
         ('free','free_session','free-session','free_journey','free-journey')
       AND public.is_valid_student_free_enrollment(NEW.course_id, NEW.action_key)
    THEN
      RETURN NEW;
    END IF;

    RAISE EXCEPTION 'INVALID_STUDENT_ENROLLMENT_INSERT';
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF OLD.user_id IS DISTINCT FROM auth.uid()
       OR NEW.user_id IS DISTINCT FROM OLD.user_id
    THEN
      RAISE EXCEPTION 'ENROLLMENT_USER_MISMATCH';
    END IF;

    /* Trusted internal refresh: only calculated progress fields may change. */
    IF v_internal_progress_refresh THEN
      IF (
        to_jsonb(NEW)
          - 'total_lessons'
          - 'completed_lessons'
          - 'real_progress_percent'
          - 'real_split_progress'
          - 'progress_percent'
          - 'updated_at'
      ) IS DISTINCT FROM (
        to_jsonb(OLD)
          - 'total_lessons'
          - 'completed_lessons'
          - 'real_progress_percent'
          - 'real_split_progress'
          - 'progress_percent'
          - 'updated_at'
      ) THEN
        RAISE EXCEPTION 'INTERNAL_PROGRESS_REFRESH_PROTECTED_FIELD';
      END IF;

      RETURN NEW;
    END IF;

    /* Trusted internal profile sync: only the student name/email snapshot may change. */
    IF v_internal_profile_sync THEN
      IF (
        to_jsonb(NEW) - 'student_name' - 'student_name_en' - 'student_email' - 'updated_at'
      ) IS DISTINCT FROM (
        to_jsonb(OLD) - 'student_name' - 'student_name_en' - 'student_email' - 'updated_at'
      ) THEN
        RAISE EXCEPTION 'INTERNAL_PROFILE_SYNC_PROTECTED_FIELD';
      END IF;

      RETURN NEW;
    END IF;

    /* Keep the existing student resubmission workflow unchanged. */
    IF OLD.status IN (
         'rejected'::public.enrollment_status,
         'cancelled'::public.enrollment_status,
         'suspended'::public.enrollment_status
       )
       AND NEW.status = 'pending'::public.enrollment_status
    THEN
      IF (
        to_jsonb(NEW)
          - 'journey_type'
          - 'journey_title'
          - 'course_title'
          - 'station_id'
          - 'station_slug'
          - 'station_title'
          - 'action_title'
          - 'status'
          - 'updated_at'
      ) IS DISTINCT FROM (
        to_jsonb(OLD)
          - 'journey_type'
          - 'journey_title'
          - 'course_title'
          - 'station_id'
          - 'station_slug'
          - 'station_title'
          - 'action_title'
          - 'status'
          - 'updated_at'
      ) THEN
        RAISE EXCEPTION 'ENROLLMENT_RESUBMIT_PROTECTED_FIELD';
      END IF;

      RETURN NEW;
    END IF;

    RAISE EXCEPTION 'INVALID_STUDENT_ENROLLMENT_UPDATE';
  END IF;

  RETURN NEW;
END;
$function$;
