-- Mersal discount coupons. Coupon discounts are funded by the platform and apply to delivery fees only.
create table if not exists public.discount_coupons(
 id uuid primary key default gen_random_uuid(),
 code text not null unique,
 description text,
 discount_type text not null check(discount_type in ('percent','fixed')),
 discount_value numeric(12,2) not null check(discount_value>0),
 min_order_total numeric(12,2) not null default 0 check(min_order_total>=0),
 max_discount numeric(12,2) check(max_discount is null or max_discount>0),
 starts_at timestamptz,
 ends_at timestamptz,
 usage_limit integer check(usage_limit is null or usage_limit>0),
 usage_count integer not null default 0 check(usage_count>=0),
 per_user_limit integer not null default 1 check(per_user_limit>0),
 active boolean not null default true,
 created_by uuid references auth.users(id),
 created_at timestamptz not null default now(),
 check(ends_at is null or starts_at is null or ends_at>starts_at),
 check(discount_type<>'percent' or discount_value<=100)
);
create table if not exists public.coupon_redemptions(
 id uuid primary key default gen_random_uuid(),
 coupon_id uuid not null references public.discount_coupons(id),
 user_id uuid not null references auth.users(id),
 order_id uuid not null unique references public.orders(id),
 discount_amount numeric(12,2) not null check(discount_amount>0),
 created_at timestamptz not null default now()
);
alter table public.orders add column if not exists discount_amount numeric(12,2) not null default 0 check(discount_amount>=0);
alter table public.orders add column if not exists coupon_code text;
alter table public.discount_coupons enable row level security;
alter table public.coupon_redemptions enable row level security;
drop policy if exists coupon_admin_read on public.discount_coupons;
create policy coupon_admin_read on public.discount_coupons for select to authenticated using(public.is_admin());
drop policy if exists coupon_redemption_read on public.coupon_redemptions;
create policy coupon_redemption_read on public.coupon_redemptions for select to authenticated using(user_id=auth.uid() or public.is_admin());
revoke all on public.discount_coupons,public.coupon_redemptions from anon,authenticated;

create or replace function public.admin_upsert_coupon(
 p_id uuid,p_code text,p_description text,p_discount_type text,p_discount_value numeric,
 p_min_order_total numeric,p_max_discount numeric,p_starts_at timestamptz,p_ends_at timestamptz,
 p_usage_limit integer,p_per_user_limit integer,p_active boolean
) returns uuid language plpgsql security definer set search_path=public as $$
declare v_id uuid; v_code text:=upper(trim(coalesce(p_code,'')));
begin
 if not public.is_admin() then raise exception 'forbidden'; end if;
 if v_code !~ '^[A-Z0-9_-]{3,32}$' then raise exception 'رمز الكوبون يجب أن يكون من 3 إلى 32 حرفاً أو رقماً'; end if;
 if p_discount_type not in ('percent','fixed') or p_discount_value is null or p_discount_value<=0 or (p_discount_type='percent' and p_discount_value>100) then raise exception 'قيمة الخصم غير صالحة'; end if;
 if coalesce(p_min_order_total,0)<0 or (p_max_discount is not null and p_max_discount<=0) or coalesce(p_per_user_limit,1)<1 or (p_usage_limit is not null and p_usage_limit<1) then raise exception 'شروط الكوبون غير صالحة'; end if;
 if p_starts_at is not null and p_ends_at is not null and p_ends_at<=p_starts_at then raise exception 'تاريخ الانتهاء يجب أن يكون بعد البداية'; end if;
 if p_id is null then
  insert into public.discount_coupons(code,description,discount_type,discount_value,min_order_total,max_discount,starts_at,ends_at,usage_limit,per_user_limit,active,created_by)
  values(v_code,nullif(trim(p_description),''),p_discount_type,p_discount_value,coalesce(p_min_order_total,0),p_max_discount,p_starts_at,p_ends_at,p_usage_limit,coalesce(p_per_user_limit,1),coalesce(p_active,true),auth.uid()) returning id into v_id;
 else
  update public.discount_coupons set code=v_code,description=nullif(trim(p_description),''),discount_type=p_discount_type,discount_value=p_discount_value,min_order_total=coalesce(p_min_order_total,0),max_discount=p_max_discount,starts_at=p_starts_at,ends_at=p_ends_at,usage_limit=p_usage_limit,per_user_limit=coalesce(p_per_user_limit,1),active=coalesce(p_active,true)
  where id=p_id returning id into v_id;
  if v_id is null then raise exception 'الكوبون غير موجود'; end if;
 end if;
 insert into public.audit_logs(user_id,action,details) values(auth.uid(),'admin.coupon.upsert',jsonb_build_object('id',v_id,'code',v_code,'active',p_active));
 return v_id;
end $$;

create or replace function public.coupon_quote(p_code text,p_items_total numeric,p_delivery_fee numeric)
returns table(valid boolean,discount_amount numeric,message text,normalized_code text)
language plpgsql security definer set search_path=public as $$
declare c public.discount_coupons; v_count integer; v_discount numeric(12,2);
begin
 if auth.uid() is null or not exists(select 1 from public.user_roles where user_id=auth.uid() and role='citizen') then raise exception 'يلزم الدخول بحساب مواطن'; end if;
 if p_items_total is null or p_items_total<0 or p_delivery_fee is null or p_delivery_fee<0 then raise exception 'بيانات الطلب غير صالحة'; end if;
 select * into c from public.discount_coupons where code=upper(trim(coalesce(p_code,''))) and active;
 if not found then return query select false,0::numeric,'الكوبون غير صحيح أو غير مفعّل',upper(trim(coalesce(p_code,''))); return; end if;
 if c.starts_at is not null and now()<c.starts_at then return query select false,0::numeric,'لم يبدأ تفعيل هذا الكوبون بعد',c.code; return; end if;
 if c.ends_at is not null and now()>c.ends_at then return query select false,0::numeric,'انتهت صلاحية الكوبون',c.code; return; end if;
 if c.usage_limit is not null and c.usage_count>=c.usage_limit then return query select false,0::numeric,'اكتمل العدد المسموح لاستخدام الكوبون',c.code; return; end if;
 select count(*) into v_count from public.coupon_redemptions where coupon_id=c.id and user_id=auth.uid();
 if v_count>=c.per_user_limit then return query select false,0::numeric,'وصلت للحد المسموح لاستخدام هذا الكوبون',c.code; return; end if;
 if p_items_total+p_delivery_fee<c.min_order_total then return query select false,0::numeric,'الطلب لا يحقق الحد الأدنى للكوبون',c.code; return; end if;
 v_discount:=case when c.discount_type='percent' then round(p_delivery_fee*c.discount_value/100,2) else least(c.discount_value,p_delivery_fee) end;
 if c.max_discount is not null then v_discount:=least(v_discount,c.max_discount); end if;
 v_discount:=least(v_discount,p_delivery_fee);
 if v_discount<=0 then return query select false,0::numeric,'لا توجد أجرة توصيل قابلة للخصم في هذا الطلب',c.code; return; end if;
 return query select true,v_discount,'تم تطبيق الكوبون بنجاح',c.code;
end $$;

drop function if exists public.create_order_secure(uuid,uuid,numeric,text,text);
create or replace function public.create_order_secure(
 p_from_zone uuid,p_to_zone uuid,p_items_total numeric,p_delivery_address text,p_notes text default null,p_coupon_code text default null
) returns uuid language plpgsql security definer set search_path=public as $$
declare v_fee numeric(12,2);v_id uuid; c public.discount_coupons; v_discount numeric(12,2):=0; v_code text;
begin
 if auth.uid() is null then raise exception 'authentication required'; end if;
 if not exists(select 1 from public.user_roles where user_id=auth.uid() and role='citizen') then raise exception 'citizen role required'; end if;
 if p_items_total is null or p_items_total<0 or length(trim(coalesce(p_delivery_address,'')))<4 then raise exception 'invalid order details'; end if;
 select price into v_fee from public.delivery_prices where from_zone=p_from_zone and to_zone=p_to_zone;
 if v_fee is null then raise exception 'لا يوجد سعر معتمد لهذا المسار'; end if;
 if not exists(select 1 from public.delivery_zones where id=p_from_zone and active=true) or not exists(select 1 from public.delivery_zones where id=p_to_zone and active=true) then raise exception 'منطقة غير متاحة'; end if;
 if nullif(trim(p_coupon_code),'') is not null then
  select * into c from public.discount_coupons where code=upper(trim(p_coupon_code)) for update;
  if not found or not c.active then raise exception 'الكوبون غير صحيح أو غير مفعّل'; end if;
  if (c.starts_at is not null and now()<c.starts_at) or (c.ends_at is not null and now()>c.ends_at) then raise exception 'الكوبون خارج فترة الصلاحية'; end if;
  if c.usage_limit is not null and c.usage_count>=c.usage_limit then raise exception 'اكتمل العدد المسموح لاستخدام الكوبون'; end if;
  if (select count(*) from public.coupon_redemptions where coupon_id=c.id and user_id=auth.uid())>=c.per_user_limit then raise exception 'وصلت للحد المسموح لاستخدام هذا الكوبون'; end if;
  if p_items_total+v_fee<c.min_order_total then raise exception 'الطلب لا يحقق الحد الأدنى للكوبون'; end if;
  v_discount:=case when c.discount_type='percent' then round(v_fee*c.discount_value/100,2) else least(c.discount_value,v_fee) end;
  if c.max_discount is not null then v_discount:=least(v_discount,c.max_discount); end if;
  v_discount:=least(v_discount,v_fee);v_code:=c.code;
 end if;
 insert into public.orders(citizen_id,from_zone,to_zone,delivery_fee,items_total,total,delivery_address,notes,discount_amount,coupon_code)
 values(auth.uid(),p_from_zone,p_to_zone,v_fee,p_items_total,p_items_total+v_fee-v_discount,trim(p_delivery_address),nullif(trim(p_notes),''),v_discount,v_code) returning id into v_id;
 if v_discount>0 then
  insert into public.coupon_redemptions(coupon_id,user_id,order_id,discount_amount) values(c.id,auth.uid(),v_id,v_discount);
  update public.discount_coupons set usage_count=usage_count+1 where id=c.id;
 end if;
 insert into public.order_status_history(order_id,new_status,changed_by,note) values(v_id,'pending',auth.uid(),case when v_discount>0 then 'إنشاء الطلب مع كوبون خصم' else 'إنشاء الطلب' end);
 return v_id;
end $$;
revoke all on function public.coupon_quote(text,numeric,numeric) from public;
grant execute on function public.coupon_quote(text,numeric,numeric) to authenticated;
revoke all on function public.admin_upsert_coupon(uuid,text,text,text,numeric,numeric,numeric,timestamptz,timestamptz,integer,integer,boolean) from public;
grant execute on function public.admin_upsert_coupon(uuid,text,text,text,numeric,numeric,numeric,timestamptz,timestamptz,integer,integer,boolean) to authenticated;
revoke all on function public.create_order_secure(uuid,uuid,numeric,text,text,text) from public;
grant execute on function public.create_order_secure(uuid,uuid,numeric,text,text,text) to authenticated;
