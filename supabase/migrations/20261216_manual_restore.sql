-- =====================================================================
-- إرجاع الكورس الموقوف يدويًا فقط (طلب منى 16/12/2026)
--
-- 1) الإرجاع التلقائي اتشال: لو الطالب موقوف ودفع، إنذاراته بتقف لكن الكورس
--    ما بيرجعش لوحده. (لو لسه ما اتوقفش ودفع، الإنذارات بتتقفل عادي.)
-- 2) دالة admin_restore_course(payment_id): منى تدوس «إرجاع الكورس» في جدول
--    المدفوعات → الكورس يرجع للطالب + إشعار «رجعنا رحلتك» + إيميل.
-- 3) طلب إعادة التفعيل من الطالب بقى رسالة واتساب بس (مفيش طلب في جدول الطلبات).
-- لا يحذف بيانات. رجوع: شغّلي تعريف late_notice_close_if_paid من 20261214_installments.sql.
-- =====================================================================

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

  if r.installment_id is not null then
    select status in ('paid', 'cancelled') into all_paid from finance_installments where id = r.installment_id;
  else
    select bool_and(payment_status = 'paid') into all_paid from finance_payments where id = any(r.payment_ids);
  end if;
  if not coalesce(all_paid, false) then return false; end if;

  -- موقوف: الكورس بيرجع يدوي بس من زر «إرجاع الكورس» في جدول المدفوعات.
  -- الإنذارات واقفة أصلًا بعد الإنذار الرابع (next_at فاضي).
  if r.status = 'suspended' then
    update finance_late_notices set next_at = null, updated_at = now() where id = r.id;
    return false;
  end if;

  update finance_late_notices
     set status = 'paid', next_at = null, closed_at = now(), updated_at = now()
   where id = r.id;
  return true;
end;
$$;
revoke all on function public.late_notice_close_if_paid(uuid) from public, anon, authenticated;

-- زر «إرجاع الكورس» في جدول المدفوعات.
create or replace function public.admin_restore_course(p_payment_id uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  pay record;
  n record;
  restored integer := 0;
  cnt integer;
  course_name text;
  first_name text;
  t text;
  b text;
begin
  select fp.*, coalesce(c.title, fp.course_code, 'الكورس') as course_title,
         coalesce(nullif(trim(pr.full_name), ''), fp.student_name) as full_name
    into pay
    from finance_payments fp
    left join courses c on c.id = fp.course_id
    left join profiles pr on pr.id = fp.user_id
   where fp.id = p_payment_id;
  if not found or pay.user_id is null then
    raise exception 'سجل الدفع غير موجود أو مش مربوط بحساب طالب';
  end if;

  -- إنذارات التأخير الموقوفة لنفس الطالب في نفس الكورس (أو المرتبطة بالدفع ده).
  for n in
    select * from finance_late_notices
     where status = 'suspended'
       and (p_payment_id = any(payment_ids)
            or (user_id = pay.user_id and course_id is not distinct from pay.course_id))
  loop
    update enrollments set status = 'active', updated_at = now()
     where id = any(n.suspended_enrollment_ids) and status in ('suspended', 'pending');
    get diagnostics cnt = row_count;
    restored := restored + cnt;
    update finance_late_notices
       set status = 'paid', next_at = null, closed_at = now(), updated_at = now()
     where id = n.id;
  end loop;

  -- اشتراك الدفع ده نفسه لو موقوف (إيقاف يدوي من غير إنذارات).
  update enrollments set status = 'active', updated_at = now()
   where status = 'suspended' and id = pay.enrollment_id;
  get diagnostics cnt = row_count;
  restored := restored + cnt;

  if restored > 0 then
    course_name := pay.course_title;
    first_name := coalesce(nullif(split_part(trim(coalesce(pay.full_name, '')), ' ', 1), ''), 'بك');
    t := format('رجعنا رحلتك في %s 🎉', course_name);
    b := format('أهلًا م. %s، شكرًا لإتمام الدفع. وصولك لكورس %s رجع تاني، وتقدر تكمّل من مكانك.', first_name, course_name);
    perform late_notice_send(pay.user_id, t, b);
    insert into finance_payment_emails (user_id, kind, title, body) values (pay.user_id, 'restore', t, b);
  end if;

  return restored;
end;
$$;
revoke all on function public.admin_restore_course(uuid) from public, anon, authenticated;
grant execute on function public.admin_restore_course(uuid) to service_role;
