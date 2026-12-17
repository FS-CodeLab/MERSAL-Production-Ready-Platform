create or replace function public.assign_order_secure(p_order_id uuid,p_captain_id uuid,p_actor_id uuid)
returns void language plpgsql security definer set search_path=public as $$
begin
 if auth.uid() is null or p_actor_id is distinct from auth.uid()
  or not exists(select 1 from public.user_roles where user_id=auth.uid() and role in ('admin','employee')) then raise exception 'forbidden'; end if;
 if not exists(select 1 from public.user_roles ur join public.profiles p on p.id=ur.user_id where ur.user_id=p_captain_id and ur.role='captain' and coalesce(p.account_status,'active')='active') then raise exception 'captain unavailable'; end if;
 update public.orders set captain_id=p_captain_id,status='assigned' where id=p_order_id and status='ready' and captain_id is null;
 if not found then raise exception 'يجب أن يكون الطلب جاهزًا للاستلام وغير مسند إلى كابتن آخر'; end if;
 insert into public.order_status_history(order_id,old_status,new_status,changed_by,note) values(p_order_id,'ready','assigned',auth.uid(),'تم إسناد الطلب إلى كابتن');
end; $$;
create or replace function public.update_order_status_secure(p_order_id uuid,p_new_status text,p_note text default null)
returns void language plpgsql security definer set search_path=public as $$
declare o public.orders;v_allowed boolean:=false;
begin
 select * into o from public.orders where id=p_order_id for update;
 if not found then raise exception 'not found'; end if;
 if p_new_status not in ('accepted','preparing','ready','rejected','picked_up','on_the_way','delivered') then raise exception 'invalid status'; end if;
 if p_new_status='delivered' and o.payment_method='cash_on_delivery' and coalesce(p_note,'')<>'cash_collected_confirmed' then raise exception 'يجب تأكيد استلام المبلغ النقدي كاملاً قبل إغلاق الطلب'; end if;
 if public.is_admin() then v_allowed:=true;
 elsif o.business_id=auth.uid() then
  v_allowed:=(o.status='pending' and p_new_status in ('accepted','rejected')) or (o.status='accepted' and p_new_status='preparing') or (o.status='preparing' and p_new_status='ready');
 elsif o.captain_id=auth.uid() then
  v_allowed:=(o.status='assigned' and p_new_status='picked_up') or (o.status='picked_up' and p_new_status='on_the_way') or (o.status='on_the_way' and p_new_status='delivered');
 end if;
 if not v_allowed then raise exception 'انتقال حالة الطلب غير مسموح من الحالة الحالية'; end if;
 update public.orders set status=p_new_status,accepted_at=case when p_new_status='accepted' then coalesce(accepted_at,now()) else accepted_at end,picked_up_at=case when p_new_status='picked_up' then coalesce(picked_up_at,now()) else picked_up_at end,delivered_at=case when p_new_status='delivered' then coalesce(delivered_at,now()) else delivered_at end where id=p_order_id;
 insert into public.order_status_history(order_id,old_status,new_status,changed_by,note) values(p_order_id,o.status,p_new_status,auth.uid(),case when p_new_status='delivered' and o.payment_method='cash_on_delivery' then 'أكد الكابتن استلام المبلغ النقدي كاملاً' else p_note end);
end; $$;
