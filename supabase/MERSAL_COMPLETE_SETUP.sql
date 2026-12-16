-- MERSAL SUPABASE DATABASE SETUP
-- Generated from the repository's ordered migrations.
-- Run ONLY once on a fresh Supabase project after reviewing the schema.
-- For an existing database, use Supabase migration history; do not rerun this bundle.
-- This script does not create demo users, fake wallet balances, zones or delivery prices.

-- =====================================================================
-- SOURCE: supabase/migrations/001_init.sql
-- =====================================================================
create extension if not exists pgcrypto;
do $$ begin create type public.app_role as enum ('citizen','captain','business','employee','admin'); exception when duplicate_object then null; end $$;
create table if not exists public.profiles(id uuid primary key references auth.users(id) on delete cascade,full_name text not null default '',phone text,email text,created_at timestamptz not null default now());
create table if not exists public.user_roles(user_id uuid references auth.users(id) on delete cascade,role public.app_role not null,primary key(user_id,role));
create table if not exists public.wallets(id uuid primary key default gen_random_uuid(),owner_id uuid not null references auth.users(id),wallet_type public.app_role not null check(wallet_type in ('citizen','captain','business')),balance numeric(14,2) not null default 0 check(balance>=0),currency text not null default 'ILS',unique(owner_id,wallet_type));
create table if not exists public.wallet_transactions(id uuid primary key default gen_random_uuid(),wallet_id uuid not null references public.wallets(id),amount numeric(14,2) not null check(amount<>0),direction text not null check(direction in ('credit','debit')),kind text not null,reference_id uuid,description text,created_at timestamptz not null default now());
create table if not exists public.payment_methods(id uuid primary key default gen_random_uuid(),name text not null,account_name text,account_number text,instructions text,active boolean not null default true);
create table if not exists public.topup_requests(id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users(id),amount numeric(14,2) not null check(amount>0),method_id uuid references public.payment_methods(id),receipt_path text not null,reference text,status text not null default 'pending' check(status in ('pending','approved','rejected')),reviewed_by uuid references auth.users(id),review_reason text,created_at timestamptz not null default now());
create unique index if not exists topup_ref_unique on public.topup_requests(reference) where reference is not null and reference<>'';
create table if not exists public.withdrawal_requests(id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users(id),amount numeric(14,2) not null check(amount>0),provider text not null,destination text not null,status text not null default 'pending' check(status in ('pending','paid','rejected')),provider_reference text,reviewed_by uuid references auth.users(id),review_reason text,created_at timestamptz not null default now());
create table if not exists public.delivery_zones(id uuid primary key default gen_random_uuid(),name text unique not null,active boolean not null default true);
create table if not exists public.delivery_prices(id uuid primary key default gen_random_uuid(),from_zone uuid references public.delivery_zones(id),to_zone uuid references public.delivery_zones(id),price numeric(12,2) not null check(price>=0),unique(from_zone,to_zone));
create table if not exists public.orders(id uuid primary key default gen_random_uuid(),citizen_id uuid not null references auth.users(id),business_id uuid references auth.users(id),captain_id uuid references auth.users(id),from_zone uuid references public.delivery_zones(id),to_zone uuid references public.delivery_zones(id),delivery_fee numeric(12,2) not null default 0,items_total numeric(12,2) not null default 0,total numeric(12,2) not null default 0,status text not null default 'pending',delivery_address text,notes text,created_at timestamptz not null default now(),delivered_at timestamptz);
create table if not exists public.order_status_history(id uuid primary key default gen_random_uuid(),order_id uuid references public.orders(id) on delete cascade,old_status text,new_status text not null,changed_by uuid references auth.users(id),note text,created_at timestamptz not null default now());
create table if not exists public.audit_logs(id uuid primary key default gen_random_uuid(),user_id uuid references auth.users(id),action text not null,details jsonb not null default '{}',created_at timestamptz not null default now());
create or replace function public.is_admin() returns boolean language sql stable security definer set search_path=public as $$ select exists(select 1 from public.user_roles where user_id=auth.uid() and role in ('admin','employee')) $$;
create or replace function public.new_user_setup() returns trigger language plpgsql security definer set search_path=public as $$ begin
 insert into public.profiles(id,full_name,phone,email) values(new.id,coalesce(new.raw_user_meta_data->>'full_name',''),new.raw_user_meta_data->>'phone',new.email) on conflict do nothing;
 insert into public.user_roles(user_id,role) values(new.id,'citizen') on conflict do nothing;
 insert into public.wallets(owner_id,wallet_type) values(new.id,'citizen') on conflict do nothing; return new; end $$;
drop trigger if exists mersal_auth_user on auth.users;
create trigger mersal_auth_user after insert on auth.users for each row execute function public.new_user_setup();
alter table public.profiles enable row level security; alter table public.user_roles enable row level security; alter table public.wallets enable row level security; alter table public.wallet_transactions enable row level security; alter table public.topup_requests enable row level security; alter table public.withdrawal_requests enable row level security; alter table public.payment_methods enable row level security; alter table public.delivery_zones enable row level security; alter table public.delivery_prices enable row level security; alter table public.orders enable row level security; alter table public.order_status_history enable row level security; alter table public.audit_logs enable row level security;
create policy profile_read on public.profiles for select to authenticated using(id=auth.uid() or public.is_admin());
create policy roles_read on public.user_roles for select to authenticated using(user_id=auth.uid() or public.is_admin());
create policy wallet_read on public.wallets for select to authenticated using(owner_id=auth.uid() or public.is_admin());
create policy wallet_tx_read on public.wallet_transactions for select to authenticated using(exists(select 1 from public.wallets w where w.id=wallet_id and (w.owner_id=auth.uid() or public.is_admin())));
create policy topup_read on public.topup_requests for select to authenticated using(user_id=auth.uid() or public.is_admin());
create policy withdraw_read on public.withdrawal_requests for select to authenticated using(user_id=auth.uid() or public.is_admin());
create policy pay_methods_read on public.payment_methods for select to authenticated using(active or public.is_admin());
create policy zones_read on public.delivery_zones for select to authenticated using(active or public.is_admin());
create policy prices_read on public.delivery_prices for select to authenticated using(true);
create policy orders_read on public.orders for select to authenticated using(citizen_id=auth.uid() or business_id=auth.uid() or captain_id=auth.uid() or public.is_admin());
create policy history_read on public.order_status_history for select to authenticated using(exists(select 1 from public.orders o where o.id=order_id and (o.citizen_id=auth.uid() or o.business_id=auth.uid() or o.captain_id=auth.uid() or public.is_admin())));
create policy audit_read on public.audit_logs for select to authenticated using(public.is_admin());
create or replace function public.submit_manual_topup(p_amount numeric,p_method_id uuid,p_receipt_path text,p_reference text default null) returns uuid language plpgsql security definer set search_path=public as $$ declare v uuid; begin
 if auth.uid() is null or p_amount<=0 or p_receipt_path not like auth.uid()::text||'/%' then raise exception 'invalid request'; end if;
 insert into public.topup_requests(user_id,amount,method_id,receipt_path,reference) values(auth.uid(),p_amount,p_method_id,p_receipt_path,nullif(trim(p_reference),'')) returning id into v; return v; end $$;
create or replace function public.admin_approve_topup(p_request_id uuid) returns void language plpgsql security definer set search_path=public as $$ declare r public.topup_requests; w public.wallets; begin
 if not public.is_admin() then raise exception 'forbidden'; end if; select * into r from public.topup_requests where id=p_request_id for update;
 if not found or r.status<>'pending' then raise exception 'unavailable'; end if; select * into w from public.wallets where owner_id=r.user_id and wallet_type='citizen' for update;
 update public.wallets set balance=balance+r.amount where id=w.id; insert into public.wallet_transactions(wallet_id,amount,direction,kind,reference_id) values(w.id,r.amount,'credit','manual_topup',r.id);
 update public.topup_requests set status='approved',reviewed_by=auth.uid() where id=r.id; end $$;
create or replace function public.admin_reject_topup(p_request_id uuid,p_reason text) returns void language plpgsql security definer set search_path=public as $$ begin
 if not public.is_admin() then raise exception 'forbidden'; end if; update public.topup_requests set status='rejected',reviewed_by=auth.uid(),review_reason=p_reason where id=p_request_id and status='pending'; if not found then raise exception 'unavailable'; end if; end $$;
create or replace function public.request_withdrawal(p_amount numeric,p_provider text,p_destination text) returns uuid language plpgsql security definer set search_path=public as $$ declare w public.wallets; v uuid; begin
 if auth.uid() is null or p_amount<=0 then raise exception 'invalid request'; end if; select * into w from public.wallets where owner_id=auth.uid() and wallet_type in ('captain','business') for update;
 if not found or w.balance<p_amount then raise exception 'insufficient funds'; end if; update public.wallets set balance=balance-p_amount where id=w.id;
 insert into public.wallet_transactions(wallet_id,amount,direction,kind) values(w.id,p_amount,'debit','withdrawal_hold');
 insert into public.withdrawal_requests(user_id,amount,provider,destination) values(auth.uid(),p_amount,p_provider,p_destination) returning id into v; return v; end $$;
create or replace function public.assign_order_secure(p_order_id uuid,p_captain_id uuid,p_actor_id uuid) returns void language plpgsql security definer set search_path=public as $$ begin
 if not exists(select 1 from public.user_roles where user_id=p_actor_id and role in ('admin','employee')) then raise exception 'forbidden'; end if;
 update public.orders set captain_id=p_captain_id,status='assigned' where id=p_order_id and status in ('pending','accepted','ready'); if not found then raise exception 'order unavailable'; end if;
 insert into public.order_status_history(order_id,new_status,changed_by) values(p_order_id,'assigned',p_actor_id); end $$;
create or replace function public.update_order_status_secure(p_order_id uuid,p_new_status text,p_note text default null) returns void language plpgsql security definer set search_path=public as $$ declare o public.orders; begin
 select * into o from public.orders where id=p_order_id for update; if not found then raise exception 'not found'; end if;
 if not (public.is_admin() or (o.captain_id=auth.uid() and p_new_status in ('picked_up','on_the_way','delivered')) or (o.business_id=auth.uid() and p_new_status in ('accepted','preparing','ready','rejected'))) then raise exception 'forbidden'; end if;
 if p_new_status not in ('accepted','preparing','ready','rejected','picked_up','on_the_way','delivered') then raise exception 'invalid status'; end if;
 update public.orders set status=p_new_status,delivered_at=case when p_new_status='delivered' then now() else delivered_at end where id=p_order_id;
 insert into public.order_status_history(order_id,old_status,new_status,changed_by,note) values(p_order_id,o.status,p_new_status,auth.uid(),p_note); end $$;
revoke all on function public.submit_manual_topup(numeric,uuid,text,text) from public; grant execute on function public.submit_manual_topup(numeric,uuid,text,text) to authenticated;
revoke all on function public.request_withdrawal(numeric,text,text) from public; grant execute on function public.request_withdrawal(numeric,text,text) to authenticated;
revoke all on function public.update_order_status_secure(uuid,text,text) from public; grant execute on function public.update_order_status_secure(uuid,text,text) to authenticated;
grant execute on function public.admin_approve_topup(uuid),public.admin_reject_topup(uuid,text),public.assign_order_secure(uuid,uuid,uuid) to service_role;


-- =====================================================================
-- SOURCE: supabase/migrations/002_operational_functions.sql
-- =====================================================================
-- Mersal incremental production foundation. Apply after 001_init.sql.
create index if not exists orders_citizen_created_idx on public.orders(citizen_id,created_at desc);
create index if not exists orders_captain_created_idx on public.orders(captain_id,created_at desc);
create index if not exists orders_business_created_idx on public.orders(business_id,created_at desc);
create index if not exists topups_status_created_idx on public.topup_requests(status,created_at);
create index if not exists wallet_tx_wallet_created_idx on public.wallet_transactions(wallet_id,created_at desc);
create index if not exists order_history_order_created_idx on public.order_status_history(order_id,created_at);

create or replace function public.create_order_secure(
 p_from_zone uuid,p_to_zone uuid,p_items_total numeric,p_delivery_address text,p_notes text default null
) returns uuid language plpgsql security definer set search_path=public as $$
declare v_fee numeric(12,2);v_id uuid;
begin
 if auth.uid() is null then raise exception 'authentication required'; end if;
 if not exists(select 1 from public.user_roles where user_id=auth.uid() and role='citizen') then raise exception 'citizen role required'; end if;
 if p_items_total is null or p_items_total<0 or length(trim(coalesce(p_delivery_address,'')))<4 then raise exception 'invalid order details'; end if;
 if p_from_zone=p_to_zone then
   select price into v_fee from public.delivery_prices where from_zone=p_from_zone and to_zone=p_to_zone;
 else
   select price into v_fee from public.delivery_prices where from_zone=p_from_zone and to_zone=p_to_zone;
 end if;
 if v_fee is null then raise exception 'لا يوجد سعر معتمد لهذا المسار'; end if;
 if not exists(select 1 from public.delivery_zones where id=p_from_zone and active=true) or not exists(select 1 from public.delivery_zones where id=p_to_zone and active=true) then raise exception 'منطقة غير متاحة'; end if;
 insert into public.orders(citizen_id,from_zone,to_zone,delivery_fee,items_total,total,delivery_address,notes)
 values(auth.uid(),p_from_zone,p_to_zone,v_fee,p_items_total,v_fee+p_items_total,trim(p_delivery_address),nullif(trim(p_notes),'')) returning id into v_id;
 insert into public.order_status_history(order_id,new_status,changed_by,note) values(v_id,'pending',auth.uid(),'إنشاء الطلب');
 return v_id;
end $$;
revoke all on function public.create_order_secure(uuid,uuid,numeric,text,text) from public;
grant execute on function public.create_order_secure(uuid,uuid,numeric,text,text) to authenticated;
grant execute on function public.admin_approve_topup(uuid),public.admin_reject_topup(uuid,text) to authenticated;

-- Restrict direct client writes; mutations must pass through validated RPCs.
revoke insert,update,delete on public.wallets,public.wallet_transactions,public.topup_requests,public.withdrawal_requests,public.orders,public.order_status_history from anon,authenticated;


-- =====================================================================
-- SOURCE: supabase/migrations/003_storage_and_financial_hardening.sql
-- =====================================================================
-- Security and private receipt storage hardening for Mersal.
-- Apply after 001_init.sql and 002_operational_functions.sql.

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('payment-receipts','payment-receipts',false,10485760,array['image/jpeg','image/png','image/webp','application/pdf'])
on conflict (id) do update set public=false,file_size_limit=10485760,allowed_mime_types=excluded.allowed_mime_types;

drop policy if exists mersal_receipt_upload_own on storage.objects;
create policy mersal_receipt_upload_own on storage.objects
for insert to authenticated
with check (
 bucket_id='payment-receipts'
 and (storage.foldername(name))[1]=auth.uid()::text
);

drop policy if exists mersal_receipt_read_own_or_admin on storage.objects;
create policy mersal_receipt_read_own_or_admin on storage.objects
for select to authenticated
using (
 bucket_id='payment-receipts'
 and (
   (storage.foldername(name))[1]=auth.uid()::text
   or public.is_admin()
 )
);

create or replace function public.submit_manual_topup(
 p_amount numeric,p_method_id uuid,p_receipt_path text,p_reference text default null
) returns uuid language plpgsql security definer set search_path=public as $$
declare v_id uuid;
begin
 if auth.uid() is null then raise exception 'authentication required'; end if;
 if not exists(select 1 from public.user_roles where user_id=auth.uid() and role='citizen') then raise exception 'citizen role required'; end if;
 if p_amount is null or p_amount<=0 or p_amount>100000 then raise exception 'invalid amount'; end if;
 if p_receipt_path is null or p_receipt_path not like auth.uid()::text||'/%' then raise exception 'invalid receipt path'; end if;
 if not exists(select 1 from storage.objects where bucket_id='payment-receipts' and name=p_receipt_path) then raise exception 'receipt file not found'; end if;
 if p_method_id is not null and not exists(select 1 from public.payment_methods where id=p_method_id and active=true) then raise exception 'payment method unavailable'; end if;
 insert into public.topup_requests(user_id,amount,method_id,receipt_path,reference)
 values(auth.uid(),p_amount,p_method_id,p_receipt_path,nullif(trim(p_reference),'')) returning id into v_id;
 insert into public.audit_logs(user_id,action,details) values(auth.uid(),'topup.submitted',jsonb_build_object('request_id',v_id,'amount',p_amount));
 return v_id;
end $$;
revoke all on function public.submit_manual_topup(numeric,uuid,text,text) from public;
grant execute on function public.submit_manual_topup(numeric,uuid,text,text) to authenticated;

create or replace function public.request_withdrawal(
 p_amount numeric,p_provider text,p_destination text
) returns uuid language plpgsql security definer set search_path=public as $$
declare w public.wallets; v_id uuid;
begin
 if auth.uid() is null then raise exception 'authentication required'; end if;
 if not exists(select 1 from public.user_roles where user_id=auth.uid() and role in ('captain','business')) then raise exception 'professional role required'; end if;
 if p_amount is null or p_amount<=0 or p_amount>100000 then raise exception 'invalid amount'; end if;
 if p_provider not in ('PalPay','Jawwal Pay','حوال باي') or length(trim(coalesce(p_destination,'')))<5 then raise exception 'invalid payout details'; end if;
 select * into w from public.wallets
 where owner_id=auth.uid() and wallet_type in ('captain','business') for update;
 if not found or w.balance<p_amount then raise exception 'insufficient funds'; end if;
 update public.wallets set balance=balance-p_amount where id=w.id;
 insert into public.wallet_transactions(wallet_id,amount,direction,kind,description)
 values(w.id,p_amount,'debit','withdrawal_hold','حجز مبلغ بانتظار مراجعة طلب السحب');
 insert into public.withdrawal_requests(user_id,amount,provider,destination)
 values(auth.uid(),p_amount,p_provider,trim(p_destination)) returning id into v_id;
 insert into public.audit_logs(user_id,action,details)
 values(auth.uid(),'withdrawal.requested',jsonb_build_object('request_id',v_id,'amount',p_amount,'provider',p_provider));
 return v_id;
end $$;
revoke all on function public.request_withdrawal(numeric,text,text) from public;
grant execute on function public.request_withdrawal(numeric,text,text) to authenticated;

-- Do not grant direct table writes to browser clients.
revoke insert,update,delete on public.wallets,public.wallet_transactions,public.topup_requests,
 public.withdrawal_requests,public.orders,public.order_status_history from anon,authenticated;


-- =====================================================================
-- SOURCE: supabase/migrations/004_admin_control_center.sql
-- =====================================================================
-- Mersal Admin Control Center: zones, route prices, payment channels and payout review.
-- Apply after migrations 001-003. All mutations are guarded by is_admin().

create or replace function public.admin_upsert_zone(p_id uuid,p_name text,p_active boolean default true)
returns uuid language plpgsql security definer set search_path=public as $$
declare v_id uuid;
begin
 if not public.is_admin() then raise exception 'forbidden'; end if;
 if length(trim(coalesce(p_name,'')))<2 then raise exception 'اسم المنطقة غير صالح'; end if;
 if p_id is null then
  insert into public.delivery_zones(name,active) values(trim(p_name),coalesce(p_active,true)) returning id into v_id;
 else
  update public.delivery_zones set name=trim(p_name),active=coalesce(p_active,true) where id=p_id returning id into v_id;
  if v_id is null then raise exception 'المنطقة غير موجودة'; end if;
 end if;
 insert into public.audit_logs(user_id,action,details) values(auth.uid(),'admin.zone.upsert',jsonb_build_object('id',v_id,'name',trim(p_name),'active',p_active));
 return v_id;
end $$;

create or replace function public.admin_upsert_price(p_id uuid,p_from_zone uuid,p_to_zone uuid,p_price numeric)
returns uuid language plpgsql security definer set search_path=public as $$
declare v_id uuid;
begin
 if not public.is_admin() then raise exception 'forbidden'; end if;
 if p_from_zone is null or p_to_zone is null or p_price is null or p_price<0 or p_price>100000 then raise exception 'بيانات السعر غير صالحة'; end if;
 if not exists(select 1 from public.delivery_zones where id=p_from_zone and active) or not exists(select 1 from public.delivery_zones where id=p_to_zone and active) then raise exception 'يجب اختيار منطقتين مفعّلتين'; end if;
 if p_id is null then
  insert into public.delivery_prices(from_zone,to_zone,price) values(p_from_zone,p_to_zone,p_price)
  on conflict(from_zone,to_zone) do update set price=excluded.price returning id into v_id;
 else
  update public.delivery_prices set from_zone=p_from_zone,to_zone=p_to_zone,price=p_price where id=p_id returning id into v_id;
  if v_id is null then raise exception 'مسار التسعير غير موجود'; end if;
 end if;
 insert into public.audit_logs(user_id,action,details) values(auth.uid(),'admin.route_price.upsert',jsonb_build_object('id',v_id,'from_zone',p_from_zone,'to_zone',p_to_zone,'price',p_price));
 return v_id;
end $$;

create or replace function public.admin_upsert_payment_method(p_id uuid,p_name text,p_account_name text,p_account_number text,p_instructions text,p_active boolean default true)
returns uuid language plpgsql security definer set search_path=public as $$
declare v_id uuid;
begin
 if not public.is_admin() then raise exception 'forbidden'; end if;
 if length(trim(coalesce(p_name,'')))<2 or length(trim(coalesce(p_account_number,'')))<3 then raise exception 'بيانات وسيلة الدفع غير مكتملة'; end if;
 if p_id is null then
  insert into public.payment_methods(name,account_name,account_number,instructions,active)
  values(trim(p_name),nullif(trim(p_account_name),''),trim(p_account_number),nullif(trim(p_instructions),''),coalesce(p_active,true)) returning id into v_id;
 else
  update public.payment_methods set name=trim(p_name),account_name=nullif(trim(p_account_name),''),account_number=trim(p_account_number),instructions=nullif(trim(p_instructions),''),active=coalesce(p_active,true) where id=p_id returning id into v_id;
  if v_id is null then raise exception 'وسيلة الدفع غير موجودة'; end if;
 end if;
 insert into public.audit_logs(user_id,action,details) values(auth.uid(),'admin.payment_method.upsert',jsonb_build_object('id',v_id,'name',trim(p_name),'active',p_active));
 return v_id;
end $$;

create or replace function public.admin_review_withdrawal(p_request_id uuid,p_paid boolean,p_reason text default null,p_provider_reference text default null)
returns void language plpgsql security definer set search_path=public as $$
declare r public.withdrawal_requests; w public.wallets;
begin
 if not public.is_admin() then raise exception 'forbidden'; end if;
 select * into r from public.withdrawal_requests where id=p_request_id for update;
 if not found or r.status<>'pending' then raise exception 'طلب السحب غير متاح للمراجعة'; end if;
 if p_paid then
  update public.withdrawal_requests set status='paid',reviewed_by=auth.uid(),provider_reference=nullif(trim(p_provider_reference),''),review_reason=null where id=r.id;
 else
  select * into w from public.wallets where owner_id=r.user_id and wallet_type in ('captain','business') for update;
  if not found then raise exception 'محفظة المستفيد غير موجودة؛ لم يتم إرجاع المبلغ'; end if;
  update public.wallets set balance=balance+r.amount where id=w.id;
  insert into public.wallet_transactions(wallet_id,amount,direction,kind,reference_id,description)
  values(w.id,r.amount,'credit','withdrawal_reversal',r.id,'إرجاع مبلغ طلب سحب مرفوض');
  update public.withdrawal_requests set status='rejected',reviewed_by=auth.uid(),review_reason=coalesce(nullif(trim(p_reason),''),'تم رفض طلب السحب') where id=r.id;
 end if;
 insert into public.audit_logs(user_id,action,details)
 values(auth.uid(),case when p_paid then 'admin.withdrawal.paid' else 'admin.withdrawal.rejected' end,
 jsonb_build_object('request_id',r.id,'amount',r.amount,'user_id',r.user_id,'reason',p_reason,'provider_reference',p_provider_reference));
end $$;

revoke all on function public.admin_upsert_zone(uuid,text,boolean) from public;
revoke all on function public.admin_upsert_price(uuid,uuid,uuid,numeric) from public;
revoke all on function public.admin_upsert_payment_method(uuid,text,text,text,text,boolean) from public;
revoke all on function public.admin_review_withdrawal(uuid,boolean,text,text) from public;
grant execute on function public.admin_upsert_zone(uuid,text,boolean),public.admin_upsert_price(uuid,uuid,uuid,numeric),public.admin_upsert_payment_method(uuid,text,text,text,text,boolean),public.admin_review_withdrawal(uuid,boolean,text,text) to authenticated;


-- Tie each new payout hold to the exact wallet so multi-role accounts are reconciled safely.
alter table public.withdrawal_requests
 add column if not exists wallet_id uuid references public.wallets(id);

create or replace function public.request_withdrawal(
 p_amount numeric,p_provider text,p_destination text
) returns uuid language plpgsql security definer set search_path=public as $$
declare w public.wallets; v_id uuid;
begin
 if auth.uid() is null then raise exception 'authentication required'; end if;
 if not exists(select 1 from public.user_roles where user_id=auth.uid() and role in ('captain','business')) then raise exception 'professional role required'; end if;
 if p_amount is null or p_amount<=0 or p_amount>100000 then raise exception 'invalid amount'; end if;
 if p_provider not in ('PalPay','Jawwal Pay','حوال باي') or length(trim(coalesce(p_destination,'')))<5 then raise exception 'invalid payout details'; end if;
 select * into w from public.wallets
 where owner_id=auth.uid() and wallet_type=case
  when exists(select 1 from public.user_roles where user_id=auth.uid() and role='captain') then 'captain'::public.app_role
  else 'business'::public.app_role end
 for update;
 if not found or w.balance<p_amount then raise exception 'insufficient funds'; end if;
 insert into public.withdrawal_requests(user_id,amount,provider,destination,wallet_id)
 values(auth.uid(),p_amount,p_provider,trim(p_destination),w.id) returning id into v_id;
 update public.wallets set balance=balance-p_amount where id=w.id;
 insert into public.wallet_transactions(wallet_id,amount,direction,kind,reference_id,description)
 values(w.id,p_amount,'debit','withdrawal_hold',v_id,'حجز مبلغ طلب سحب قيد المراجعة');
 insert into public.audit_logs(user_id,action,details)
 values(auth.uid(),'withdrawal.requested',jsonb_build_object('request_id',v_id,'amount',p_amount,'provider',p_provider,'wallet_id',w.id));
 return v_id;
end $$;

create or replace function public.admin_review_withdrawal(p_request_id uuid,p_paid boolean,p_reason text default null,p_provider_reference text default null)
returns void language plpgsql security definer set search_path=public as $$
declare r public.withdrawal_requests; w public.wallets;
begin
 if not public.is_admin() then raise exception 'forbidden'; end if;
 select * into r from public.withdrawal_requests where id=p_request_id for update;
 if not found or r.status<>'pending' then raise exception 'طلب السحب غير متاح للمراجعة'; end if;
 if p_paid then
  if length(trim(coalesce(p_provider_reference,'')))<3 then raise exception 'مرجع التحويل مطلوب لتأكيد الدفع'; end if;
  update public.withdrawal_requests set status='paid',reviewed_by=auth.uid(),provider_reference=trim(p_provider_reference),review_reason=null where id=r.id;
 else
  if r.wallet_id is not null then
   select * into w from public.wallets where id=r.wallet_id for update;
  else
   select * into w from public.wallets where owner_id=r.user_id and wallet_type in ('captain','business')
   order by case wallet_type when 'captain' then 0 else 1 end limit 1 for update;
  end if;
  if not found then raise exception 'محفظة المستفيد غير موجودة؛ لم يتم إرجاع المبلغ'; end if;
  update public.wallets set balance=balance+r.amount where id=w.id;
  insert into public.wallet_transactions(wallet_id,amount,direction,kind,reference_id,description)
  values(w.id,r.amount,'credit','withdrawal_reversal',r.id,'إرجاع مبلغ طلب سحب مرفوض');
  update public.withdrawal_requests set status='rejected',reviewed_by=auth.uid(),review_reason=coalesce(nullif(trim(p_reason),''),'تم رفض طلب السحب') where id=r.id;
 end if;
 insert into public.audit_logs(user_id,action,details)
 values(auth.uid(),case when p_paid then 'admin.withdrawal.paid' else 'admin.withdrawal.rejected' end,
 jsonb_build_object('request_id',r.id,'amount',r.amount,'user_id',r.user_id,'wallet_id',coalesce(r.wallet_id,w.id),'reason',p_reason,'provider_reference',p_provider_reference));
end $$;

revoke all on function public.request_withdrawal(numeric,text,text) from public;
grant execute on function public.request_withdrawal(numeric,text,text) to authenticated;


-- =====================================================================
-- SOURCE: supabase/migrations/005_discount_coupons.sql
-- =====================================================================
-- Mersal discount coupons. Coupon discounts are funded by the platform and apply to delivery fees only.
create table if not exists public.discount_coupons(
 id uuid primary key default gen_random_uuid(),
 code text not null unique,
 description text,
 discount_type text not null check(discount_type in ('percent','fixed')),
 discount_value numeric(12,2) not null check(discount_value>0),
 min_order_total numeric(12,2) not null default 0 check(min_order_total>=0),
 max_discount numeric(12,2) check(max_discount is null or max_discount>0),
 starts_at timestamptz,
 ends_at timestamptz,
 usage_limit integer check(usage_limit is null or usage_limit>0),
 usage_count integer not null default 0 check(usage_count>=0),
 per_user_limit integer not null default 1 check(per_user_limit>0),
 active boolean not null default true,
 created_by uuid references auth.users(id),
 created_at timestamptz not null default now(),
 check(ends_at is null or starts_at is null or ends_at>starts_at),
 check(discount_type<>'percent' or discount_value<=100)
);
create table if not exists public.coupon_redemptions(
 id uuid primary key default gen_random_uuid(),
 coupon_id uuid not null references public.discount_coupons(id),
 user_id uuid not null references auth.users(id),
 order_id uuid not null unique references public.orders(id),
 discount_amount numeric(12,2) not null check(discount_amount>0),
 created_at timestamptz not null default now()
);
alter table public.orders add column if not exists discount_amount numeric(12,2) not null default 0 check(discount_amount>=0);
alter table public.orders add column if not exists coupon_code text;
alter table public.discount_coupons enable row level security;
alter table public.coupon_redemptions enable row level security;
drop policy if exists coupon_admin_read on public.discount_coupons;
create policy coupon_admin_read on public.discount_coupons for select to authenticated using(public.is_admin());
drop policy if exists coupon_redemption_read on public.coupon_redemptions;
create policy coupon_redemption_read on public.coupon_redemptions for select to authenticated using(user_id=auth.uid() or public.is_admin());
revoke all on public.discount_coupons,public.coupon_redemptions from anon,authenticated;

create or replace function public.admin_upsert_coupon(
 p_id uuid,p_code text,p_description text,p_discount_type text,p_discount_value numeric,
 p_min_order_total numeric,p_max_discount numeric,p_starts_at timestamptz,p_ends_at timestamptz,
 p_usage_limit integer,p_per_user_limit integer,p_active boolean
) returns uuid language plpgsql security definer set search_path=public as $$
declare v_id uuid; v_code text:=upper(trim(coalesce(p_code,'')));
begin
 if not public.is_admin() then raise exception 'forbidden'; end if;
 if v_code !~ '^[A-Z0-9_-]{3,32}$' then raise exception 'رمز الكوبون يجب أن يكون من 3 إلى 32 حرفاً أو رقماً'; end if;
 if p_discount_type not in ('percent','fixed') or p_discount_value is null or p_discount_value<=0 or (p_discount_type='percent' and p_discount_value>100) then raise exception 'قيمة الخصم غير صالحة'; end if;
 if coalesce(p_min_order_total,0)<0 or (p_max_discount is not null and p_max_discount<=0) or coalesce(p_per_user_limit,1)<1 or (p_usage_limit is not null and p_usage_limit<1) then raise exception 'شروط الكوبون غير صالحة'; end if;
 if p_starts_at is not null and p_ends_at is not null and p_ends_at<=p_starts_at then raise exception 'تاريخ الانتهاء يجب أن يكون بعد البداية'; end if;
 if p_id is null then
  insert into public.discount_coupons(code,description,discount_type,discount_value,min_order_total,max_discount,starts_at,ends_at,usage_limit,per_user_limit,active,created_by)
  values(v_code,nullif(trim(p_description),''),p_discount_type,p_discount_value,coalesce(p_min_order_total,0),p_max_discount,p_starts_at,p_ends_at,p_usage_limit,coalesce(p_per_user_limit,1),coalesce(p_active,true),auth.uid()) returning id into v_id;
 else
  update public.discount_coupons set code=v_code,description=nullif(trim(p_description),''),discount_type=p_discount_type,discount_value=p_discount_value,min_order_total=coalesce(p_min_order_total,0),max_discount=p_max_discount,starts_at=p_starts_at,ends_at=p_ends_at,usage_limit=p_usage_limit,per_user_limit=coalesce(p_per_user_limit,1),active=coalesce(p_active,true)
  where id=p_id returning id into v_id;
  if v_id is null then raise exception 'الكوبون غير موجود'; end if;
 end if;
 insert into public.audit_logs(user_id,action,details) values(auth.uid(),'admin.coupon.upsert',jsonb_build_object('id',v_id,'code',v_code,'active',p_active));
 return v_id;
end $$;

create or replace function public.coupon_quote(p_code text,p_items_total numeric,p_delivery_fee numeric)
returns table(valid boolean,discount_amount numeric,message text,normalized_code text)
language plpgsql security definer set search_path=public as $$
declare c public.discount_coupons; v_count integer; v_discount numeric(12,2);
begin
 if auth.uid() is null or not exists(select 1 from public.user_roles where user_id=auth.uid() and role='citizen') then raise exception 'يلزم الدخول بحساب مواطن'; end if;
 if p_items_total is null or p_items_total<0 or p_delivery_fee is null or p_delivery_fee<0 then raise exception 'بيانات الطلب غير صالحة'; end if;
 select * into c from public.discount_coupons where code=upper(trim(coalesce(p_code,''))) and active;
 if not found then return query select false,0::numeric,'الكوبون غير صحيح أو غير مفعّل',upper(trim(coalesce(p_code,''))); return; end if;
 if c.starts_at is not null and now()<c.starts_at then return query select false,0::numeric,'لم يبدأ تفعيل هذا الكوبون بعد',c.code; return; end if;
 if c.ends_at is not null and now()>c.ends_at then return query select false,0::numeric,'انتهت صلاحية الكوبون',c.code; return; end if;
 if c.usage_limit is not null and c.usage_count>=c.usage_limit then return query select false,0::numeric,'اكتمل العدد المسموح لاستخدام الكوبون',c.code; return; end if;
 select count(*) into v_count from public.coupon_redemptions where coupon_id=c.id and user_id=auth.uid();
 if v_count>=c.per_user_limit then return query select false,0::numeric,'وصلت للحد المسموح لاستخدام هذا الكوبون',c.code; return; end if;
 if p_items_total+p_delivery_fee<c.min_order_total then return query select false,0::numeric,'الطلب لا يحقق الحد الأدنى للكوبون',c.code; return; end if;
 v_discount:=case when c.discount_type='percent' then round(p_delivery_fee*c.discount_value/100,2) else least(c.discount_value,p_delivery_fee) end;
 if c.max_discount is not null then v_discount:=least(v_discount,c.max_discount); end if;
 v_discount:=least(v_discount,p_delivery_fee);
 if v_discount<=0 then return query select false,0::numeric,'لا توجد أجرة توصيل قابلة للخصم في هذا الطلب',c.code; return; end if;
 return query select true,v_discount,'تم تطبيق الكوبون بنجاح',c.code;
end $$;

drop function if exists public.create_order_secure(uuid,uuid,numeric,text,text);
create or replace function public.create_order_secure(
 p_from_zone uuid,p_to_zone uuid,p_items_total numeric,p_delivery_address text,p_notes text default null,p_coupon_code text default null
) returns uuid language plpgsql security definer set search_path=public as $$
declare v_fee numeric(12,2);v_id uuid; c public.discount_coupons; v_discount numeric(12,2):=0; v_code text;
begin
 if auth.uid() is null then raise exception 'authentication required'; end if;
 if not exists(select 1 from public.user_roles where user_id=auth.uid() and role='citizen') then raise exception 'citizen role required'; end if;
 if p_items_total is null or p_items_total<0 or length(trim(coalesce(p_delivery_address,'')))<4 then raise exception 'invalid order details'; end if;
 select price into v_fee from public.delivery_prices where from_zone=p_from_zone and to_zone=p_to_zone;
 if v_fee is null then raise exception 'لا يوجد سعر معتمد لهذا المسار'; end if;
 if not exists(select 1 from public.delivery_zones where id=p_from_zone and active=true) or not exists(select 1 from public.delivery_zones where id=p_to_zone and active=true) then raise exception 'منطقة غير متاحة'; end if;
 if nullif(trim(p_coupon_code),'') is not null then
  select * into c from public.discount_coupons where code=upper(trim(p_coupon_code)) for update;
  if not found or not c.active then raise exception 'الكوبون غير صحيح أو غير مفعّل'; end if;
  if (c.starts_at is not null and now()<c.starts_at) or (c.ends_at is not null and now()>c.ends_at) then raise exception 'الكوبون خارج فترة الصلاحية'; end if;
  if c.usage_limit is not null and c.usage_count>=c.usage_limit then raise exception 'اكتمل العدد المسموح لاستخدام الكوبون'; end if;
  if (select count(*) from public.coupon_redemptions where coupon_id=c.id and user_id=auth.uid())>=c.per_user_limit then raise exception 'وصلت للحد المسموح لاستخدام هذا الكوبون'; end if;
  if p_items_total+v_fee<c.min_order_total then raise exception 'الطلب لا يحقق الحد الأدنى للكوبون'; end if;
  v_discount:=case when c.discount_type='percent' then round(v_fee*c.discount_value/100,2) else least(c.discount_value,v_fee) end;
  if c.max_discount is not null then v_discount:=least(v_discount,c.max_discount); end if;
  v_discount:=least(v_discount,v_fee);v_code:=c.code;
 end if;
 insert into public.orders(citizen_id,from_zone,to_zone,delivery_fee,items_total,total,delivery_address,notes,discount_amount,coupon_code)
 values(auth.uid(),p_from_zone,p_to_zone,v_fee,p_items_total,p_items_total+v_fee-v_discount,trim(p_delivery_address),nullif(trim(p_notes),''),v_discount,v_code) returning id into v_id;
 if v_discount>0 then
  insert into public.coupon_redemptions(coupon_id,user_id,order_id,discount_amount) values(c.id,auth.uid(),v_id,v_discount);
  update public.discount_coupons set usage_count=usage_count+1 where id=c.id;
 end if;
 insert into public.order_status_history(order_id,new_status,changed_by,note) values(v_id,'pending',auth.uid(),case when v_discount>0 then 'إنشاء الطلب مع كوبون خصم' else 'إنشاء الطلب' end);
 return v_id;
end $$;
revoke all on function public.coupon_quote(text,numeric,numeric) from public;
grant execute on function public.coupon_quote(text,numeric,numeric) to authenticated;
revoke all on function public.admin_upsert_coupon(uuid,text,text,text,numeric,numeric,numeric,timestamptz,timestamptz,integer,integer,boolean) from public;
grant execute on function public.admin_upsert_coupon(uuid,text,text,text,numeric,numeric,numeric,timestamptz,timestamptz,integer,integer,boolean) to authenticated;
revoke all on function public.create_order_secure(uuid,uuid,numeric,text,text,text) from public;
grant execute on function public.create_order_secure(uuid,uuid,numeric,text,text,text) to authenticated;
