-- =====================================================================
-- إرجاع الكورس تلقائيًا بعد الدفع حتى لو الطالب الموقوف كان بعت «طلب إعادة تفعيل»
-- (الطلب بيحوّل الاشتراك من «موقوف» لـ «قيد المراجعة»، فكان الإرجاع التلقائي بيفوّته).
-- نفس الدالة من 20261214_installments.sql مع تغيير شرط واحد. لا يحذف بيانات.
-- رجوع: شغّلي تعريف الدالة من 20261214_installments.sql تاني.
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

  if r.status = 'suspended' and cardinality(r.suspended_enrollment_ids) > 0 then
    -- «قيد المراجعة» = الطالب داس «طلب إعادة تفعيل» قبل ما يدفع: يرجع برضه.
    update enrollments set status = 'active', updated_at = now()
     where id = any(r.suspended_enrollment_ids) and status in ('suspended', 'pending');
    perform late_notice_send(r.user_id,
      format('رجعنا رحلتك في %s 🎉', coalesce(r.course_title, 'الكورس')),
      format('أهلًا م. %s، شكرًا لإتمام الدفع. وصولك لكورس %s رجع تاني، وتقدر تكمّل من مكانك.',
        coalesce(nullif(split_part(trim(coalesce(r.student_name, '')), ' ', 1), ''), 'بك'),
        coalesce(r.course_title, 'الكورس')));
  end if;
  update finance_late_notices
     set status = 'paid', next_at = null, closed_at = now(), updated_at = now()
   where id = r.id;
  return true;
end;
$$;
revoke all on function public.late_notice_close_if_paid(uuid) from public, anon, authenticated;
