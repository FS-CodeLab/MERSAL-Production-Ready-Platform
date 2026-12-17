-- MERSAL 013: performance indexes and RLS policy query optimization.
-- Adds indexes only; no application data is modified or removed.
do $$
declare r record; v_name text;
begin
 for r in
  select c.oid as constraint_oid,c.conrelid as table_oid,n.nspname as schema_name,t.relname as table_name,
         string_agg(format('%I',a.attname),', ' order by u.ord) as column_list,c.conkey
  from pg_constraint c
  join pg_class t on t.oid=c.conrelid
  join pg_namespace n on n.oid=t.relnamespace
  cross join lateral unnest(c.conkey) with ordinality u(attnum,ord)
  join pg_attribute a on a.attrelid=t.oid and a.attnum=u.attnum
  where c.contype='f' and n.nspname='public'
    and not exists (
      select 1 from pg_index i
      where i.indrelid=c.conrelid and i.indisvalid
        and (i.indkey::smallint[])[1:cardinality(c.conkey)] = c.conkey
    )
  group by c.oid,c.conrelid,n.nspname,t.relname,c.conkey
 loop
  v_name := 'fk_'||r.table_oid::text||'_'||r.constraint_oid::text;
  execute format('create index if not exists %I on %I.%I (%s)',v_name,r.schema_name,r.table_name,r.column_list);
 end loop;
end $$;
drop index if exists public.fk_17783_18093;
drop index if exists public.fk_18311_18325;
drop index if exists public.fk_18229_18241;
create index if not exists delivery_prices_to_zone_fk_idx on public.delivery_prices(to_zone);

-- Evaluate auth.uid() and admin checks once per statement, not once per row.
drop policy if exists profile_read on public.profiles;
create policy profile_read on public.profiles for select to authenticated using(id=(select auth.uid()) or (select public.is_admin()));
drop policy if exists roles_read on public.user_roles;
create policy roles_read on public.user_roles for select to authenticated using(user_id=(select auth.uid()) or (select public.is_admin()));
drop policy if exists wallet_read on public.wallets;
create policy wallet_read on public.wallets for select to authenticated using(owner_id=(select auth.uid()) or (select public.is_admin()));
drop policy if exists wallet_tx_read on public.wallet_transactions;
create policy wallet_tx_read on public.wallet_transactions for select to authenticated using(exists(select 1 from public.wallets w where w.id=wallet_id and (w.owner_id=(select auth.uid()) or (select public.is_admin()))));
drop policy if exists topup_read on public.topup_requests;
create policy topup_read on public.topup_requests for select to authenticated using(user_id=(select auth.uid()) or (select public.is_admin()));
drop policy if exists withdraw_read on public.withdrawal_requests;
create policy withdraw_read on public.withdrawal_requests for select to authenticated using(user_id=(select auth.uid()) or (select public.is_admin()));
drop policy if exists orders_read on public.orders;
create policy orders_read on public.orders for select to authenticated using(citizen_id=(select auth.uid()) or business_id=(select auth.uid()) or captain_id=(select auth.uid()) or (select public.is_admin()));
drop policy if exists history_read on public.order_status_history;
create policy history_read on public.order_status_history for select to authenticated using(exists(select 1 from public.orders o where o.id=order_id and (o.citizen_id=(select auth.uid()) or o.business_id=(select auth.uid()) or o.captain_id=(select auth.uid()) or (select public.is_admin()))));
drop policy if exists professional_application_read on public.professional_applications;
create policy professional_application_read on public.professional_applications for select to authenticated using(user_id=(select auth.uid()) or (select public.is_admin()));
drop policy if exists captain_profile_read on public.captain_profiles;
create policy captain_profile_read on public.captain_profiles for select to authenticated using(user_id=(select auth.uid()) or (select public.is_admin()));
drop policy if exists business_profile_read on public.business_profiles;
create policy business_profile_read on public.business_profiles for select to authenticated using(user_id=(select auth.uid()) or (select public.is_admin()));
drop policy if exists wallet_transfer_read on public.wallet_transfers;
create policy wallet_transfer_read on public.wallet_transfers for select to authenticated using(sender_user_id=(select auth.uid()) or recipient_user_id=(select auth.uid()) or (select public.is_admin()));
drop policy if exists business_products_read on public.business_products;
create policy business_products_read on public.business_products for select to authenticated using(active or business_id=(select auth.uid()) or (select public.is_admin()));
drop policy if exists business_products_owner_insert on public.business_products;
create policy business_products_owner_insert on public.business_products for insert to authenticated with check(business_id=(select auth.uid()) and exists(select 1 from public.user_roles where user_id=(select auth.uid()) and role='business'));
drop policy if exists business_products_owner_update on public.business_products;
create policy business_products_owner_update on public.business_products for update to authenticated using(business_id=(select auth.uid()) or (select public.is_admin())) with check(business_id=(select auth.uid()) or (select public.is_admin()));
drop policy if exists business_products_owner_delete on public.business_products;
create policy business_products_owner_delete on public.business_products for delete to authenticated using(business_id=(select auth.uid()) or (select public.is_admin()));
drop policy if exists push_subscriptions_owner_all on public.push_subscriptions;
create policy push_subscriptions_owner_all on public.push_subscriptions for all to authenticated using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()));
drop policy if exists user_location_shares_owner_all on public.user_location_shares;
create policy user_location_shares_owner_all on public.user_location_shares for all to authenticated using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()));

drop policy if exists prices_read on public.delivery_prices;
drop policy if exists delivery_prices_public_active_read on public.delivery_prices;
create policy delivery_prices_anon_active_read on public.delivery_prices for select to anon using(active=true);
create policy delivery_prices_authenticated_read on public.delivery_prices for select to authenticated using(active=true or (select public.is_admin()));
drop policy if exists zones_read on public.delivery_zones;
drop policy if exists delivery_zones_public_active_read on public.delivery_zones;
create policy delivery_zones_anon_active_read on public.delivery_zones for select to anon using(active=true);
create policy delivery_zones_authenticated_read on public.delivery_zones for select to authenticated using(active=true or (select public.is_admin()));

create or replace function public.mersal_prevent_ledger_mutation()
returns trigger language plpgsql set search_path=public as $$
begin
 raise exception 'السجلات المحاسبية غير قابلة للتعديل أو الحذف؛ استخدم قيداً عكسياً موثقاً';
end;
$$;
revoke all on function public.mersal_prevent_ledger_mutation() from public,anon,authenticated;
