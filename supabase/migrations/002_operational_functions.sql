-- Mersal incremental production foundation. Apply after 001_init.sql.
create index if not exists orders_citizen_created_idx on public.orders(citizen_id,created_at desc);
create index if not exists orders_captain_created_idx on public.orders(captain_id,created_at desc);
create index if not exists orders_business_created_idx on public.orders(business_id,created_at desc);
create index if not exists topups_status_created_idx on public.topup_requests(status,created_at);
create index if not exists wallet_tx_wallet_created_idx on public.wallet_transactions(wallet_id,created_at desc);
create index if not exists order_history_order_created_idx on public.order_status_history(order_id,created_at);

create or replace function public.create_order_secure(
 p_from_zone uuid,p_to_zone uuid,p_items_total numeric,p_delivery_address text,p_notes text default null
) returns uuid language plpgsql security definer set search_path=public as $$
declare v_fee numeric(12,2);v_id uuid;
begin
 if auth.uid() is null then raise exception 'authentication required'; end if;
 if not exists(select 1 from public.user_roles where user_id=auth.uid() and role='citizen') then raise exception 'citizen role required'; end if;
 if p_items_total is null or p_items_total<0 or length(trim(coalesce(p_delivery_address,'')))<4 then raise exception 'invalid order details'; end if;
 if p_from_zone=p_to_zone then
   select price into v_fee from public.delivery_prices where from_zone=p_from_zone and to_zone=p_to_zone;
 else
   select price into v_fee from public.delivery_prices where from_zone=p_from_zone and to_zone=p_to_zone;
 end if;
 if v_fee is null then raise exception 'لا يوجد سعر معتمد لهذا المسار'; end if;
 if not exists(select 1 from public.delivery_zones where id=p_from_zone and active=true) or not exists(select 1 from public.delivery_zones where id=p_to_zone and active=true) then raise exception 'منطقة غير متاحة'; end if;
 insert into public.orders(citizen_id,from_zone,to_zone,delivery_fee,items_total,total,delivery_address,notes)
 values(auth.uid(),p_from_zone,p_to_zone,v_fee,p_items_total,v_fee+p_items_total,trim(p_delivery_address),nullif(trim(p_notes),'')) returning id into v_id;
 insert into public.order_status_history(order_id,new_status,changed_by,note) values(v_id,'pending',auth.uid(),'إنشاء الطلب');
 return v_id;
end $$;
revoke all on function public.create_order_secure(uuid,uuid,numeric,text,text) from public;
grant execute on function public.create_order_secure(uuid,uuid,numeric,text,text) to authenticated;
grant execute on function public.admin_approve_topup(uuid),public.admin_reject_topup(uuid,text) to authenticated;

-- Restrict direct client writes; mutations must pass through validated RPCs.
revoke insert,update,delete on public.wallets,public.wallet_transactions,public.topup_requests,public.withdrawal_requests,public.orders,public.order_status_history from anon,authenticated;
