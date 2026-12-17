-- Mersal customer checkout and business service-zone assignment.
alter table public.business_profiles add column if not exists zone_id uuid references public.delivery_zones(id) on delete restrict;
create index if not exists business_profiles_zone_id_idx on public.business_profiles(zone_id);

create or replace function public.create_citizen_order_secure(
  p_business_id uuid,p_to_zone uuid,p_delivery_address text,p_notes text,p_items jsonb,p_idempotency_key text
) returns jsonb language plpgsql security definer set search_path=public as $$
declare
  v_actor uuid:=auth.uid(); v_business public.business_profiles%rowtype; v_item jsonb; v_product public.business_products%rowtype;
  v_product_id uuid; v_qty integer; v_global_markup_enabled boolean:=false; v_markup_ready boolean:=false;
  v_global_markup_mode text:='fixed'; v_global_markup_value numeric:=0; v_company_commission_percent numeric:=0;
  v_orders_enabled boolean:=true; v_maintenance boolean:=false; v_cod_enabled boolean:=false; v_from_zone uuid;
  v_delivery_fee numeric:=0; v_minimum_fee numeric:=0; v_items_total numeric:=0; v_merchant_due numeric:=0;
  v_markup_total numeric:=0; v_company_commission numeric:=0; v_captain_due numeric:=0; v_unit_markup numeric:=0;
  v_customer_unit numeric:=0; v_customer_line numeric:=0; v_merchant_line numeric:=0; v_mode text; v_value numeric;
  v_lines jsonb:='[]'::jsonb; v_order_id uuid:=gen_random_uuid(); v_created_id uuid; v_order_number text;
  v_existing public.orders%rowtype; v_address text:=btrim(coalesce(p_delivery_address,'')); v_note text:=left(btrim(coalesce(p_notes,'')),500);
begin
  if v_actor is null or not exists(select 1 from public.user_roles where user_id=v_actor and role='citizen') then raise exception 'يجب تسجيل الدخول بحساب مواطن لإرسال الطلب'; end if;
  if not exists(select 1 from public.profiles where id=v_actor and coalesce(account_status,'active')='active') then raise exception 'الحساب غير مؤهل لإرسال الطلبات'; end if;
  if p_idempotency_key is null or length(p_idempotency_key)<16 or length(p_idempotency_key)>100 then raise exception 'رمز الطلب غير صالح؛ أعد المحاولة'; end if;
  select * into v_existing from public.orders where idempotency_key=p_idempotency_key and citizen_id=v_actor;
  if found then return jsonb_build_object('order_id',v_existing.id,'order_number',v_existing.order_number,'total',v_existing.total,'status',v_existing.status,'replayed',true); end if;
  if jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items)<1 or jsonb_array_length(p_items)>30 then raise exception 'السلة فارغة أو تحتوي عددًا غير مسموح من المنتجات'; end if;
  if length(v_address)<5 or length(v_address)>300 then raise exception 'أدخل عنوان توصيل واضحًا (5 إلى 300 حرف)'; end if;
  select coalesce((select setting_value #>> '{}' from public.platform_settings where setting_key='platform_orders_enabled'),'true')::boolean into v_orders_enabled;
  select coalesce((select setting_value #>> '{}' from public.platform_settings where setting_key='maintenance_mode'),'false')::boolean into v_maintenance;
  select coalesce((select setting_value #>> '{}' from public.platform_settings where setting_key='cash_on_delivery_enabled'),'false')::boolean into v_cod_enabled;
  select coalesce((select setting_value #>> '{}' from public.platform_settings where setting_key='merchant_markup_enabled'),'false')::boolean into v_global_markup_enabled;
  select coalesce((select setting_value #>> '{}' from public.platform_settings where setting_key='merchant_markup_checkout_ready'),'false')::boolean into v_markup_ready;
  select coalesce((select setting_value #>> '{}' from public.platform_settings where setting_key='merchant_markup_mode'),'fixed') into v_global_markup_mode;
  select coalesce((select setting_value #>> '{}' from public.platform_settings where setting_key='merchant_markup_value'),'0')::numeric into v_global_markup_value;
  select coalesce((select setting_value #>> '{}' from public.platform_settings where setting_key='company_commission_percent'),'0')::numeric into v_company_commission_percent;
  if not v_orders_enabled or v_maintenance then raise exception 'استقبال الطلبات متوقف مؤقتًا'; end if;
  if not v_cod_enabled then raise exception 'الدفع النقدي عند الاستلام غير متاح حاليًا'; end if;
  if v_global_markup_enabled and not v_markup_ready then raise exception 'رسوم المنتجات لم تعتمد محاسبيًا بعد؛ يرجى التواصل مع الإدارة'; end if;
  if v_company_commission_percent<0 or v_company_commission_percent>100 then raise exception 'نسبة عمولة الشركة غير صحيحة؛ أوقف الطلب وتواصل مع الإدارة'; end if;
  select bp.* into v_business from public.business_profiles bp join public.user_roles ur on ur.user_id=bp.user_id and ur.role='business'
  join public.profiles pr on pr.id=bp.user_id and coalesce(pr.account_status,'active')='active'
  where bp.user_id=p_business_id and bp.approved_at is not null and bp.accepting_orders=true and bp.service_paused=false for share of bp;
  if not found then raise exception 'المنشأة غير معتمدة أو لا تستقبل الطلبات حاليًا'; end if;
  v_from_zone:=v_business.zone_id;
  if v_from_zone is null then raise exception 'لم تحدد الإدارة منطقة موقع المنشأة بعد'; end if;
  if not public.mersal_zone_is_open(v_from_zone) or not public.mersal_zone_is_open(p_to_zone) then raise exception 'إحدى مناطق التوصيل متوقفة أو خارج نطاق الخدمة'; end if;
  select greatest(price,minimum_fee),minimum_fee into v_delivery_fee,v_minimum_fee from public.delivery_prices where from_zone=v_from_zone and to_zone=p_to_zone and active=true limit 1;
  if not found then raise exception 'لا يوجد سعر توصيل معتمد بين منطقة المنشأة ومنطقة التسليم'; end if;
  for v_item in select value from jsonb_array_elements(p_items) loop
    begin v_product_id:=(v_item->>'product_id')::uuid; v_qty:=(v_item->>'quantity')::integer;
    exception when others then raise exception 'أحد عناصر السلة غير صالح'; end;
    if v_qty<1 or v_qty>50 then raise exception 'كمية المنتج يجب أن تكون بين 1 و50'; end if;
    select * into v_product from public.business_products where id=v_product_id and business_id=p_business_id and active=true for share;
    if not found then raise exception 'أحد المنتجات لم يعد متاحًا؛ حدّث الصفحة وحاول مجددًا'; end if;
    if v_product.price<=0 then raise exception 'سعر أحد المنتجات غير صالح'; end if;
    v_unit_markup:=0;
    if v_global_markup_enabled and coalesce(v_product.customer_markup_enabled,true) then
      v_mode:=coalesce(v_product.customer_markup_mode,v_global_markup_mode); v_value:=coalesce(v_product.customer_markup_value,v_global_markup_value);
      if v_mode='percent' then v_unit_markup:=round(v_product.price*v_value/100,2); else v_unit_markup:=round(v_value,2); end if;
    end if;
    if v_unit_markup<0 then raise exception 'رسوم منتج غير صالحة'; end if;
    v_customer_unit:=round(v_product.price+v_unit_markup,2); v_customer_line:=round(v_customer_unit*v_qty,2); v_merchant_line:=round(v_product.price*v_qty,2);
    v_items_total:=v_items_total+v_customer_line; v_merchant_due:=v_merchant_due+v_merchant_line; v_markup_total:=v_markup_total+(v_unit_markup*v_qty);
    v_lines:=v_lines||jsonb_build_array(jsonb_build_object('product_id',v_product.id,'product_name',v_product.name,'quantity',v_qty,'merchant_unit_price',v_product.price,'customer_markup_unit',v_unit_markup,'customer_unit_price',v_customer_unit,'line_total',v_customer_line,'merchant_line_total',v_merchant_line));
  end loop;
  v_company_commission:=round(v_delivery_fee*v_company_commission_percent/100,2); v_captain_due:=greatest(0,round(v_delivery_fee-v_company_commission,2));
  v_order_number:='MR-'||to_char(now(),'YYMMDD')||'-'||upper(substr(replace(v_order_id::text,'-',''),1,8));
  insert into public.orders(id,citizen_id,business_id,from_zone,to_zone,delivery_fee,items_total,total,status,delivery_address,notes,merchant_markup_total,company_commission_amount,captain_earning,financial_snapshot,order_number,currency,payment_method,payment_status,discount_total,platform_fee_total,merchant_due,captain_due,idempotency_key)
  values(v_order_id,v_actor,p_business_id,v_from_zone,p_to_zone,v_delivery_fee,v_items_total,round(v_items_total+v_delivery_fee,2),'pending',v_address,nullif(v_note,''),v_markup_total,v_company_commission,v_captain_due,
  jsonb_build_object('pricing_version',1,'currency','ILS','payment_method','cash_on_delivery','from_zone',v_from_zone,'to_zone',p_to_zone,'delivery_fee',v_delivery_fee,'merchant_items_due',v_merchant_due,'merchant_markup_total',v_markup_total,'company_commission_percent',v_company_commission_percent,'company_commission_amount',v_company_commission,'captain_due',v_captain_due,'customer_items_total',v_items_total,'lines',v_lines),
  v_order_number,'ILS','cash_on_delivery','unpaid',0,round(v_markup_total+v_company_commission,2),v_merchant_due,v_captain_due,p_idempotency_key)
  on conflict(idempotency_key) where idempotency_key is not null do nothing returning id into v_created_id;
  if v_created_id is null then select * into v_existing from public.orders where idempotency_key=p_idempotency_key and citizen_id=v_actor; if not found then raise exception 'رمز الطلب مستخدم مسبقًا؛ أنشئ طلبًا جديدًا'; end if; return jsonb_build_object('order_id',v_existing.id,'order_number',v_existing.order_number,'total',v_existing.total,'status',v_existing.status,'replayed',true); end if;
  insert into public.order_items(order_id,product_id,product_name_snapshot,quantity,merchant_unit_price,customer_markup_unit,customer_unit_price,line_total,merchant_line_total)
  select v_created_id,(line->>'product_id')::uuid,line->>'product_name',(line->>'quantity')::integer,(line->>'merchant_unit_price')::numeric,(line->>'customer_markup_unit')::numeric,(line->>'customer_unit_price')::numeric,(line->>'line_total')::numeric,(line->>'merchant_line_total')::numeric from jsonb_array_elements(v_lines) line;
  insert into public.order_status_history(order_id,old_status,new_status,changed_by,note) values(v_created_id,null,'pending',v_actor,'تم إنشاء الطلب من بوابة المواطن');
  return jsonb_build_object('order_id',v_created_id,'order_number',v_order_number,'items_total',v_items_total,'delivery_fee',v_delivery_fee,'total',round(v_items_total+v_delivery_fee,2),'status','pending','payment_method','cash_on_delivery','payment_status','unpaid','replayed',false);
end; $$;
revoke all on function public.create_citizen_order_secure(uuid,uuid,text,text,jsonb,text) from public,anon;
grant execute on function public.create_citizen_order_secure(uuid,uuid,text,text,jsonb,text) to authenticated;
comment on function public.create_citizen_order_secure(uuid,uuid,text,text,jsonb,text) is 'Secure idempotent citizen checkout using server-side product and delivery prices. Cash on delivery only.';
