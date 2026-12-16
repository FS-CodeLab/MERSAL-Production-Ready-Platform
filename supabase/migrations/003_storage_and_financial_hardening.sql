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
