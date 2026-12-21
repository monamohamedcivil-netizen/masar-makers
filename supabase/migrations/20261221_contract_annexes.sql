-- تاب «ملحق عقود الكورسات» في تبويب الإيميلات: نفس جدول التوظيف (staff_hires) بنوع مختلف.
--   kind = 'hire'  ← التوظيف (كل الصفوف الحالية)
--   kind = 'annex' ← ملحق عقد كورس
-- الرجوع: alter table public.staff_hires drop column kind;

alter table public.staff_hires add column if not exists kind text not null default 'hire';
alter table public.staff_hires drop constraint if exists staff_hires_kind_check;
alter table public.staff_hires add constraint staff_hires_kind_check check (kind in ('hire', 'annex'));
