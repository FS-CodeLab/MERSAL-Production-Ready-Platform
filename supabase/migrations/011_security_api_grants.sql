-- MERSAL 011: explicit Data API grants and function execution hardening.
-- Tables are not automatically exposed by current Supabase defaults.
-- Read privileges are intentionally narrow; financial mutations use guarded RPCs.

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.is_admin() to authenticated, service_role;
grant execute on function public.submit_manual_topup(numeric,uuid,text,text) to authenticated, service_role;
grant execute on function public.admin_approve_topup(uuid) to authenticated, service_role;
grant execute on function public.admin_reject_topup(uuid,text) to authenticated, service_role;
grant execute on function public.request_withdrawal(numeric,text,text) to authenticated, service_role;
grant execute on function public.assign_order_secure(uuid,uuid,uuid) to authenticated, service_role;
grant execute on function public.update_order_status_secure(uuid,text,text) to authenticated, service_role;
grant execute on function public.submit_professional_application(text,text,text,text,text,text,text,text,text,jsonb) to authenticated, service_role;
grant execute on function public.admin_review_professional_application(uuid,boolean,text) to authenticated, service_role;
grant execute on function public.admin_review_withdrawal(uuid,boolean,text,text) to authenticated, service_role;
grant execute on function public.transfer_wallet_by_phone_confirmed(text,numeric,text,uuid) to authenticated, service_role;
grant execute on function public.admin_set_account_status(uuid,text,text,timestamptz) to authenticated, service_role;
grant execute on function public.mersal_admin_reverse_citizen_wallet(uuid,numeric,text,uuid) to authenticated, service_role;
grant execute on function public.mersal_zone_is_open(uuid) to authenticated, service_role;

grant usage on schema public to anon, authenticated;
grant select on public.delivery_zones, public.delivery_prices to anon, authenticated;
grant select on public.profiles, public.user_roles, public.wallets, public.wallet_transactions,
 public.payment_methods, public.topup_requests, public.withdrawal_requests, public.orders,
 public.order_status_history, public.audit_logs, public.professional_applications,
 public.captain_profiles, public.business_profiles, public.wallet_transfers,
 public.business_products, public.platform_settings, public.account_control_events,
 public.platform_accounts, public.platform_account_transactions, public.wallet_reversal_requests
to authenticated;
grant select, insert, update, delete on public.push_subscriptions, public.user_location_shares to authenticated;
grant select on public.business_products to anon;
drop policy if exists business_products_public_active_read on public.business_products;
create policy business_products_public_active_read on public.business_products
 for select to anon using(active=true);


-- The order-assignment actor must be the authenticated caller, never a caller-supplied identity.
create or replace function public.assign_order_secure(
 p_order_id uuid,p_captain_id uuid,p_actor_id uuid
) returns void language plpgsql security definer set search_path=public as $$
begin
 if auth.uid() is null or p_actor_id is distinct from auth.uid()
    or not exists(select 1 from public.user_roles where user_id=auth.uid() and role in ('admin','employee')) then
   raise exception 'forbidden';
 end if;
 if not exists(select 1 from public.user_roles ur join public.profiles p on p.id=ur.user_id
   where ur.user_id=p_captain_id and ur.role='captain' and coalesce(p.account_status,'active')='active') then
   raise exception 'captain unavailable';
 end if;
 update public.orders set captain_id=p_captain_id,status='assigned'
 where id=p_order_id and status in ('pending','accepted','ready');
 if not found then raise exception 'order unavailable'; end if;
 insert into public.order_status_history(order_id,new_status,changed_by) values(p_order_id,'assigned',auth.uid());
end;
$$;
revoke all on function public.assign_order_secure(uuid,uuid,uuid) from public,anon;
grant execute on function public.assign_order_secure(uuid,uuid,uuid) to authenticated,service_role;

-- External payouts stay disabled until a provider adapter is officially approved and tested.
update public.platform_settings set setting_value='false'::jsonb,updated_at=now()
where setting_key='external_transfers_enabled';
