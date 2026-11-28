-- =====================================================================
-- POMS (Personal Office Management System) - initial schema
-- Run this in the Supabase SQL Editor (or via `supabase db push`).
--
-- Security model:
--   * Every table has Row Level Security ENABLED and NO policies for the
--     `anon` / `authenticated` roles, so the public API can never read or
--     write them.
--   * The Next.js server talks to the database with the service-role key
--     (server-only), after verifying the admin session cookie. The service
--     role bypasses RLS, so only the authenticated admin (through the app
--     server) can reach private data.
-- =====================================================================

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- admin_users
-- ---------------------------------------------------------------------
create table if not exists public.admin_users (
  id            uuid primary key default gen_random_uuid(),
  username      text not null unique,
  password_hash text not null,
  display_name  text,
  avatar_path   text,
  token_version integer not null default 0,
  preferences   jsonb not null default
    '{"theme":"system","currency":"BDT","date_format":"dd MMM yyyy","notifications":{"reminders":true,"deadlines":true}}'::jsonb,
  last_login_at timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create trigger trg_admin_users_updated before update on public.admin_users
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- login_attempts (server-side rate limiting; works on serverless)
-- ---------------------------------------------------------------------
create table if not exists public.login_attempts (
  id         bigserial primary key,
  identifier text not null,
  ip         text,
  success    boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists idx_login_attempts_identifier_time
  on public.login_attempts (identifier, created_at desc);
create index if not exists idx_login_attempts_ip_time
  on public.login_attempts (ip, created_at desc);

-- ---------------------------------------------------------------------
-- projects
-- ---------------------------------------------------------------------
create table if not exists public.projects (
  id          uuid primary key default gen_random_uuid(),
  admin_id    uuid not null references public.admin_users(id) on delete cascade,
  name        text not null,
  description text,
  status      text not null default 'planning'
              check (status in ('planning','active','on_hold','completed','cancelled')),
  priority    text not null default 'medium'
              check (priority in ('low','medium','high','urgent')),
  progress    integer not null default 0 check (progress between 0 and 100),
  budget      numeric(14,2) not null default 0 check (budget >= 0),
  start_date  date,
  deadline    date,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists idx_projects_admin_status on public.projects (admin_id, status);
create index if not exists idx_projects_deadline on public.projects (admin_id, deadline);
create trigger trg_projects_updated before update on public.projects
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- tasks
-- ---------------------------------------------------------------------
create table if not exists public.tasks (
  id           uuid primary key default gen_random_uuid(),
  admin_id     uuid not null references public.admin_users(id) on delete cascade,
  project_id   uuid references public.projects(id) on delete set null,
  title        text not null,
  description  text,
  priority     text not null default 'medium'
               check (priority in ('low','medium','high','urgent')),
  status       text not null default 'todo'
               check (status in ('todo','in_progress','completed','on_hold')),
  category     text,
  start_date   date,
  due_date     date,
  position     integer not null default 0,
  completed_at timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists idx_tasks_admin_status on public.tasks (admin_id, status);
create index if not exists idx_tasks_admin_due on public.tasks (admin_id, due_date);
create index if not exists idx_tasks_project on public.tasks (project_id);
create trigger trg_tasks_updated before update on public.tasks
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- note_categories (used as both folders and categories)
-- ---------------------------------------------------------------------
create table if not exists public.note_categories (
  id         uuid primary key default gen_random_uuid(),
  admin_id   uuid not null references public.admin_users(id) on delete cascade,
  name       text not null,
  kind       text not null default 'folder' check (kind in ('folder','category')),
  color      text not null default '#3b82f6',
  created_at timestamptz not null default now(),
  unique (admin_id, kind, name)
);

-- ---------------------------------------------------------------------
-- notes
-- ---------------------------------------------------------------------
create table if not exists public.notes (
  id          uuid primary key default gen_random_uuid(),
  admin_id    uuid not null references public.admin_users(id) on delete cascade,
  category_id uuid references public.note_categories(id) on delete set null,
  project_id  uuid references public.projects(id) on delete set null,
  title       text not null default 'Untitled note',
  description text,
  content     text not null default '',
  tags        text[] not null default '{}',
  is_pinned   boolean not null default false,
  is_favorite boolean not null default false,
  is_archived boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists idx_notes_admin_flags on public.notes (admin_id, is_archived, is_pinned);
create index if not exists idx_notes_category on public.notes (category_id);
create index if not exists idx_notes_project on public.notes (project_id);
create index if not exists idx_notes_tags on public.notes using gin (tags);
create trigger trg_notes_updated before update on public.notes
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- calendar_events
-- ---------------------------------------------------------------------
create table if not exists public.calendar_events (
  id               uuid primary key default gen_random_uuid(),
  admin_id         uuid not null references public.admin_users(id) on delete cascade,
  title            text not null,
  description      text,
  start_at         timestamptz not null,
  end_at           timestamptz not null,
  all_day          boolean not null default false,
  reminder_minutes integer check (reminder_minutes is null or reminder_minutes >= 0),
  is_completed     boolean not null default false,
  color            text not null default '#3b82f6',
  task_id          uuid references public.tasks(id) on delete set null,
  project_id       uuid references public.projects(id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  check (end_at >= start_at)
);
create index if not exists idx_events_admin_start on public.calendar_events (admin_id, start_at);
create trigger trg_events_updated before update on public.calendar_events
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- Data manager: data_categories / custom_fields / custom_records
-- ---------------------------------------------------------------------
create table if not exists public.data_categories (
  id          uuid primary key default gen_random_uuid(),
  admin_id    uuid not null references public.admin_users(id) on delete cascade,
  name        text not null,
  description text,
  created_at  timestamptz not null default now(),
  unique (admin_id, name)
);

create table if not exists public.custom_fields (
  id          uuid primary key default gen_random_uuid(),
  admin_id    uuid not null references public.admin_users(id) on delete cascade,
  category_id uuid not null references public.data_categories(id) on delete cascade,
  label       text not null,
  field_key   text not null,
  field_type  text not null default 'text'
              check (field_type in ('text','number','date','email','phone','dropdown')),
  options     jsonb not null default '[]'::jsonb,
  is_required boolean not null default false,
  position    integer not null default 0,
  created_at  timestamptz not null default now(),
  unique (category_id, field_key)
);
create index if not exists idx_custom_fields_category on public.custom_fields (category_id, position);

create table if not exists public.custom_records (
  id          uuid primary key default gen_random_uuid(),
  admin_id    uuid not null references public.admin_users(id) on delete cascade,
  category_id uuid not null references public.data_categories(id) on delete cascade,
  title       text not null,
  data        jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists idx_custom_records_category on public.custom_records (category_id, created_at desc);
create index if not exists idx_custom_records_data on public.custom_records using gin (data);
create trigger trg_custom_records_updated before update on public.custom_records
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- transactions
-- ---------------------------------------------------------------------
create table if not exists public.transactions (
  id               uuid primary key default gen_random_uuid(),
  admin_id         uuid not null references public.admin_users(id) on delete cascade,
  type             text not null check (type in ('income','expense')),
  amount           numeric(14,2) not null check (amount > 0),
  category         text not null default 'General',
  payment_method   text not null default 'Cash',
  description      text,
  transaction_date date not null default current_date,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index if not exists idx_transactions_admin_date on public.transactions (admin_id, transaction_date desc);
create index if not exists idx_transactions_category on public.transactions (admin_id, category);
create trigger trg_transactions_updated before update on public.transactions
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- files (metadata; binary content lives in Supabase Storage)
-- ---------------------------------------------------------------------
create table if not exists public.files (
  id           uuid primary key default gen_random_uuid(),
  admin_id     uuid not null references public.admin_users(id) on delete cascade,
  name         text not null,
  description  text,
  folder       text not null default 'General',
  storage_path text not null unique,
  mime_type    text,
  size_bytes   bigint not null default 0,
  project_id   uuid references public.projects(id) on delete set null,
  task_id      uuid references public.tasks(id) on delete set null,
  created_at   timestamptz not null default now()
);
create index if not exists idx_files_admin_folder on public.files (admin_id, folder);
create index if not exists idx_files_project on public.files (project_id);
create index if not exists idx_files_task on public.files (task_id);

-- ---------------------------------------------------------------------
-- activity_logs
-- ---------------------------------------------------------------------
create table if not exists public.activity_logs (
  id          uuid primary key default gen_random_uuid(),
  admin_id    uuid not null references public.admin_users(id) on delete cascade,
  action      text not null,
  entity_type text not null,
  entity_id   uuid,
  description text not null,
  metadata    jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);
create index if not exists idx_activity_admin_time on public.activity_logs (admin_id, created_at desc);

-- ---------------------------------------------------------------------
-- notifications
-- ---------------------------------------------------------------------
create table if not exists public.notifications (
  id         uuid primary key default gen_random_uuid(),
  admin_id   uuid not null references public.admin_users(id) on delete cascade,
  title      text not null,
  message    text,
  type       text not null default 'info' check (type in ('info','reminder','deadline','system')),
  link       text,
  dedupe_key text,
  is_read    boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists idx_notifications_admin_read on public.notifications (admin_id, is_read, created_at desc);
create unique index if not exists uq_notifications_dedupe on public.notifications (admin_id, dedupe_key)
  where dedupe_key is not null;

-- ---------------------------------------------------------------------
-- Row Level Security: enabled everywhere, no public policies.
-- ---------------------------------------------------------------------
alter table public.admin_users      enable row level security;
alter table public.login_attempts   enable row level security;
alter table public.projects         enable row level security;
alter table public.tasks            enable row level security;
alter table public.note_categories  enable row level security;
alter table public.notes            enable row level security;
alter table public.calendar_events  enable row level security;
alter table public.data_categories  enable row level security;
alter table public.custom_fields    enable row level security;
alter table public.custom_records   enable row level security;
alter table public.transactions     enable row level security;
alter table public.files            enable row level security;
alter table public.activity_logs    enable row level security;
alter table public.notifications    enable row level security;

-- Defence in depth: remove all direct privileges from the public API roles.
revoke all on all tables    in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
alter default privileges in schema public revoke all on tables    from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;

-- The server uses the service role. Grant it access explicitly (newer Supabase
-- projects do not auto-grant privileges on tables created via SQL).
grant usage on schema public to service_role;
grant all on all tables    in schema public to service_role;
grant all on all sequences in schema public to service_role;
alter default privileges in schema public grant all on tables    to service_role;
alter default privileges in schema public grant all on sequences to service_role;

-- ---------------------------------------------------------------------
-- Private storage bucket for the File Manager and avatars.
-- No storage policies are created, so anon/authenticated users cannot
-- touch it; the server uses the service role.
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('poms-files', 'poms-files', false)
on conflict (id) do nothing;
