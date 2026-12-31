-- الأقساط تتعلّم «مدفوعة» تلقائيًا لما الدفعة نفسها تتسجّل مدفوعة (منى 31/12/2026).
-- المشكلة: م. أشرف دفع القسط التاني واتسجّل في المدفوعات (400 من 400، مدفوعة)، بس القسط في جدول
-- الأقساط فضل «مستني»، فالتذكيرات وإشعار التأخير كملوا.
-- القاعدة: القسط بيتعلّم مدفوع لو الدفعة كلها «مدفوعة»، أو لو المدفوع يغطي القسط ده وكل اللي قبله بالترتيب.
-- بعدها جدولة التأخير (كل ساعة) بتقفل إشعار التأخير بتاع القسط لوحدها.
-- رجوع: drop trigger trg_sync_installments_from_payment on public.finance_payments;
--       drop function public.sync_installments_from_payment(uuid);
--       drop function public.trg_sync_installments_from_payment();

create or replace function public.sync_installments_from_payment(p_payment_id uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  changed integer := 0;
begin
  with pay as (
    select id, coalesce(amount_paid, 0) as paid, payment_status
      from finance_payments
     where id = p_payment_id and payment_plan = 'installments'
  ), ordered as (
    select fi.id, fi.status,
           sum(fi.amount) over (order by fi.seq, fi.id) as cum
      from finance_installments fi
     where fi.payment_id = p_payment_id and fi.status <> 'cancelled'
  )
  update finance_installments fi
     set status = 'paid', paid_at = coalesce(fi.paid_at, now()), updated_at = now()
    from ordered o, pay
   where fi.id = o.id
     and fi.status = 'pending'
     and (pay.payment_status = 'paid' or o.cum <= pay.paid);
  get diagnostics changed = row_count;
  return changed;
end;
$$;

create or replace function public.trg_sync_installments_from_payment()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.sync_installments_from_payment(new.id);
  return new;
end;
$$;

drop trigger if exists trg_sync_installments_from_payment on public.finance_payments;
create trigger trg_sync_installments_from_payment
  after update of amount_paid, payment_status on public.finance_payments
  for each row
  when (new.amount_paid is distinct from old.amount_paid or new.payment_status is distinct from old.payment_status)
  execute function public.trg_sync_installments_from_payment();

revoke all on function public.sync_installments_from_payment(uuid) from public, anon, authenticated;
revoke all on function public.trg_sync_installments_from_payment() from public, anon, authenticated;

-- تصحيح الأقساط الحالية (3 أقساط: أشرف القسط 2، عماد حماد القسط 1، حاتم مصطفى القسط 2).
select public.sync_installments_from_payment(id) from finance_payments where payment_plan = 'installments';

-- إشعارات التأخير اللي قسطها اتدفع: تتقفل دلوقتي بدل ما تستنى الجدولة.
select public.late_notice_close_if_paid(id) from finance_late_notices where status in ('active', 'suspended');
