-- Enforce the granular employee permissions already checked by the MERSAL API.
-- Admins pass has_employee_permission automatically; employees must hold the exact grant.
do $$
declare r record; v_def text; v_new text; v_old text; v_sig regprocedure;
begin
 for r in select * from (values
  ('public.admin_approve_topup(uuid)','finance.approve'),
  ('public.admin_list_captain_cash_receivables()','finance.read'),
  ('public.admin_record_captain_cash_remittance_safe(uuid,numeric,text,text,text)','finance.approve'),
  ('public.admin_reject_topup(uuid,text)','finance.approve'),
  ('public.admin_review_professional_application(uuid,boolean,text)','applications.review'),
  ('public.admin_review_withdrawal(uuid,boolean,text,text)','finance.approve'),
  ('public.admin_set_business_category_status(uuid,boolean)','businesses.manage'),
  ('public.admin_upsert_business_category(uuid,text,text,text,text,integer)','businesses.manage')
 ) as x(signature,permission_key)
 loop
  v_sig:=to_regprocedure(r.signature);
  if v_sig is null then raise exception 'Expected function missing: %',r.signature; end if;
  v_def:=pg_get_functiondef(v_sig);
  v_old:='if not public.is_admin() then raise exception ''forbidden''; end if;';
  v_new:=format('if auth.uid() is null or not public.has_employee_permission(%L) then raise exception ''forbidden''; end if;',r.permission_key);
  if position(v_old in v_def)=0 then raise exception 'Expected guard not found in %',r.signature; end if;
  execute replace(v_def,v_old,v_new);
 end loop;
 v_sig:='public.admin_set_account_status(uuid,text,text,timestamp with time zone)'::regprocedure;
 v_def:=pg_get_functiondef(v_sig);
 v_old:=$old$if auth.uid() is null or not exists (
    select 1 from public.user_roles where user_id = auth.uid() and role = 'admin'
  ) then raise exception 'صلاحية مدير النظام مطلوبة'; end if;$old$;
 v_new:=$new$if auth.uid() is null or not public.has_employee_permission('users.manage') then
    raise exception 'صلاحية إدارة الحسابات مطلوبة';
  end if;$new$;
 if position(v_old in v_def)=0 then raise exception 'Expected account status guard not found'; end if;
 execute replace(v_def,v_old,v_new);
 v_sig:='public.assign_order_secure(uuid,uuid,uuid)'::regprocedure;
 v_def:=pg_get_functiondef(v_sig);
 v_old:='or not exists(select 1 from public.user_roles where user_id=auth.uid() and role in (''admin'',''employee'')) then';
 v_new:='or not public.has_employee_permission(''orders.assign'') then';
 if position(v_old in v_def)=0 then raise exception 'Expected assignment guard not found'; end if;
 execute replace(v_def,v_old,v_new);
 v_sig:='public.mersal_admin_reverse_citizen_wallet(uuid,numeric,text,uuid)'::regprocedure;
 v_def:=pg_get_functiondef(v_sig);
 v_old:=$old$if auth.uid() is null or not exists (
    select 1 from public.user_roles where user_id = auth.uid() and role = 'admin'
  ) then raise exception 'صلاحية مدير النظام مطلوبة'; end if;$old$;
 v_new:=$new$if auth.uid() is null or not public.has_employee_permission('finance.reverse') then
    raise exception 'صلاحية عكس العمليات المالية مطلوبة';
  end if;$new$;
 if position(v_old in v_def)=0 then raise exception 'Expected wallet reversal guard not found'; end if;
 execute replace(v_def,v_old,v_new);
 v_sig:='public.update_order_status_secure(uuid,text,text)'::regprocedure;
 v_def:=pg_get_functiondef(v_sig);
 v_old:='if public.is_admin() then';
 v_new:='if public.has_employee_permission(''orders.manage'') then';
 if position(v_old in v_def)=0 then raise exception 'Expected order status guard not found'; end if;
 execute replace(v_def,v_old,v_new);
end $$;
