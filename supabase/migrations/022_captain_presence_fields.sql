-- Add operational presence state to existing captain profiles without replacing profile records.
alter table public.captain_profiles
 add column if not exists is_online boolean not null default false,
 add column if not exists last_seen_at timestamptz,
 add column if not exists updated_at timestamptz not null default now();
