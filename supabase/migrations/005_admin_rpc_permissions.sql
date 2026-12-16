-- MERSAL 005: allow authenticated administrators to execute top-up review RPCs.
-- The functions themselves enforce public.is_admin() using the caller's JWT identity.
revoke all on function public.admin_approve_topup(uuid) from public;
revoke all on function public.admin_reject_topup(uuid,text) from public;
grant execute on function public.admin_approve_topup(uuid) to authenticated;
grant execute on function public.admin_reject_topup(uuid,text) to authenticated;
