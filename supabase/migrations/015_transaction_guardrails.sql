
-- MERSAL 015: transaction guardrails and duplicate top-up reference prevention.
create unique index if not exists topup_method_reference_unique
on public.topup_requests(method_id,reference)
where reference is not null and btrim(reference)<>'';

create or replace function public.submit_manual_topup(
 p_amount numeric,p_method_id uuid,p_receipt_path text,p_reference text default null
) returns uuid
language plpgsql security definer set search_path=public as $$
declare v_id uuid;
begin
 if auth.uid() is null then raise exception 'authentication required'; end if;
 perform public.mersal_assert_account_active(auth.uid());
 if p_amount is null or p_amount<=0 then raise exception 'مبلغ الشحن غير صالح'; end if;
 if p_method_id is null or not exists(select 1 from public.payment_methods where id=p_method_id and active=true) then
   raise exception 'وسيلة الدفع غير متاحة حالياً';
 end if;
 if nullif(trim(p_receipt_path),'') is null or p_receipt_path not like auth.uid()::text||'/%' then
   raise exception 'مسار إيصال التحويل غير صالح';
 end if;
 if nullif(trim(p_reference),'') is not null and exists(
   select 1 from public.topup_requests where method_id=p_method_id and reference=trim(p_reference)
 ) then raise exception 'رقم مرجع التحويل مستخدم مسبقاً'; end if;
 insert into public.topup_requests(user_id,amount,method_id,receipt_path,reference)
 values(auth.uid(),round(p_amount,2),p_method_id,trim(p_receipt_path),nullif(trim(p_reference),''))
 returning id into v_id;
 return v_id;
end;
$$;

create or replace function public.request_withdrawal(
 p_amount numeric,p_provider text,p_destination text
) returns uuid
language plpgsql security definer set search_path=public as $$
declare w public.wallets; v_type public.app_role; v_id uuid; v_enabled boolean; v_amount numeric(14,2);
begin
 if auth.uid() is null or p_amount is null or p_amount<=0
    or nullif(trim(p_provider),'') is null or nullif(trim(p_destination),'') is null
 then raise exception 'طلب سحب غير صالح'; end if;
 perform public.mersal_assert_account_active(auth.uid());
 select coalesce((select (setting_value #>> '{}')::boolean
   from public.platform_settings where setting_key='external_transfers_enabled'),false)
 into v_enabled;
 if not v_enabled then raise exception 'التحويلات الخارجية متوقفة لحين تفعيل مزود معتمد'; end if;
 v_amount:=round(p_amount,2);
 if v_amount<=0 then raise exception 'المبلغ بعد التقريب غير صالح'; end if;
 select role into v_type from public.user_roles
 where user_id=auth.uid() and role in ('captain','business')
 order by case when role='captain' then 1 else 2 end limit 1;
 if v_type is null then raise exception 'هذه الخدمة متاحة للكابتن والمتجر فقط'; end if;
 select * into w from public.wallets where owner_id=auth.uid() and wallet_type=v_type for update;
 if not found or w.balance<v_amount then raise exception 'الرصيد غير كافٍ'; end if;
 update public.wallets set balance=balance-v_amount where id=w.id;
 insert into public.wallet_transactions(wallet_id,amount,direction,kind,description)
 values(w.id,v_amount,'debit','withdrawal_hold','حجز مبلغ طلب سحب خارجي');
 insert into public.withdrawal_requests(user_id,wallet_id,amount,provider,destination)
 values(auth.uid(),w.id,v_amount,trim(p_provider),trim(p_destination)) returning id into v_id;
 return v_id;
end;
$$;

create or replace function public.submit_professional_application(
 p_type text,p_full_name text,p_phone text,p_business_name text default null,
 p_business_type text default null,p_vehicle_type text default null,p_city text default null,
 p_work_zone text default null,p_address text default null,p_documents jsonb default '[]'::jsonb
) returns uuid
language plpgsql security definer set search_path=public as $$
declare v_id uuid;
begin
 if auth.uid() is null then raise exception 'authentication required'; end if;
 perform public.mersal_assert_account_active(auth.uid());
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
end;
$$;

revoke all on function public.submit_manual_topup(numeric,uuid,text,text) from public,anon;
grant execute on function public.submit_manual_topup(numeric,uuid,text,text) to authenticated,service_role;
revoke all on function public.request_withdrawal(numeric,text,text) from public,anon;
grant execute on function public.request_withdrawal(numeric,text,text) to authenticated,service_role;
revoke all on function public.submit_professional_application(text,text,text,text,text,text,text,text,text,jsonb) from public,anon;
grant execute on function public.submit_professional_application(text,text,text,text,text,text,text,text,text,jsonb) to authenticated,service_role;
