create or replace function public.create_citizen_multi_order_api(p_orders jsonb,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path=public as $$
declare v_item jsonb;v_result jsonb;v_results jsonb:='[]'::jsonb;v_business_id uuid;v_count integer:=0;v_total numeric:=0;
begin
 if auth.uid() is null then raise exception 'authentication required'; end if;
 if p_orders is null or jsonb_typeof(p_orders) is distinct from 'array' or jsonb_array_length(p_orders)<1 or jsonb_array_length(p_orders)>10 then raise exception 'عدد المنشآت في السلة غير صالح'; end if;
 if nullif(trim(p_idempotency_key),'') is null then raise exception 'مفتاح الطلب مطلوب'; end if;
 for v_item in select value from jsonb_array_elements(p_orders) loop
  v_business_id:=(v_item->>'business_id')::uuid;
  if v_item->'items' is null or jsonb_typeof(v_item->'items') is distinct from 'array' then raise exception 'تفاصيل منتجات المنشأة غير صالحة'; end if;
  v_result:=public.create_citizen_order_api(v_business_id,(v_item->>'to_zone')::uuid,trim(v_item->>'delivery_address'),coalesce(v_item->>'notes',''),v_item->'items',left(p_idempotency_key||':'||v_business_id::text,120));
  v_results:=v_results||jsonb_build_array(v_result);v_count:=v_count+1;v_total:=v_total+coalesce((v_result->>'total')::numeric,0);
 end loop;
 return jsonb_build_object('orders',v_results,'order_count',v_count,'total',v_total);
end; $$;
revoke all on function public.create_citizen_multi_order_api(jsonb,text) from public,anon;
grant execute on function public.create_citizen_multi_order_api(jsonb,text) to authenticated;
