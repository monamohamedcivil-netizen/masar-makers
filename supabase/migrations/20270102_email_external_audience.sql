-- أداة «الإيميلات» في لوحة التحكم: نوع مستلمين جديد «إيميلات خارجية» (منى 1/1/2027)،
-- علشان الرسالة تتسجل في سجل الرسائل السابقة زي باقي الأنواع.
-- رجوع: إرجاع الشرط لـ ('all','selected','test').

alter table public.admin_email_campaigns drop constraint if exists admin_email_campaigns_audience_check;
alter table public.admin_email_campaigns
  add constraint admin_email_campaigns_audience_check check (audience = any (array['all', 'selected', 'test', 'external']));
