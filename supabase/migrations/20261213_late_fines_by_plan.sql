-- غرامات التأخير حسب نظام الدفع (قرار منى 12/12/2026):
--   أقساط      : 5% / 10% / 20% من قيمة القسط المتأخر، والإشعار الرابع 20% من القسط (من غير إلغاء الخصم).
--   دفعة واحدة : 5% / 10% من سعر الاشتراك، والرابع الأكبر بين إلغاء الخصم الترويجي و20% من سعر الاشتراك.
-- مبالغ الغرامة نفسها (fine_1..3) بتتحسب في لوحة التحكم وقت تفعيل الإشعارات حسب النظام.
-- آمن لإعادة التشغيل. لا يحذف بيانات.

alter table public.finance_late_notices
  add column if not exists plan text not null default 'single';

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'finance_late_notices_plan_check') then
    alter table public.finance_late_notices
      add constraint finance_late_notices_plan_check check (plan in ('single', 'installments'));
  end if;
end $$;

create or replace function public.late_notice_step(p_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  r record;
  cur text;
  first_name text;
  course text;
  due_txt text;
  promo_txt text;
  months text[] := array['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
  suspended uuid[];
  admin_id uuid;
  nid uuid;
  fmt text := 'FM999,999,990';
  required numeric;
  use_promo boolean;
  base_txt text;
begin
  select * into r from finance_late_notices where id = p_id and status = 'active' for update;
  if not found or r.stage >= 4 then return; end if;

  cur := case upper(r.currency) when 'SAR' then 'ريال' when 'USD' then 'دولار' else 'جنيه' end;
  first_name := coalesce(nullif(split_part(trim(coalesce(r.student_name, '')), ' ', 1), ''), 'بك');
  course := coalesce(r.course_title, 'الكورس');
  due_txt := case when r.due_date is null then ''
    else format(' من يوم %s %s', extract(day from r.due_date)::int, months[extract(month from r.due_date)::int]) end;
  -- نظام الأقساط: الغرامة من القسط المتأخر، والرابع 20% من القسط (من غير إلغاء الخصم).
  -- دفعة واحدة: الغرامة من سعر الاشتراك، والرابع الأكبر بين إلغاء الخصم الترويجي و20%.
  base_txt := case when r.plan = 'installments' then 'من قيمة القسط المتأخر' else 'من سعر الاشتراك' end;
  use_promo := r.plan <> 'installments' and r.promo_value > 0 and r.promo_value >= r.fine_3;
  promo_txt := case when coalesce(r.promo_label, '') <> '' then format('خصم «%s»', r.promo_label) else 'خصم العرض الترويجي' end;

  if r.stage = 0 then
    perform late_notice_send(r.user_id,
      format('تذكير بسداد اشتراكك في %s', course),
      replace(format('أهلًا م. %s 👋 نتمنى تكون مستمتع برحلتك معانا في %s. حابين نفكّرك إن فيه مبلغ %s %s مستحق على اشتراكك%s. بادر بالسداد قبل تطبيق غرامة 5%% من سعر الاشتراك (%s %s) مع التنبيه التالي. لو دفعت خلاص، تجاهل الرسالة دي. ولو محتاج أي مساعدة في طريقة الدفع، كلمنا على واتساب وإحنا معاك.',
        first_name, course, to_char(r.due_amount, fmt), cur, due_txt, to_char(r.fine_1, fmt), cur), 'من سعر الاشتراك', base_txt));

  elsif r.stage = 1 then
    perform late_notice_send(r.user_id,
      format('تذكير ثاني: اشتراكك في %s', course),
      replace(format('م. %s، لسه مستنيين سداد المبلغ المستحق (%s %s). حسب شروط الاشتراك، اتضافت غرامة تأخير %s %s (5%% من سعر الاشتراك)، فالمطلوب دلوقتي %s %s. بادر بالسداد قبل تطبيق غرامة 10%% من سعر الاشتراك (%s %s) مع التنبيه التالي.',
        first_name, to_char(r.due_amount, fmt), cur, to_char(r.fine_1, fmt), cur,
        to_char(r.due_amount + r.fine_1, fmt), cur, to_char(r.fine_2, fmt), cur), 'من سعر الاشتراك', base_txt));

  elsif r.stage = 2 then
    perform late_notice_send(r.user_id,
      format('إشعار أخير بخصوص اشتراكك في %s', course),
      replace(format('م. %s، ده آخر تذكير بخصوص المبلغ المستحق على اشتراكك في %s. حسب شروط الاشتراك، غرامة التأخير بقت %s %s (10%% من سعر الاشتراك)، فالمطلوب دلوقتي %s %s. %s إحنا حريصين إنك تكمّل رحلتك معانا، فلو فيه أي ظرف كلمنا على واتساب ونشوف حل مع بعض.',
        first_name, course, to_char(r.fine_2, fmt), cur, to_char(r.due_amount + r.fine_2, fmt), cur,
        case when use_promo
          then format('بادر بالسداد قبل إلغاء قيمة %s اللي اشتركت بيه (%s %s) مع التنبيه التالي، ورجوع سعر الاشتراك لسعره الأصلي %s %s.', promo_txt, to_char(r.promo_value, fmt), cur, to_char(r.list_value, fmt), cur)
          else format('بادر بالسداد قبل تطبيق غرامة 20%% من سعر الاشتراك (%s %s) مع التنبيه التالي.', to_char(r.fine_3, fmt), cur)
        end), 'من سعر الاشتراك', base_txt));

  else
    -- إيقاف مؤقت: اشتراكات الكورس المرتبطة بالدفعات + المدفوعة من نفس الكورس (غير المجانية).
    with target as (
      select e.id from enrollments e
       where e.status = 'active'
         and (
           e.id in (select enrollment_id from finance_payments where id = any(r.payment_ids) and enrollment_id is not null)
           or (r.course_id is not null and e.user_id = r.user_id and e.course_id = r.course_id
               and lower(coalesce(e.journey_type, '')) in ('fundamental', 'advanced', 'integrated', 'professional'))
         )
    ), upd as (
      update enrollments e set status = 'suspended', updated_at = now()
        from target t where e.id = t.id
      returning e.id
    )
    select coalesce(array_agg(id), '{}') into suspended from upd;

    if use_promo then
      -- إلغاء الخصم: السعر يرجع للسعر الأصلي في جدول المدفوعات واشتراك الطالب.
      update finance_payments
         set amount_total = list_price, offer_label = null, offer_id = null,
             notes = coalesce(notes || E'\n', '') ||
                     format('أُزيل %s لعدم السداد (الإشعار الرابع %s): السعر %s بدل %s.',
                            promo_txt, to_char(now() at time zone 'Asia/Riyadh', 'DD/MM/YYYY'),
                            to_char(list_price, fmt), to_char(amount_total, fmt)),
             updated_at = now()
       where id = any(r.payment_ids) and list_price is not null and list_price > coalesce(amount_total, 0);
      update enrollments e
         set subscription_price = fp.list_price, offer_label = null, updated_at = now()
        from finance_payments fp
       where fp.id = any(r.payment_ids) and fp.enrollment_id = e.id and fp.list_price is not null;

      required := r.due_amount + r.promo_value;
      perform late_notice_send(r.user_id,
        format('رحلتك في %s متوقفة مؤقتًا', course),
        format('م. %s، كنا نتمنى تكمّل معانا من غير ما نوصل للخطوة دي 🤍 وصولك لكورس %s اتوقف مؤقتًا لحد ما تكمّل الدفع. كل تقدّمك ومشاريعك محفوظين ومش هيضيعوا. حسب شروط الاشتراك، تم إلغاء %s لعدم السداد في الموعد، فرجع سعر الاشتراك لسعره الأصلي %s %s، والمبلغ المستحق لإعادة التفعيل %s %s. أول ما تدفع، هنرجّعلك الوصول فورًا وتكمّل من مكانك.',
          first_name, course, promo_txt, to_char(r.list_value, fmt), cur, to_char(required, fmt), cur));
    else
      required := r.due_amount + r.fine_3;
      perform late_notice_send(r.user_id,
        format('رحلتك في %s متوقفة مؤقتًا', course),
        replace(format('م. %s، كنا نتمنى تكمّل معانا من غير ما نوصل للخطوة دي 🤍 وصولك لكورس %s اتوقف مؤقتًا لحد ما تكمّل الدفع. كل تقدّمك ومشاريعك محفوظين ومش هيضيعوا. غرامة التأخير بقت %s %s (20%% من سعر الاشتراك)، والمطلوب لإعادة التفعيل %s %s. أول ما تدفع، هنرجّعلك الوصول فورًا وتكمّل من مكانك.',
          first_name, course, to_char(r.fine_3, fmt), cur, to_char(required, fmt), cur), 'من سعر الاشتراك', base_txt));
    end if;

    insert into notifications (title, body, type, action_url)
    values ('تم إيقاف وصول طالب لعدم السداد',
            format('تم إيقاف وصول %s لكورس %s مؤقتًا (الإشعار الرابع)%s. المطلوب %s %s.',
                   coalesce(r.student_name, 'طالب'), course,
                   case when use_promo then ' وإلغاء ' || promo_txt else ' وغرامة 20%' end,
                   to_char(required, fmt), cur),
            'announcement', '/admin/reports')
    returning id into nid;
    for admin_id in select id from profiles where role in ('admin', 'super_admin') and is_active loop
      insert into notification_recipients (notification_id, user_id) values (nid, admin_id);
    end loop;

    update finance_late_notices
       set stage = 4, status = 'suspended', next_at = null, last_sent_at = now(),
           suspended_enrollment_ids = suspended, updated_at = now()
     where id = r.id;
    return;
  end if;

  update finance_late_notices
     set stage = r.stage + 1, next_at = now() + interval '2 days',
         last_sent_at = now(), updated_at = now()
   where id = r.id;
end;
$$;

revoke all on function public.late_notice_step(uuid) from public, anon, authenticated;

-- عماد حماد (CSD أساسيات) ماشي بنظام الأقساط: القسط 2,150 → غرامات 100 / 200 / 400.
update public.finance_late_notices
   set plan = 'installments', fine_1 = 100, fine_2 = 200, fine_3 = 400, updated_at = now()
 where id = '562d3334-e0ee-486e-9a85-77ba2afec9b1' and status = 'active';


-- تحقق
select student_name, plan, stage, due_amount, fine_1, fine_2, fine_3, promo_value
  from public.finance_late_notices where status = 'active';
