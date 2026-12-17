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
 if auth.uid() is null or p_actor_id is distinct from auth.uid()
    or not exists(select 1 from public.user_roles where user_id=auth.uid() and role in ('admin','employee')) then
   raise exception 'forbidden';
 end if;
 if not exists(select 1 from public.user_roles ur join public.profiles p on p.id=ur.user_id
   where ur.user_id=p_captain_id and ur.role='captain' and coalesce(p.account_status,'active')='active') then
   raise exception 'captain unavailable';
 end if;
 update public.orders set captain_id=p_captain_id,status='assigned'
 where id=p_order_id and status in ('pending','accepted','ready');
 if not found then raise exception 'order unavailable'; end if;
 insert into public.order_status_history(order_id,new_status,changed_by) values(p_order_id,'assigned',auth.uid());
end $$;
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
