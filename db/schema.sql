-- Anyhome — schema PostgreSQL 17 (máy chủ riêng, thay cho Supabase)
-- Idempotent: được chạy lại bằng psql mỗi lần triển khai, và bởi scripts/migrate-from-supabase.mjs.
-- Dữ liệu mẫu cho database mới: db/seed.sql (sinh bởi `npm run db:seed-sql`).
--
-- Chỉ server Next.js truy cập database (DATABASE_URL), nên không cần RLS/policy như trên Supabase.
-- Tệp upload nằm trên đĩa: MEDIA_DIR/<bucket>/<key> (bucket "uploads" công khai qua /media/uploads/...,
-- bucket "documents" chỉ đọc qua /api/profile).

/* ─────────────────────────── Dự án ─────────────────────────── */

create table if not exists public.projects (
  id            text primary key,
  slug          text not null unique,
  title         text not null,
  category      text not null check (category in ('residential', 'industrial', 'interior')),
  location      text not null,
  scale         text not null,
  area          integer not null default 0,
  year          integer not null,
  client        text,
  scope         text[] not null default '{}',
  summary       text not null,
  cover         text not null,
  gallery       text[] not null default '{}',
  before_after  jsonb,                          -- { "render": "...", "real": "..." }
  featured      boolean not null default false,
  status        text not null default 'draft' check (status in ('draft', 'published')),
  created_at    timestamptz not null default now()
);

/* ─────────────────────────── Bài viết ─────────────────────────── */

create table if not exists public.posts (
  id            text primary key,
  slug          text not null unique,
  title         text not null,
  excerpt       text not null,
  content       text not null,                  -- HTML đã sanitize
  cover         text not null,
  category      text not null check (category in ('news', 'knowledge', 'construction-log', 'recruitment')),
  tags          text[] not null default '{}',
  author        text not null,
  status        text not null default 'draft' check (status in ('draft', 'published')),
  published_at  timestamptz,
  updated_at    timestamptz not null default now()
);

/* ─────────────────────────── Thiết bị ─────────────────────────── */

create table if not exists public.equipments (
  id          text primary key,
  name        text not null,
  "group"     text not null check ("group" in ('machinery', 'formwork', 'survey', 'workshop')),
  spec        text not null,
  quantity    integer not null default 0,
  unit        text not null,
  origin      text not null,
  image       text not null,
  created_at  timestamptz not null default now()
);

/* ─────────────────────────── Khách hàng (leads) ─────────────────────────── */

create table if not exists public.leads (
  id            text primary key,
  name          text not null,
  phone         text not null,
  email         text,
  project_type  text not null check (project_type in ('residential', 'industrial', 'interior', 'other')),
  area          text,
  budget        text,
  message       text,
  status        text not null default 'new' check (status in ('new', 'contacted', 'quoted', 'closed')),
  created_at    timestamptz not null default now()
);

create index if not exists leads_created_at_idx on public.leads (created_at desc);

/* ─────────────────────────── Cài đặt (1 dòng duy nhất) ─────────────────────────── */

create table if not exists public.site_settings (
  id                      smallint primary key default 1 check (id = 1),
  hotline                 text not null default '',
  hotline2                text not null default '',
  zalo                    text not null default '',
  email                   text not null default '',
  website                 text not null default '',
  hq_address              text not null default '',
  office_address          text not null default '',
  branch_address          text not null default '',
  map_query               text not null default '',
  stats                   jsonb not null default '[]',   -- [{ label, value, suffix }]
  profile_pdf_url         text not null default '',
  profile_pdf_file        text,                          -- key trong bucket "documents" (MEDIA_DIR/documents/<key>)
  profile_pdf_updated_at  timestamptz,
  profile_downloads       integer not null default 0
);

-- Tăng lượt tải Profile PDF nguyên tử (tránh race condition khi nhiều người tải cùng lúc)
create or replace function public.increment_profile_downloads()
returns integer
language sql
as $$
  update public.site_settings set profile_downloads = profile_downloads + 1 where id = 1
  returning profile_downloads;
$$;

/* ─────────────────────────── Nội dung website (Giao diện & cài đặt) ─────────────────────────── */

-- Mỗi nhóm trong lib/content.ts là 1 dòng; trường thiếu dùng mặc định trong code
create table if not exists public.site_content (
  key         text primary key,
  data        jsonb not null default '{}',
  updated_at  timestamptz not null default now()
);
