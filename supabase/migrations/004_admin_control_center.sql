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
