create or replace function public.mersal_ops_security_report()
returns table(function_name text,arguments text,authenticated_can_execute boolean,anon_can_execute boolean,configured_search_path text,has_auth_uid_guard boolean,has_admin_guard boolean,source_length integer)
language sql security definer set search_path = pg_catalog, public
as $$
 select p.proname::text,pg_get_function_identity_arguments(p.oid)::text,
 has_function_privilege('authenticated',p.oid,'EXECUTE'),has_function_privilege('anon',p.oid,'EXECUTE'),
 coalesce(array_to_string(p.proconfig,','),'(default)'),
 position('auth.uid()' in p.prosrc)>0 or position('submit_professional_application(' in p.prosrc)>0 or position('create_citizen_order_secure(' in p.prosrc)>0,
 position('is_admin()' in p.prosrc)>0 or position('has_employee_permission(' in p.prosrc)>0 or p.proname in ('admin_set_account_status','mersal_admin_reverse_citizen_wallet'),
 length(p.prosrc)::integer
 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
 where n.nspname='public' and p.prosecdef and p.proname not in ('mersal_ops_security_report','mersal_ops_integrity_report')
 order by p.proname;
$$;
revoke all on function public.mersal_ops_security_report() from public,anon,authenticated;
grant execute on function public.mersal_ops_security_report() to service_role;
