-- Explicit caller guards on two exposed order RPCs. Existing business logic is preserved.
create or replace function public.create_citizen_order_api(
  p_business_id uuid,
  p_to_zone uuid,
  p_delivery_address text,
  p_notes text,
  p_items jsonb,
  p_idempotency_key text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $function$
declare
  v_company_percent numeric(8,2);
  v_captain_percent numeric(8,2);
  v_result jsonb;
  v_order_id uuid;
begin
  if auth.uid() is null then raise exception 'authentication required'; end if;
  perform public.mersal_assert_account_active(auth.uid());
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
end;
$function$;

create or replace function public.update_order_status_secure(p_order_id uuid,p_new_status text,p_note text default null)
returns void
language plpgsql
security definer
set search_path = public
as $function$
declare o public.orders; v_allowed boolean:=false;
begin
  if auth.uid() is null then raise exception 'authentication required'; end if;
  select * into o from public.orders where id=p_order_id for update;
  if not found then raise exception 'not found'; end if;
  if p_new_status not in ('accepted','preparing','ready','rejected','picked_up','on_the_way','delivered') then raise exception 'invalid status'; end if;
  if p_new_status='delivered' and o.payment_method='cash_on_delivery' and coalesce(p_note,'')<>'cash_collected_confirmed' then
    raise exception 'يجب تأكيد استلام المبلغ النقدي كاملاً قبل إغلاق الطلب';
  end if;
  if public.is_admin() then
    v_allowed:=true;
  elsif o.business_id=auth.uid() then
    v_allowed:=(o.status='pending' and p_new_status in ('accepted','rejected')) or (o.status='accepted' and p_new_status='preparing') or (o.status='preparing' and p_new_status='ready');
  elsif o.captain_id=auth.uid() then
    v_allowed:=(o.status='assigned' and p_new_status='picked_up') or (o.status='picked_up' and p_new_status='on_the_way') or (o.status='on_the_way' and p_new_status='delivered');
  end if;
  if not v_allowed then raise exception 'انتقال حالة الطلب غير مسموح من الحالة الحالية'; end if;
  update public.orders set status=p_new_status,
    accepted_at=case when p_new_status='accepted' then coalesce(accepted_at,now()) else accepted_at end,
    picked_up_at=case when p_new_status='picked_up' then coalesce(picked_up_at,now()) else picked_up_at end,
    delivered_at=case when p_new_status='delivered' then coalesce(delivered_at,now()) else delivered_at end
  where id=p_order_id;
  insert into public.order_status_history(order_id,old_status,new_status,changed_by,note)
  values(p_order_id,o.status,p_new_status,auth.uid(),case when p_new_status='delivered' and o.payment_method='cash_on_delivery' then 'أكد الكابتن استلام المبلغ النقدي كاملاً' else p_note end);
end;
$function$;
