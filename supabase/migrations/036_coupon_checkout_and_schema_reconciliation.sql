-- MERSAL 036: reconcile coupon checkout and product option fields.
-- Additive only; test this migration on an isolated database before production application.

alter table public.coupons
  add column if not exists funded_by text not null default 'platform',
  add column if not exists business_id uuid references public.business_profiles(user_id),
  add column if not exists first_order_only boolean not null default false,
  add column if not exists applies_to text not null default 'items';

alter table public.coupon_redemptions
  add column if not exists platform_share numeric(12,2) not null default 0,
  add column if not exists business_share numeric(12,2) not null default 0,
  add column if not exists business_id uuid references public.business_profiles(user_id),
  add column if not exists checkout_key text;

alter table public.product_variants
  add column if not exists option_group text,
  add column if not exists attributes jsonb not null default '{}'::jsonb,
  add column if not exists barcode text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname='coupons_funded_by_check' and conrelid='public.coupons'::regclass) then
    alter table public.coupons add constraint coupons_funded_by_check check (funded_by in ('platform','business','shared')) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname='coupons_applies_to_check' and conrelid='public.coupons'::regclass) then
    alter table public.coupons add constraint coupons_applies_to_check check (applies_to in ('items','delivery','order')) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname='coupon_redemptions_platform_share_check' and conrelid='public.coupon_redemptions'::regclass) then
    alter table public.coupon_redemptions add constraint coupon_redemptions_platform_share_check check (platform_share>=0) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname='coupon_redemptions_business_share_check' and conrelid='public.coupon_redemptions'::regclass) then
    alter table public.coupon_redemptions add constraint coupon_redemptions_business_share_check check (business_share>=0) not valid;
  end if;
end $$;

create index if not exists coupons_business_id_idx on public.coupons(business_id);
create index if not exists coupon_redemptions_checkout_key_idx on public.coupon_redemptions(coupon_id,checkout_key);
create index if not exists coupon_redemptions_business_id_idx on public.coupon_redemptions(business_id);

CREATE OR REPLACE FUNCTION public.create_citizen_multi_order_with_coupon(p_orders jsonb, p_idempotency_key text, p_coupon_code text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare
 v_result jsonb;v_orders jsonb;v_order jsonb;v_coupon public.coupons%rowtype;
 v_code text:=upper(trim(coalesce(p_coupon_code,'')));
 v_base numeric:=0;v_discount numeric:=0;v_platform_share numeric:=0;v_business_share numeric:=0;
 v_remaining numeric:=0;v_line_base numeric:=0;v_line_discount numeric:=0;v_line_business numeric:=0;
 v_eligible_count integer:=0;v_user_uses integer:=0;v_checkout_key text;
 v_order_id uuid;v_first_order uuid;v_business_id uuid;v_discounted_total numeric:=0;
 v_all_replayed boolean:=true;v_index integer:=0;v_order_count integer:=0;
 v_prior_order_count integer:=0;
begin
 if auth.uid() is null or not exists(select 1 from public.user_roles where user_id=auth.uid() and role='citizen') then raise exception 'يجب تسجيل الدخول بحساب مواطن'; end if;
 select count(*) into v_prior_order_count from public.orders where citizen_id=auth.uid();
 v_result:=public.create_citizen_multi_order_api(p_orders,p_idempotency_key);
 v_orders:=v_result->'orders';
 if v_code='' then return v_result; end if;
 if v_orders is null or jsonb_array_length(v_orders)=0 then raise exception 'لا توجد طلبات لتطبيق الكوبون عليها'; end if;
 if exists(select 1 from jsonb_array_elements(v_orders) x where coalesce((x->>'replayed')::boolean,false)=false) then v_all_replayed:=false; end if;
 if v_all_replayed then return v_result; end if;
 select * into v_coupon from public.coupons where upper(code)=v_code for update;
 if not found or not v_coupon.active then raise exception 'رمز الكوبون غير صحيح أو غير فعال'; end if;
 if v_coupon.starts_at is not null and v_coupon.starts_at>now() then raise exception 'لم يبدأ موعد الكوبون بعد'; end if;
 if v_coupon.ends_at is not null and v_coupon.ends_at<=now() then raise exception 'انتهت صلاحية الكوبون'; end if;
 if v_coupon.total_usage_limit is not null and v_coupon.usage_count>=v_coupon.total_usage_limit then raise exception 'تم استنفاد عدد مرات استخدام الكوبون'; end if;
 if v_coupon.first_order_only and v_prior_order_count>0 then raise exception 'هذا الكوبون مخصص لأول طلب فقط'; end if;
 select count(*) into v_user_uses from public.coupon_redemptions where coupon_id=v_coupon.id and user_id=auth.uid();
 if v_user_uses>=v_coupon.per_user_limit then raise exception 'وصلت إلى الحد المسموح لاستخدام هذا الكوبون'; end if;
 v_checkout_key:=left(p_idempotency_key,120);
 if exists(select 1 from public.coupon_redemptions where coupon_id=v_coupon.id and checkout_key=v_checkout_key) then return v_result; end if;
 for v_order in select value from jsonb_array_elements(v_orders) loop
  v_order_id:=(v_order->>'order_id')::uuid;
  select business_id into v_business_id from public.orders where id=v_order_id and citizen_id=auth.uid();
  if v_coupon.business_id is null or v_coupon.business_id=v_business_id then
   select case when v_coupon.discount_type='free_delivery' then delivery_fee else case v_coupon.applies_to when 'items' then items_total when 'delivery' then delivery_fee else total end end into v_line_base from public.orders where id=v_order_id;
   v_base:=v_base+coalesce(v_line_base,0);v_eligible_count:=v_eligible_count+1;
   if v_first_order is null then v_first_order:=v_order_id; end if;
  end if;
 end loop;
 if v_eligible_count=0 or v_base<v_coupon.minimum_order then raise exception 'قيمة الطلب لا تحقق الحد الأدنى للكوبون أو لا ينطبق على هذه المنشأة'; end if;
 if v_coupon.funded_by='business' and v_coupon.business_id is null then raise exception 'يجب تحديد المنشأة التي تتحمل الخصم'; end if;
 if v_coupon.discount_type='free_delivery' then v_discount:=v_base; elsif v_coupon.discount_type='percent' then v_discount:=round(v_base*v_coupon.discount_value/100,2); else v_discount:=least(v_base,v_coupon.discount_value); end if;
 if v_coupon.max_discount is not null then v_discount:=least(v_discount,v_coupon.max_discount); end if;
 v_discount:=least(v_discount,v_base);
 if v_coupon.funded_by='business' then v_business_share:=v_discount;
 elsif v_coupon.funded_by='shared' then v_business_share:=round(v_discount/2,2);v_platform_share:=v_discount-v_business_share;
 else v_platform_share:=v_discount; end if;
 if v_platform_share>coalesce((select sum(coalesce(merchant_markup_total,0)+coalesce(company_commission_amount,0)) from public.orders where id in (select (value->>'order_id')::uuid from jsonb_array_elements(v_orders) value) and (v_coupon.business_id is null or business_id=v_coupon.business_id)),0) then raise exception 'قيمة الخصم التي تتحملها مِرسال تتجاوز صافي رسوم الشركة لهذا الطلب'; end if;
 if v_coupon.funded_by in ('business','shared') and v_business_share>0 then
  if v_coupon.business_id is null then raise exception 'حدد المنشأة الممولة للخصم'; end if;
  if v_business_share>(select coalesce(sum(merchant_due),0) from public.orders where id in (select (value->>'order_id')::uuid from jsonb_array_elements(v_orders) value) and business_id=v_coupon.business_id) then
   raise exception 'حصة المنشأة من الخصم تتجاوز مستحقاتها؛ خفّض قيمة الخصم';
  end if;
 end if;
 v_remaining:=v_discount;
 for v_order in select value from jsonb_array_elements(v_orders) loop
  v_order_id:=(v_order->>'order_id')::uuid;
  select business_id into v_business_id from public.orders where id=v_order_id and citizen_id=auth.uid();
  if v_coupon.business_id is null or v_coupon.business_id=v_business_id then
   select case when v_coupon.discount_type='free_delivery' then delivery_fee else case v_coupon.applies_to when 'items' then items_total when 'delivery' then delivery_fee else total end end into v_line_base from public.orders where id=v_order_id;
   v_index:=v_index+1;
   if v_index=v_eligible_count then v_line_discount:=v_remaining;
   else v_line_discount:=round(v_discount*v_line_base/v_base,2);v_remaining:=v_remaining-v_line_discount; end if;
   v_line_discount:=least(v_line_discount,v_line_base);
   v_line_business:=case when v_discount=0 then 0 else round(v_business_share*v_line_discount/v_discount,2) end;
   update public.orders set total=greatest(0,total-v_line_discount),discount_total=discount_total+v_line_discount,
    merchant_due=greatest(0,merchant_due-v_line_business),
    financial_snapshot=financial_snapshot||jsonb_build_object('coupon_code',v_code,'coupon_discount',v_line_discount,'coupon_funded_by',v_coupon.funded_by,'coupon_platform_share',v_line_discount-v_line_business,'coupon_business_share',v_line_business)
   where id=v_order_id and citizen_id=auth.uid();
  end if;
 end loop;
 insert into public.coupon_redemptions(coupon_id,user_id,order_id,discount_amount,platform_share,business_share,business_id,checkout_key)
 values(v_coupon.id,auth.uid(),v_first_order,v_discount,v_platform_share,v_business_share,v_coupon.business_id,v_checkout_key);
 update public.coupons set usage_count=usage_count+1,updated_at=now() where id=v_coupon.id;
 select coalesce(jsonb_agg(jsonb_build_object('order_id',o.id,'order_number',o.order_number,'total',o.total,'status',o.status,'replayed',false) order by o.created_at),'[]'::jsonb),coalesce(sum(o.total),0)
 into v_orders,v_discounted_total from public.orders o where o.citizen_id=auth.uid() and o.id in (select (value->>'order_id')::uuid from jsonb_array_elements(v_result->'orders') value);
 return jsonb_build_object('orders',v_orders,'order_count',jsonb_array_length(v_orders),'total',v_discounted_total,'discount_total',v_discount,'coupon_code',v_code);
end; $function$


revoke all on function public.create_citizen_multi_order_with_coupon(jsonb,text,text) from public, anon;
grant execute on function public.create_citizen_multi_order_with_coupon(jsonb,text,text) to authenticated;
