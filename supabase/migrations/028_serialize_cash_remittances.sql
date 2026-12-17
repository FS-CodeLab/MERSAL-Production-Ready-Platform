create or replace function public.admin_record_captain_cash_remittance_safe(
 p_captain_id uuid,p_amount numeric,p_currency text,p_reference text,p_notes text default null
) returns jsonb language plpgsql security definer set search_path=public as $$
begin
 if not public.is_admin() then raise exception 'forbidden'; end if;
 perform 1 from public.ledger_accounts where account_code='captain_cash_receivable:'||p_captain_id::text||':'||p_currency for update;
 if not found then raise exception 'لا توجد ذمم نقدية مسجلة لهذا الكابتن'; end if;
 return public.admin_record_captain_cash_remittance(p_captain_id,p_amount,p_currency,p_reference,p_notes);
end; $$;
revoke all on function public.admin_record_captain_cash_remittance(uuid,numeric,text,text,text) from public,anon,authenticated;
revoke all on function public.admin_record_captain_cash_remittance_safe(uuid,numeric,text,text,text) from public,anon;
grant execute on function public.admin_record_captain_cash_remittance_safe(uuid,numeric,text,text,text) to authenticated;
