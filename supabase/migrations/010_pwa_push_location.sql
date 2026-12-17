-- MERSAL 010: Web Push subscriptions and explicit user location sharing.
-- Additive only. No existing user or transaction data is deleted.
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique,
  subscription jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists push_subscriptions_user_idx on public.push_subscriptions(user_id);
alter table public.push_subscriptions enable row level security;
revoke all on table public.push_subscriptions from anon, authenticated;
grant select,insert,update,delete on table public.push_subscriptions to authenticated;
drop policy if exists push_subscriptions_owner_all on public.push_subscriptions;
create policy push_subscriptions_owner_all on public.push_subscriptions
  for all to authenticated using (user_id=auth.uid()) with check (user_id=auth.uid());

create table if not exists public.user_location_shares (
  user_id uuid primary key references auth.users(id) on delete cascade,
  latitude double precision not null check(latitude between -90 and 90),
  longitude double precision not null check(longitude between -180 and 180),
  accuracy_meters double precision,
  captured_at timestamptz not null default now(),
  expires_at timestamptz not null default (now()+interval '24 hours')
);
alter table public.user_location_shares enable row level security;
revoke all on table public.user_location_shares from anon,authenticated;
grant select,insert,update,delete on table public.user_location_shares to authenticated;
drop policy if exists user_location_shares_owner_all on public.user_location_shares;
create policy user_location_shares_owner_all on public.user_location_shares
  for all to authenticated using (user_id=auth.uid()) with check (user_id=auth.uid());
comment on table public.push_subscriptions is 'Per-device Web Push subscriptions owned by the authenticated user.';
comment on table public.user_location_shares is 'Latest user-authorized location, expires after 24 hours unless refreshed.';

-- Require the recipient identity confirmed by the sender before a wallet transfer.
create or replace function public.transfer_wallet_by_phone_confirmed(
  p_recipient_phone text,
  p_amount numeric,
  p_note text,
  p_expected_recipient_id uuid
)
returns uuid
language plpgsql
security definer
set search_path=public
as $$
declare v_recipient uuid;
begin
  if auth.uid() is null then raise exception 'يلزم تسجيل الدخول'; end if;
  if p_expected_recipient_id is null then raise exception 'يجب تأكيد اسم المستلم قبل التحويل'; end if;
  select id into v_recipient from public.profiles
    where phone=trim(p_recipient_phone) and id<>auth.uid()
    for update;
  if not found or v_recipient<>p_expected_recipient_id then
    raise exception 'بيانات المستلم تغيرت. أعد التحقق من الاسم الكامل.';
  end if;
  return public.transfer_wallet_by_phone(p_recipient_phone,p_amount,p_note);
end;
$$;
revoke all on function public.transfer_wallet_by_phone_confirmed(text,numeric,text,uuid) from public;
grant execute on function public.transfer_wallet_by_phone_confirmed(text,numeric,text,uuid) to authenticated,service_role;
-- Prevent bypassing the recipient-name confirmation through the legacy overload.
revoke all on function public.transfer_wallet_by_phone(text,numeric,text) from public,anon,authenticated;
