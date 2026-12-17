create or replace function public.create_citizen_order_api(
 p_business_id uuid,p_to_zone uuid,p_delivery_address text,p_notes text,p_items jsonb,p_idempotency_key text
) returns jsonb language plpgsql security definer set search_path=public as $$
declare v_company_percent numeric(8,2);v_captain_percent numeric(8,2);v_result jsonb;v_order_id uuid;
begin
 if p_items is null or jsonb_typeof(p_items) is distinct from 'array' then raise exception 'السلة فارغة أو بصيغة غير صالحة'; end if;
 if jsonb_array_length(p_items)<1 or jsonb_array_length(p_items)>30 then raise exception 'السلة فارغة أو تحتوي عددًا غير مسموح من المنتجات'; end if;
 select coalesce((select setting_value #>> '{}' from public.platform_settings where setting_key='company_commission_percent'),'0')::numeric into v_company_percent;
 select coalesce((select setting_value #>> '{}' from public.platform_settings where setting_key='captain_commission_percent'),'0')::numeric into v_captain_percent;
 if v_company_percent<0 or v_company_percent>100 or v_captain_percent<0 or v_captain_percent>100 or abs(v_company_percent+v_captain_percent-100)>0.01 then
  raise exception 'استقبال الطلبات متوقف حتى تعتمد الإدارة توزيع رسوم التوصيل: مجموع نسبة الشركة ومستحق الكابتن يجب أن يساوي 100%%';
 end if;
 v_result:=public.create_citizen_order_secure(p_business_id,p_to_zone,p_delivery_address,p_notes,p_items,p_idempotency_key);
 if coalesce((v_result->>'replayed')::boolean,false)=false then
  v_order_id:=(v_result->>'order_id')::uuid;
  update public.orders set financial_snapshot=coalesce(financial_snapshot,'{}'::jsonb)||jsonb_build_object('captain_commission_percent',v_captain_percent,'company_commission_percent',v_company_percent) where id=v_order_id;
 end if;
 return v_result;
end; $$;
revoke all on function public.create_citizen_order_secure(uuid,uuid,text,text,jsonb,text) from public,anon,authenticated;
revoke all on function public.create_citizen_order_api(uuid,uuid,text,text,jsonb,text) from public,anon;
grant execute on function public.create_citizen_order_api(uuid,uuid,text,text,jsonb,text) to authenticated;
