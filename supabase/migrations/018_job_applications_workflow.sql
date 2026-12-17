-- MERSAL: five-step recruitment applications. Existing operational tables are untouched.
create table if not exists public.job_applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  job_code text not null check (job_code in ('captain','marketer','content_creator','support_agent','field_coordinator')),
  job_title text not null,
  full_name text not null,
  phone text not null,
  email text,
  country text not null,
  city text not null,
  work_area text,
  address text,
  skills text,
  experience text,
  availability text,
  portfolio_url text,
  answers jsonb not null default '{}'::jsonb,
  requirements_confirmed boolean not null default false,
  status text not null default 'pending' check (status in ('pending','under_review','accepted','rejected')),
  review_reason text,
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint job_applications_full_name_length check (char_length(full_name) between 2 and 120),
  constraint job_applications_phone_length check (char_length(phone) between 6 and 30),
  constraint job_applications_country_length check (char_length(country) between 2 and 80),
  constraint job_applications_city_length check (char_length(city) between 2 and 100)
);
create index if not exists job_applications_status_created_idx on public.job_applications(status, created_at desc);
create index if not exists job_applications_user_created_idx on public.job_applications(user_id, created_at desc);
create unique index if not exists job_applications_one_open_per_role_idx on public.job_applications(user_id, job_code) where status in ('pending','under_review','accepted');
alter table public.job_applications enable row level security;
revoke all on table public.job_applications from anon, authenticated;
grant all on table public.job_applications to service_role;
