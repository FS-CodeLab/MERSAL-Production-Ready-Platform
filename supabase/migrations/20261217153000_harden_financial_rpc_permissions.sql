-- MERSAL V2: enforce the same fine-grained finance permissions at the database RPC boundary.
-- Additive/idempotent: replaces function bodies only; no tables, rows, balances, or history are changed.

create or replace function public.admin_approve_topup(p_request_id uuid)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  r public.topup_requests;
  w public.wallets;
begin
  if not public.has_employee_permission('finance.approve') then
    raise exception 'forbidden';
  end if;

  select * into r
  from public.topup_requests
  where id = p_request_id
  for update;

  if not found or r.status <> 'pending' then
    raise exception 'unavailable';
  end if;

  select * into w
  from public.wallets
  where owner_id = r.user_id and wallet_type = 'citizen'
  for update;

  if not found then
    raise exception 'wallet unavailable';
  end if;

  update public.wallets
  set balance = balance + r.amount
  where id = w.id;

  insert into public.wallet_transactions(wallet_id, amount, direction, kind, reference_id)
  values (w.id, r.amount, 'credit', 'manual_topup', r.id);

  update public.topup_requests
  set status = 'approved', reviewed_by = auth.uid()
  where id = r.id;
end;
$function$;

create or replace function public.admin_reject_topup(p_request_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if not public.has_employee_permission('finance.approve') then
    raise exception 'forbidden';
  end if;

  if nullif(btrim(p_reason), '') is null then
    raise exception 'rejection reason required';
  end if;

  update public.topup_requests
  set status = 'rejected',
      reviewed_by = auth.uid(),
      review_reason = btrim(p_reason)
  where id = p_request_id and status = 'pending';

  if not found then
    raise exception 'unavailable';
  end if;
end;
$function$;

create or replace function public.admin_review_withdrawal(
  p_request_id uuid,
  p_paid boolean,
  p_provider_reference text default null,
  p_reason text default null
)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  r public.withdrawal_requests;
  w public.wallets;
  wt public.app_role;
begin
  if not public.has_employee_permission('finance.approve') then
    raise exception 'forbidden';
  end if;

  select * into r
  from public.withdrawal_requests
  where id = p_request_id
  for update;

  if not found or r.status <> 'pending' then
    raise exception 'withdrawal unavailable';
  end if;

  if p_paid then
    if nullif(btrim(p_provider_reference), '') is null then
      raise exception 'provider reference required';
    end if;

    update public.withdrawal_requests
    set status = 'paid',
        provider_reference = btrim(p_provider_reference),
        reviewed_by = auth.uid()
    where id = r.id;
  else
    if nullif(btrim(p_reason), '') is null then
      raise exception 'rejection reason required';
    end if;

    if r.wallet_id is not null then
      select * into w from public.wallets where id = r.wallet_id for update;
    else
      select role into wt
      from public.user_roles
      where user_id = r.user_id and role in ('captain', 'business')
      order by case when role = 'captain' then 1 else 2 end
      limit 1;

      if wt is null then
        raise exception 'wallet role unavailable';
      end if;

      select * into w
      from public.wallets
      where owner_id = r.user_id and wallet_type = wt
      for update;
    end if;

    if not found then
      raise exception 'wallet unavailable';
    end if;

    update public.wallets
    set balance = balance + r.amount
    where id = w.id;

    insert into public.wallet_transactions(wallet_id, amount, direction, kind, reference_id, description)
    values (w.id, r.amount, 'credit', 'withdrawal_refund', r.id, btrim(p_reason));

    update public.withdrawal_requests
    set status = 'rejected',
        review_reason = btrim(p_reason),
        reviewed_by = auth.uid()
    where id = r.id;
  end if;

  insert into public.audit_logs(user_id, action, details)
  values (
    auth.uid(),
    'withdrawal_review',
    jsonb_build_object('request_id', r.id, 'paid', p_paid, 'amount', r.amount)
  );
end;
$function$;

create or replace function public.admin_list_captain_cash_receivables()
returns table(captain_id uuid, full_name text, phone text, currency text, outstanding numeric)
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if not public.has_employee_permission('finance.read') then
    raise exception 'forbidden';
  end if;

  return query
  select
    substring(la.account_code from '^captain_cash_receivable:([0-9a-f-]{36}):')::uuid,
    coalesce(p.full_name, 'كابتن مِرسال'),
    p.phone,
    la.currency,
    round(coalesce(sum(jl.debit - jl.credit), 0), 2)
  from public.ledger_accounts la
  join public.journal_lines jl on jl.account_id = la.id
  left join public.profiles p
    on p.id = substring(la.account_code from '^captain_cash_receivable:([0-9a-f-]{36}):')::uuid
  where la.account_code like 'captain_cash_receivable:%'
  group by la.account_code, la.currency, p.full_name, p.phone
  having round(coalesce(sum(jl.debit - jl.credit), 0), 2) > 0
  order by p.full_name;
end;
$function$;

-- This cash-remittance action is admin-only in the Edge API; keep the RPC equally strict.
create or replace function public.admin_record_captain_cash_remittance_safe(
  p_captain_id uuid,
  p_amount numeric,
  p_currency text,
  p_reference text,
  p_notes text default null
)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if not exists (
    select 1
    from public.user_roles
    where user_id = auth.uid() and role = 'admin'
  ) then
    raise exception 'forbidden';
  end if;

  perform 1
  from public.ledger_accounts
  where account_code = 'captain_cash_receivable:' || p_captain_id::text || ':' || p_currency
  for update;

  if not found then
    raise exception 'لا توجد ذمم نقدية مسجلة لهذا الكابتن';
  end if;

  return public.admin_record_captain_cash_remittance(
    p_captain_id, p_amount, p_currency, p_reference, p_notes
  );
end;
$function$;
