-- طلبات تفعيل المشاهدة دون اتصال (منى 1/1/2027):
-- لما الطالب يضغط «طلب تفعيل المحاضرات أوفلاين»، بيتسجل وقت الطلب، ويظهر في أول جدول «الاشتراكات الأوفلاين»
-- جنبه تاريخ الطلب وزرار «تجاهل الطلب». التفعيل أو التجاهل بيقفل الطلب.
--
-- رجوع:
--   alter table public.offline_subscriptions drop column if exists requested_at, drop column if exists request_dismissed_at;

alter table public.offline_subscriptions
  add column if not exists requested_at timestamptz,
  add column if not exists request_dismissed_at timestamptz;
