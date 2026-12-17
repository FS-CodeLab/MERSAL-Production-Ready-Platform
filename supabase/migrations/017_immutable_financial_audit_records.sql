
-- MERSAL 017: consistent timestamps and append-only financial/audit evidence.

create or replace function public.mersal_touch_updated_at()
returns trigger language plpgsql set search_path=public as $$
begin
 new.updated_at=now();
 return new;
end;
$$;
revoke all on function public.mersal_touch_updated_at() from public,anon,authenticated;

do $$
declare t text;
begin
 foreach t in array array[
  'business_products','product_variants','cart_sessions','cart_items','coupons',
  'subscription_plans','subscriptions','fee_rules','orders'
 ] loop
  if exists(select 1 from information_schema.columns where table_schema='public' and table_name=t and column_name='updated_at') then
   execute format('drop trigger if exists %I on public.%I',t||'_touch_updated_at',t);
   execute format('create trigger %I before update on public.%I for each row execute function public.mersal_touch_updated_at()',t||'_touch_updated_at',t);
  end if;
 end loop;
end $$;

do $$
declare t text;
begin
 foreach t in array array[
  'wallet_transactions','platform_account_transactions','wallet_transfers',
  'journal_entries','journal_lines','audit_logs','account_control_events',
  'order_status_history','inventory_movements','coupon_redemptions',
  'document_review_events','settlement_lines','subscription_payments'
 ] loop
  execute format('drop trigger if exists %I on public.%I',t||'_append_only',t);
  execute format('create trigger %I before update or delete on public.%I for each row execute function public.mersal_prevent_ledger_mutation()',t||'_append_only',t);
 end loop;
end $$;
