create or replace function public.admin_upsert_business_category(p_id uuid,p_name text,p_slug text,p_description text default null,p_icon text default null,p_sort_order integer default 0)
returns uuid language plpgsql security definer set search_path=public as $$
declare v_id uuid;
begin
 if not public.is_admin() then raise exception 'forbidden'; end if;
 if nullif(trim(p_name),'') is null or nullif(trim(p_slug),'') is null or trim(p_slug)!~'^[a-z0-9-]{2,60}$' then raise exception 'اسم أو رمز التصنيف غير صالح'; end if;
 if p_id is null then insert into public.business_categories(name,slug,description,icon,sort_order,active) values(trim(p_name),trim(p_slug),nullif(trim(p_description),''),nullif(trim(p_icon),''),greatest(0,p_sort_order),true) returning id into v_id;
 else update public.business_categories set name=trim(p_name),slug=trim(p_slug),description=nullif(trim(p_description),''),icon=nullif(trim(p_icon),''),sort_order=greatest(0,p_sort_order) where id=p_id returning id into v_id; if v_id is null then raise exception 'التصنيف غير موجود'; end if; end if;
 insert into public.audit_logs(user_id,action,details) values(auth.uid(),'business_category_upsert',jsonb_build_object('category_id',v_id,'slug',p_slug));return v_id;
end; $$;
create or replace function public.admin_set_business_category_status(p_id uuid,p_active boolean)
returns void language plpgsql security definer set search_path=public as $$
begin if not public.is_admin() then raise exception 'forbidden'; end if;update public.business_categories set active=p_active where id=p_id;if not found then raise exception 'التصنيف غير موجود';end if;insert into public.audit_logs(user_id,action,details) values(auth.uid(),'business_category_status',jsonb_build_object('category_id',p_id,'active',p_active));end; $$;
revoke all on function public.admin_upsert_business_category(uuid,text,text,text,text,integer) from public,anon;
revoke all on function public.admin_set_business_category_status(uuid,boolean) from public,anon;
grant execute on function public.admin_upsert_business_category(uuid,text,text,text,text,integer) to authenticated;
grant execute on function public.admin_set_business_category_status(uuid,boolean) to authenticated;
