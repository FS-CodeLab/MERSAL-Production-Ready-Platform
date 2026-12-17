-- MERSAL 002: professional onboarding, internal wallet transfers, withdrawal settlement.
-- Run after 001_init.sql. All financial changes are transactional RPCs; never edit balances from the browser.

create table if not exists public.professional_applications (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 application_type text not null check(application_type in ('captain','business')),
 full_name text not null,
 phone text not null,
 business_name text,
 business_type text,
 vehicle_type text,
 city text,
 work_zone text,
 address text,
 documents jsonb not null default '[]'::jsonb,
 status text not null default 'pending' check(status in ('pending','approved','rejected')),
 review_reason text,
 reviewed_by uuid references auth.users(id),
 reviewed_at timestamptz,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(user_id,application_type)
);

create table if not exists public.captain_profiles (
 user_id uuid primary key references auth.users(id) on delete cascade,
 vehicle_type text not null,
 city text,
 work_zone text,
 application_id uuid unique references public.professional_applications(id),
 approved_at timestamptz not null default now()
);
create table if not exists public.business_profiles (
 user_id uuid primary key references auth.users(id) on delete cascade,
 business_name text not null,
 business_type text not null,
 city text,
 address text,
 application_id uuid unique references public.professional_applications(id),
 approved_at timestamptz not null default now()
);

alter table public.professional_applications enable row level security;
alter table public.captain_profiles enable row level security;
alter table public.business_profiles enable row level security;

drop policy if exists professional_application_read on public.professional_applications;
create policy professional_application_read on public.professional_applications
 for select to authenticated using(user_id=auth.uid() or public.is_admin());
drop policy if exists captain_profile_read on public.captain_profiles;
create policy captain_profile_read on public.captain_profiles
 for select to authenticated using(user_id=auth.uid() or public.is_admin());
drop policy if exists business_profile_read on public.business_profiles;
create policy business_profile_read on public.business_profiles
 for select to authenticated using(user_id=auth.uid() or public.is_admin());

create or replace function public.submit_professional_application(
 p_type text,p_full_name text,p_phone text,p_business_name text default null,
 p_business_type text default null,p_vehicle_type text default null,
 p_city text default null,p_work_zone text default null,p_address text default null,
 p_documents jsonb default '[]'::jsonb
) returns uuid language plpgsql security definer set search_path=public as $$
declare v_id uuid;
begin
 if auth.uid() is null then raise exception 'authentication required'; end if;
 if p_type not in ('captain','business') then raise exception 'invalid application type'; end if;
 if nullif(trim(p_full_name),'') is null or nullif(trim(p_phone),'') is null then raise exception 'name and phone are required'; end if;
 if p_type='captain' and nullif(trim(p_vehicle_type),'') is null then raise exception 'vehicle type is required'; end if;
 if p_type='business' and (nullif(trim(p_business_name),'') is null or nullif(trim(p_business_type),'') is null) then raise exception 'business name and type are required'; end if;
 insert into public.professional_applications(user_id,application_type,full_name,phone,business_name,business_type,vehicle_type,city,work_zone,address,documents,status,review_reason,reviewed_by,reviewed_at,updated_at)
 values(auth.uid(),p_type,trim(p_full_name),trim(p_phone),nullif(trim(p_business_name),''),nullif(trim(p_business_type),''),nullif(trim(p_vehicle_type),''),nullif(trim(p_city),''),nullif(trim(p_work_zone),''),nullif(trim(p_address),''),coalesce(p_documents,'[]'::jsonb),'pending',null,null,null,now())
 on conflict(user_id,application_type) do update set
 full_name=excluded.full_name,phone=excluded.phone,business_name=excluded.business_name,business_type=excluded.business_type,
 vehicle_type=excluded.vehicle_type,city=excluded.city,work_zone=excluded.work_zone,address=excluded.address,
 documents=excluded.documents,status='pending',review_reason=null,reviewed_by=null,reviewed_at=null,updated_at=now()
 where public.professional_applications.status='rejected'
 returning id into v_id;
 if v_id is null then raise exception 'يوجد طلب قيد المراجعة أو حساب معتمد بالفعل'; end if;
 update public.profiles set full_name=trim(p_full_name),phone=trim(p_phone) where id=auth.uid();
 return v_id;
end $$;

create or replace function public.admin_review_professional_application(p_application_id uuid,p_approved boolean,p_reason text default null)
returns void language plpgsql security definer set search_path=public as $$
declare a public.professional_applications;
begin
 if not public.is_admin() then raise exception 'forbidden'; end if;
 select * into a from public.professional_applications where id=p_application_id for update;
 if not found or a.status<>'pending' then raise exception 'application unavailable'; end if;
 if not p_approved and nullif(trim(p_reason),'') is null then raise exception 'سبب الرفض مطلوب'; end if;
 update public.professional_applications set status=case when p_approved then 'approved' else 'rejected' end,
 review_reason=case when p_approved then null else trim(p_reason) end,reviewed_by=auth.uid(),reviewed_at=now(),updated_at=now() where id=a.id;
 if p_approved and a.application_type='captain' then
  insert into public.user_roles(user_id,role) values(a.user_id,'captain') on conflict do nothing;
  insert into public.wallets(owner_id,wallet_type) values(a.user_id,'captain') on conflict do nothing;
  insert into public.captain_profiles(user_id,vehicle_type,city,work_zone,application_id) values(a.user_id,a.vehicle_type,a.city,a.work_zone,a.id)
  on conflict(user_id) do update set vehicle_type=excluded.vehicle_type,city=excluded.city,work_zone=excluded.work_zone,application_id=excluded.application_id,approved_at=now();
 elsif p_approved and a.application_type='business' then
  insert into public.user_roles(user_id,role) values(a.user_id,'business') on conflict do nothing;
  insert into public.wallets(owner_id,wallet_type) values(a.user_id,'business') on conflict do nothing;
  insert into public.business_profiles(user_id,business_name,business_type,city,address,application_id) values(a.user_id,a.business_name,a.business_type,a.city,a.address,a.id)
  on conflict(user_id) do update set business_name=excluded.business_name,business_type=excluded.business_type,city=excluded.city,address=excluded.address,application_id=excluded.application_id,approved_at=now();
 end if;
 insert into public.audit_logs(user_id,action,details) values(auth.uid(),'professional_application_review',jsonb_build_object('application_id',a.id,'applicant_id',a.user_id,'type',a.application_type,'approved',p_approved));
end $$;

alter table public.withdrawal_requests add column if not exists wallet_id uuid references public.wallets(id);

create or replace function public.request_withdrawal(p_amount numeric,p_provider text,p_destination text)
returns uuid language plpgsql security definer set search_path=public as $$
declare w public.wallets; v_type public.app_role; v_id uuid;
begin
 if auth.uid() is null or p_amount is null or p_amount<=0 or nullif(trim(p_provider),'') is null or nullif(trim(p_destination),'') is null then raise exception 'invalid withdrawal request'; end if;
 select role into v_type from public.user_roles where user_id=auth.uid() and role in ('captain','business') order by case when role='captain' then 1 else 2 end limit 1;
 if v_type is null then raise exception 'professional role required'; end if;
 select * into w from public.wallets where owner_id=auth.uid() and wallet_type=v_type for update;
 if not found or w.balance<p_amount then raise exception 'insufficient funds'; end if;
 update public.wallets set balance=balance-p_amount where id=w.id;
 insert into public.wallet_transactions(wallet_id,amount,direction,kind,description) values(w.id,p_amount,'debit','withdrawal_hold','حجز مبلغ طلب سحب');
 insert into public.withdrawal_requests(user_id,wallet_id,amount,provider,destination) values(auth.uid(),w.id,p_amount,trim(p_provider),trim(p_destination)) returning id into v_id;
 return v_id;
end $$;

create table if not exists public.wallet_transfers (
 id uuid primary key default gen_random_uuid(),
 sender_wallet_id uuid not null references public.wallets(id),
 recipient_wallet_id uuid not null references public.wallets(id),
 sender_user_id uuid not null references auth.users(id),
 recipient_user_id uuid not null references auth.users(id),
 amount numeric(14,2) not null check(amount>0),
 currency text not null default 'ILS',
 note text,
 created_at timestamptz not null default now(),
 check(sender_wallet_id<>recipient_wallet_id)
);
alter table public.wallet_transfers enable row level security;
drop policy if exists wallet_transfer_read on public.wallet_transfers;
create policy wallet_transfer_read on public.wallet_transfers for select to authenticated
 using(sender_user_id=auth.uid() or recipient_user_id=auth.uid() or public.is_admin());

create or replace function public.transfer_wallet_by_phone(p_recipient_phone text,p_amount numeric,p_note text default null)
returns uuid language plpgsql security definer set search_path=public as $$
declare sw public.wallets; rw public.wallets; rid uuid; v_id uuid; v_phone text;
begin
 if auth.uid() is null or p_amount is null or p_amount<=0 then raise exception 'invalid transfer'; end if;
 select phone into v_phone from public.profiles where id=auth.uid();
 select * into sw from public.wallets where owner_id=auth.uid() and wallet_type in ('citizen','captain','business') order by case wallet_type when 'captain' then 1 when 'business' then 2 else 3 end limit 1;
 if not found then raise exception 'sender wallet not found'; end if;
 if (select count(*) from public.profiles where phone=trim(p_recipient_phone) and id<>auth.uid())<>1 then raise exception 'رقم المستلم غير موجود أو غير فريد'; end if;
 select id into rid from public.profiles where phone=trim(p_recipient_phone) and id<>auth.uid();
 select * into rw from public.wallets where owner_id=rid and wallet_type in ('citizen','captain','business') order by case when wallet_type=sw.wallet_type then 0 when wallet_type='citizen' then 1 else 2 end limit 1;
 if not found then raise exception 'recipient wallet not found'; end if;
 perform 1 from public.wallets where id in (sw.id,rw.id) order by id for update;
 select * into sw from public.wallets where id=sw.id;
 select * into rw from public.wallets where id=rw.id;
 if sw.currency<>rw.currency then raise exception 'currency mismatch'; end if;
 if sw.balance<p_amount then raise exception 'insufficient funds'; end if;
 update public.wallets set balance=balance-p_amount where id=sw.id;
 update public.wallets set balance=balance+p_amount where id=rw.id;
 insert into public.wallet_transfers(sender_wallet_id,recipient_wallet_id,sender_user_id,recipient_user_id,amount,currency,note)
 values(sw.id,rw.id,auth.uid(),rid,p_amount,sw.currency,nullif(trim(p_note),'')) returning id into v_id;
 insert into public.wallet_transactions(wallet_id,amount,direction,kind,reference_id,description)
 values(sw.id,p_amount,'debit','internal_transfer',v_id,'تحويل إلى رقم '||trim(p_recipient_phone)),
       (rw.id,p_amount,'credit','internal_transfer',v_id,'تحويل وارد');
 insert into public.audit_logs(user_id,action,details) values(auth.uid(),'wallet_internal_transfer',jsonb_build_object('transfer_id',v_id,'recipient_id',rid,'amount',p_amount));
 return v_id;
end $$;

create or replace function public.admin_review_withdrawal(p_request_id uuid,p_paid boolean,p_provider_reference text default null,p_reason text default null)
returns void language plpgsql security definer set search_path=public as $$
declare r public.withdrawal_requests; w public.wallets; wt public.app_role;
begin
 if not public.is_admin() then raise exception 'forbidden'; end if;
 select * into r from public.withdrawal_requests where id=p_request_id for update;
 if not found or r.status<>'pending' then raise exception 'withdrawal unavailable'; end if;
 if p_paid then
  if nullif(trim(p_provider_reference),'') is null then raise exception 'provider reference required'; end if;
  update public.withdrawal_requests set status='paid',provider_reference=trim(p_provider_reference),reviewed_by=auth.uid() where id=r.id;
 else
  if nullif(trim(p_reason),'') is null then raise exception 'rejection reason required'; end if;
  if r.wallet_id is not null then
   select * into w from public.wallets where id=r.wallet_id for update;
  else
   select role into wt from public.user_roles where user_id=r.user_id and role in ('captain','business') order by case when role='captain' then 1 else 2 end limit 1;
   if wt is null then raise exception 'wallet role unavailable'; end if;
   select * into w from public.wallets where owner_id=r.user_id and wallet_type=wt for update;
  end if;
  update public.wallets set balance=balance+r.amount where id=w.id;
  insert into public.wallet_transactions(wallet_id,amount,direction,kind,reference_id,description)
   values(w.id,r.amount,'credit','withdrawal_refund',r.id,trim(p_reason));
  update public.withdrawal_requests set status='rejected',review_reason=trim(p_reason),reviewed_by=auth.uid() where id=r.id;
 end if;
 insert into public.audit_logs(user_id,action,details) values(auth.uid(),'withdrawal_review',jsonb_build_object('request_id',r.id,'paid',p_paid,'amount',r.amount));
end $$;

revoke all on function public.submit_professional_application(text,text,text,text,text,text,text,text,text,jsonb) from public;
grant execute on function public.submit_professional_application(text,text,text,text,text,text,text,text,text,jsonb) to authenticated;
revoke all on function public.admin_review_professional_application(uuid,boolean,text) from public;
grant execute on function public.admin_review_professional_application(uuid,boolean,text) to authenticated;
revoke all on function public.transfer_wallet_by_phone(text,numeric,text) from public;
grant execute on function public.transfer_wallet_by_phone(text,numeric,text) to authenticated;
revoke all on function public.admin_review_withdrawal(uuid,boolean,text,text) from public;
grant execute on function public.admin_review_withdrawal(uuid,boolean,text,text) to authenticated;
