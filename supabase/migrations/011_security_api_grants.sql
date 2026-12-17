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
