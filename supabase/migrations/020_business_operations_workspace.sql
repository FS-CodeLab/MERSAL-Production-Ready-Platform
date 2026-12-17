-- Merchant operations workspace: schedules, staff, conversations and messages.
create table if not exists public.business_hours (
 business_id uuid not null references auth.users(id) on delete cascade,
 day_of_week smallint not null check(day_of_week between 0 and 6),
 opens_at time, closes_at time, is_closed boolean not null default false,
 delivery_enabled boolean not null default true, pickup_enabled boolean not null default false,
 updated_at timestamptz not null default now(), primary key(business_id,day_of_week),
 constraint business_hours_time_order check(is_closed or (opens_at is not null and closes_at is not null and opens_at<closes_at))
);
create table if not exists public.business_staff (
 id uuid primary key default gen_random_uuid(), business_id uuid not null references auth.users(id) on delete cascade,
 full_name text not null, phone text not null,
 staff_role text not null default 'operator' check(staff_role in ('manager','operator','cashier','kitchen','viewer')),
 shift_start time, shift_end time, work_days smallint[] not null default array[0,1,2,3,4,5,6]::smallint[],
 active boolean not null default true, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 constraint business_staff_name_length check(char_length(full_name) between 2 and 120),
 constraint business_staff_phone_length check(char_length(phone) between 6 and 30),
 constraint business_staff_shift_order check(shift_start is null or shift_end is null or shift_start<shift_end)
);
create index if not exists business_staff_business_active_idx on public.business_staff(business_id,active,full_name);
create table if not exists public.business_conversations (
 id uuid primary key default gen_random_uuid(), business_id uuid not null references auth.users(id) on delete cascade,
 customer_id uuid not null references auth.users(id) on delete cascade, order_id uuid references public.orders(id) on delete set null,
 subject text, status text not null default 'open' check(status in ('open','closed')),
 last_message_at timestamptz not null default now(), created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists business_conversations_business_recent_idx on public.business_conversations(business_id,status,last_message_at desc);
create index if not exists business_conversations_customer_recent_idx on public.business_conversations(customer_id,last_message_at desc);
create table if not exists public.business_messages (
 id uuid primary key default gen_random_uuid(), conversation_id uuid not null references public.business_conversations(id) on delete cascade,
 sender_id uuid not null references auth.users(id) on delete cascade,
 sender_role text not null check(sender_role in ('citizen','business','admin','employee')),
 message text not null check(char_length(message) between 1 and 4000), created_at timestamptz not null default now(), read_at timestamptz
);
create index if not exists business_messages_conversation_created_idx on public.business_messages(conversation_id,created_at);
alter table public.business_hours enable row level security;
alter table public.business_staff enable row level security;
alter table public.business_conversations enable row level security;
alter table public.business_messages enable row level security;
revoke all on public.business_hours,public.business_staff,public.business_conversations,public.business_messages from anon,authenticated;
grant all on public.business_hours,public.business_staff,public.business_conversations,public.business_messages to service_role;
do $$ begin
 if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='orders') then
  alter publication supabase_realtime add table public.orders;
 end if;
end $$;
