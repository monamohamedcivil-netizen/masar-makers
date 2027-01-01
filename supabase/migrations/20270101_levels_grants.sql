-- إصلاح: مستويات الطلاب ما اتسجلتش (النظرة العامة بتقول «129 طالب لم يُحسب مستواه») — منى 1/1/2027.
-- السبب: حساب السيرفر (service_role) عنده صلاحية قراءة بس على profiles (وعلى lessons)، فتسجيل المستوى
-- كان بيترفض (403) من غير ما يظهر خطأ. رسالة السنة الجديدة نفسها اتبعتت (129 إشعار وإيميل، 0 فشل).
-- الإصلاح: صلاحية تعديل الأعمدة دي بس، مش الجدول كله:
--   profiles.masar_level و profiles.masar_level_congratulated (مستوى الاحتراف وآخر تهنئة)
--   lessons.offline_video_id (ربط المحاضرة بفيديو مكتبة الأوفلاين — لأداة الرفع الجاية)
--
-- رجوع:
--   revoke update (masar_level, masar_level_congratulated) on public.profiles from service_role;
--   revoke update (offline_video_id) on public.lessons from service_role;

grant update (masar_level, masar_level_congratulated) on public.profiles to service_role;
grant update (offline_video_id) on public.lessons to service_role;
