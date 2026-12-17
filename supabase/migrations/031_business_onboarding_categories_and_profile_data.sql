-- MERSAL 031: richer business onboarding and configurable business types. Non-destructive.
alter table public.professional_applications add column if not exists business_data jsonb not null default '{}'::jsonb;
alter table public.business_profiles add column if not exists business_data jsonb not null default '{}'::jsonb;
insert into public.business_categories(name,slug,description,icon,sort_order,active) values
('المطاعم','restaurants','مطاعم ووجبات ومطابخ','utensils',10,true),('السوبر ماركت','supermarkets','بقالة وسوبر ماركت ومواد غذائية','shopping-basket',20,true),('الصيدليات','pharmacies','صيدليات ومنتجات صحية وفق الأنظمة','pill',30,true),('الإلكترونيات','electronics','أجهزة وإكسسوارات إلكترونية','smartphone',40,true),('الملابس والأزياء','fashion','ملابس وأحذية وإكسسوارات','shirt',50,true),('الهدايا والزهور','gifts-flowers','هدايا وورود وتنسيقات','flower-2',60,true),('الأثاث والمفروشات','furniture','أثاث ومفروشات منزلية','sofa',70,true),('مواد البناء','building-materials','مواد وأدوات البناء','hard-hat',80,true)
on conflict(slug) do update set name=excluded.name,description=excluded.description,icon=excluded.icon,sort_order=excluded.sort_order,active=true;
create or replace function public.submit_professional_application_v2(p_type text,p_full_name text,p_phone text,p_business_name text default null,p_business_type text default null,p_vehicle_type text default null,p_city text default null,p_work_zone text default null,p_address text default null,p_documents jsonb default '[]'::jsonb,p_business_data jsonb default '{}'::jsonb)
returns uuid language plpgsql security definer set search_path=public as $$
declare v_id uuid;
begin
 if p_type not in ('captain','business') then raise exception 'نوع الطلب غير صالح'; end if;
 if p_type='business' and not exists(select 1 from public.business_categories where active and (slug=p_business_type or name=p_business_type)) then raise exception 'نوع المنشأة غير متاح'; end if;
 v_id:=public.submit_professional_application(p_type,p_full_name,p_phone,p_business_name,p_business_type,p_vehicle_type,p_city,p_work_zone,p_address,coalesce(p_documents,'[]'::jsonb));
 update public.professional_applications set business_data=case when p_type='business' then coalesce(p_business_data,'{}'::jsonb) else '{}'::jsonb end where id=v_id;
 return v_id;
end; $$;
revoke all on function public.submit_professional_application_v2(text,text,text,text,text,text,text,text,text,jsonb,jsonb) from public,anon;
grant execute on function public.submit_professional_application_v2(text,text,text,text,text,text,text,text,text,jsonb,jsonb) to authenticated;
create or replace function public.admin_review_professional_application(p_application_id uuid,p_approved boolean,p_reason text default null)
returns void language plpgsql security definer set search_path=public as $$
declare a public.professional_applications;
begin
 if not public.is_admin() then raise exception 'forbidden'; end if;
 select * into a from public.professional_applications where id=p_application_id for update;
 if not found or a.status<>'pending' then raise exception 'application unavailable'; end if;
 if not p_approved and nullif(trim(p_reason),'') is null then raise exception 'سبب الرفض مطلوب'; end if;
 update public.professional_applications set status=case when p_approved then 'approved' else 'rejected' end,review_reason=case when p_approved then null else trim(p_reason) end,reviewed_by=auth.uid(),reviewed_at=now(),updated_at=now() where id=a.id;
 if p_approved and a.application_type='captain' then
  insert into public.user_roles(user_id,role) values(a.user_id,'captain') on conflict do nothing;
  insert into public.wallets(owner_id,wallet_type) values(a.user_id,'captain') on conflict do nothing;
  insert into public.captain_profiles(user_id,vehicle_type,city,work_zone,application_id) values(a.user_id,a.vehicle_type,a.city,a.work_zone,a.id) on conflict(user_id) do update set vehicle_type=excluded.vehicle_type,city=excluded.city,work_zone=excluded.work_zone,application_id=excluded.application_id,approved_at=now();
 elsif p_approved and a.application_type='business' then
  insert into public.user_roles(user_id,role) values(a.user_id,'business') on conflict do nothing;
  insert into public.wallets(owner_id,wallet_type) values(a.user_id,'business') on conflict do nothing;
  insert into public.business_profiles(user_id,business_name,business_type,city,address,application_id,business_data) values(a.user_id,a.business_name,a.business_type,a.city,a.address,a.id,a.business_data)
  on conflict(user_id) do update set business_name=excluded.business_name,business_type=excluded.business_type,city=excluded.city,address=excluded.address,application_id=excluded.application_id,business_data=excluded.business_data,approved_at=now();
 end if;
 insert into public.audit_logs(user_id,action,details) values(auth.uid(),'professional_application_review',jsonb_build_object('application_id',a.id,'applicant_id',a.user_id,'type',a.application_type,'approved',p_approved));
end; $$;
