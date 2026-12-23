-- MERSAL V3 operational audit helpers. Additive only; no business data is changed.
create or replace function public.mersal_ops_security_report()
returns table(
  function_name text,
  arguments text,
  authenticated_can_execute boolean,
  anon_can_execute boolean,
  configured_search_path text,
  has_auth_uid_guard boolean,
  has_admin_guard boolean,
  source_length integer
)
language sql
security definer
set search_path = pg_catalog, public
as $$
  select
    p.proname::text,
    pg_get_function_identity_arguments(p.oid)::text,
    has_function_privilege('authenticated', p.oid, 'EXECUTE'),
    has_function_privilege('anon', p.oid, 'EXECUTE'),
    coalesce(array_to_string(p.proconfig, ','), '(default)'),
    position('auth.uid()' in p.prosrc) > 0,
    position('is_admin()' in p.prosrc) > 0,
    length(p.prosrc)::integer
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public'
    and p.prosecdef
    and p.proname <> 'mersal_ops_security_report'
  order by p.proname;
$$;
revoke all on function public.mersal_ops_security_report() from public, anon, authenticated;
grant execute on function public.mersal_ops_security_report() to service_role;

create or replace function public.mersal_ops_integrity_report()
returns jsonb
language sql
security definer
set search_path = pg_catalog, public
as $$
  with ledger_check as (
    select je.id
    from public.journal_entries je
    left join public.journal_lines jl on jl.journal_entry_id = je.id
    group by je.id
    having count(jl.id) < 2
       or abs(coalesce(sum(jl.debit),0) - coalesce(sum(jl.credit),0)) > 0.01
  ),
  order_counts as (
    select
      count(*) as total,
      count(*) filter (where status='delivered') as delivered,
      count(*) filter (where status='delivered' and settled_at is null) as delivered_unsettled,
      count(*) filter (where settled_at is not null and status<>'delivered') as settled_not_delivered
    from public.orders
  )
  select jsonb_build_object(
    'orders', (select to_jsonb(order_counts) from order_counts),
    'unbalanced_journal_entries', (select count(*) from ledger_check),
    'journal_entries', (select count(*) from public.journal_entries),
    'journal_lines', (select count(*) from public.journal_lines),
    'wallets', (select count(*) from public.wallets),
    'wallet_transactions', (select count(*) from public.wallet_transactions),
    'businesses', (select count(*) from public.business_profiles),
    'captains', (select count(*) from public.captain_profiles),
    'products', (select count(*) from public.business_products),
    'payment_providers', coalesce((
      select jsonb_agg(jsonb_build_object(
        'provider_code', provider_code,
        'display_name', display_name,
        'mode', mode,
        'enabled', enabled,
        'adapter_status', adapter_status,
        'endpoint_configured', endpoint_url is not null,
        'merchant_configured', merchant_id is not null,
        'secret_configured', encrypted_secret is not null,
        'last_test_status', last_test_status,
        'last_test_at', last_test_at
      ) order by provider_code)
      from public.payment_provider_configs
    ), '[]'::jsonb)
  );
$$;
revoke all on function public.mersal_ops_integrity_report() from public, anon, authenticated;
grant execute on function public.mersal_ops_integrity_report() to service_role;
