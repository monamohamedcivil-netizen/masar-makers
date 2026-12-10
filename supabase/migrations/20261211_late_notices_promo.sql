-- إشعارات التأخير: تعديل الغرامات (قرار منى 11/12/2026) — آمن لإعادة التشغيل، لا يحذف بيانات.
-- 2) تذكير ثاني + غرامة 5%
-- 3) إشعار أخير + غرامة 10% + تنبيه: مع الإشعار الجاي يُلغى خصم العرض الترويجي (أو تصبح الغرامة 20% لو مفيش خصم)
-- 4) إيقاف مؤقت + إلغاء خصم العرض الترويجي إن وُجد (يرجع السعر الأصلي في جدول المدفوعات)، أو غرامة 20%

alter table public.finance_late_notices add column if not exists fine_3 numeric not null default 0;
alter table public.finance_late_notices add column if not exists list_value numeric;
alter table public.finance_late_notices add column if not exists promo_value numeric not null default 0;
alter table public.finance_late_notices add column if not exists promo_label text;

-- تحديث الرحلات الشغالة: fine_2 = 10%، fine_3 = 20%، والسعر الأصلي والخصم من دفعات الطالب.
with agg as (
  select n.id,
         sum(coalesce(fp.list_price, fp.amount_total, 0)) as list_sum,
         max(fp.offer_label) filter (where fp.offer_label is not null) as label
    from public.finance_late_notices n
    join public.finance_payments fp on fp.id = any(n.payment_ids)
   where n.status in ('active', 'suspended')
   group by n.id
)
update public.finance_late_notices n
   set fine_2 = round(n.subscription_value * 0.10 / case when upper(n.currency) = 'EGP' then 100 else 10 end)
                * case when upper(n.currency) = 'EGP' then 100 else 10 end,
       fine_3 = round(n.subscription_value * 0.20 / case when upper(n.currency) = 'EGP' then 100 else 10 end)
                * case when upper(n.currency) = 'EGP' then 100 else 10 end,
       list_value = agg.list_sum,
       promo_value = greatest(0, agg.list_sum - n.subscription_value),
       promo_label = agg.label,
       updated_at = now()
  from agg
 where agg.id = n.id and n.status = 'active';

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
begin
  select * into r from finance_late_notices where id = p_id and status = 'active' for update;
  if not found or r.stage >= 4 then return; end if;

  cur := case upper(r.currency) when 'SAR' then 'ريال' when 'USD' then 'دولار' else 'جنيه' end;
  first_name := coalesce(nullif(split_part(trim(coalesce(r.student_name, '')), ' ', 1), ''), 'بك');
  course := coalesce(r.course_title, 'الكورس');
  due_txt := case when r.due_date is null then ''
    else format(' من يوم %s %s', extract(day from r.due_date)::int, months[extract(month from r.due_date)::int]) end;
  promo_txt := case when coalesce(r.promo_label, '') <> '' then format('خصم «%s»', r.promo_label) else 'خصم العرض الترويجي' end;

  if r.stage = 0 then
    perform late_notice_send(r.user_id,
      format('تذكير بسداد اشتراكك في %s', course),
      format('أهلًا م. %s 👋 نتمنى تكون مستمتع برحلتك معانا في %s. حابين نفكّرك إن فيه مبلغ %s %s مستحق على اشتراكك%s. بادر بالسداد قبل تطبيق غرامة 5%% من سعر الاشتراك (%s %s) مع التنبيه التالي. لو دفعت خلاص، تجاهل الرسالة دي. ولو محتاج أي مساعدة في طريقة الدفع، كلمنا على واتساب وإحنا معاك.',
        first_name, course, to_char(r.due_amount, fmt), cur, due_txt, to_char(r.fine_1, fmt), cur));

  elsif r.stage = 1 then
    perform late_notice_send(r.user_id,
      format('تذكير ثاني: اشتراكك في %s', course),
      format('م. %s، لسه مستنيين سداد المبلغ المستحق (%s %s). حسب شروط الاشتراك، اتضافت غرامة تأخير %s %s (5%% من سعر الاشتراك)، فالمطلوب دلوقتي %s %s. بادر بالسداد قبل تطبيق غرامة 10%% من سعر الاشتراك (%s %s) مع التنبيه التالي.',
        first_name, to_char(r.due_amount, fmt), cur, to_char(r.fine_1, fmt), cur,
        to_char(r.due_amount + r.fine_1, fmt), cur, to_char(r.fine_2, fmt), cur));

  elsif r.stage = 2 then
    perform late_notice_send(r.user_id,
      format('إشعار أخير بخصوص اشتراكك في %s', course),
      format('م. %s، ده آخر تذكير بخصوص المبلغ المستحق على اشتراكك في %s. حسب شروط الاشتراك، غرامة التأخير بقت %s %s (10%% من سعر الاشتراك)، فالمطلوب دلوقتي %s %s. %s إحنا حريصين إنك تكمّل رحلتك معانا، فلو فيه أي ظرف كلمنا على واتساب ونشوف حل مع بعض.',
        first_name, course, to_char(r.fine_2, fmt), cur, to_char(r.due_amount + r.fine_2, fmt), cur,
        case when r.promo_value > 0
          then format('بادر بالسداد قبل إلغاء قيمة %s اللي اشتركت بيه (%s %s) مع التنبيه التالي، ورجوع سعر الاشتراك لسعره الأصلي %s %s.', promo_txt, to_char(r.promo_value, fmt), cur, to_char(r.list_value, fmt), cur)
          else format('بادر بالسداد قبل تطبيق غرامة 20%% من سعر الاشتراك (%s %s) مع التنبيه التالي.', to_char(r.fine_3, fmt), cur)
        end));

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

    if r.promo_value > 0 then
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
        format('م. %s، كنا نتمنى تكمّل معانا من غير ما نوصل للخطوة دي 🤍 وصولك لكورس %s اتوقف مؤقتًا لحد ما تكمّل الدفع. كل تقدّمك ومشاريعك محفوظين ومش هيضيعوا. غرامة التأخير بقت %s %s (20%% من سعر الاشتراك)، والمطلوب لإعادة التفعيل %s %s. أول ما تدفع، هنرجّعلك الوصول فورًا وتكمّل من مكانك.',
          first_name, course, to_char(r.fine_3, fmt), cur, to_char(required, fmt), cur));
    end if;

    insert into notifications (title, body, type, action_url)
    values ('تم إيقاف وصول طالب لعدم السداد',
            format('تم إيقاف وصول %s لكورس %s مؤقتًا (الإشعار الرابع)%s. المطلوب %s %s.',
                   coalesce(r.student_name, 'طالب'), course,
                   case when r.promo_value > 0 then ' وإلغاء ' || promo_txt else ' وغرامة 20%' end,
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

-- تحقق
select student_name, stage, due_amount, subscription_value, fine_1, fine_2, fine_3, list_value, promo_value, promo_label
  from public.finance_late_notices where status = 'active';
