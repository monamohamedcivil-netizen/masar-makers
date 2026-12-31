-- تجربة المشاهدة دون اتصال (منى 31/12/2026) — على مكتبة Bunny التجريبية «Masar Test» ولحساب الأدمن بس.
-- offline_devices: الجهاز الوحيد المسموح له بالتنزيل لكل حساب.
-- offline_downloads: سجل كل تنزيل (مين، أنهي فيديو، إمتى، وأماكن الثواني المكررة = بصمة النسخة).
-- الجدولين بيتقروا ويتكتبوا من السيرفر بس (service role)، فـ RLS مفعّل من غير سياسات.
--
-- رجوع:
--   drop table if exists public.offline_downloads;
--   drop table if exists public.offline_devices;

create table if not exists public.offline_devices (
  user_id uuid primary key references auth.users(id) on delete cascade,
  device_id text not null,
  device_label text,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);

create table if not exists public.offline_downloads (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  device_id text not null,
  library_id text not null,
  video_guid text not null,
  video_title text,
  segment_count integer not null,
  repeat_positions integer[] not null default '{}',
  created_at timestamptz not null default now()
);

create index if not exists offline_downloads_user_idx on public.offline_downloads (user_id, created_at desc);
create index if not exists offline_downloads_video_idx on public.offline_downloads (video_guid, created_at desc);

alter table public.offline_devices enable row level security;
alter table public.offline_downloads enable row level security;
