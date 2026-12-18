-- Admin-funded citizen wallet grants without debiting the administrator wallet.
-- Every grant is idempotent, audited, and posted as a balanced expense/liability journal entry.

create table if not exists public.wallet_grant_requests (
  id uuid primary key default gen_random_uuid(),
  request_key uuid not null unique,
  citizen_id uuid not null references auth.users(id),
  wallet_id uuid not null references public.wallets(id),
  amount numeric(14,2) not null check (amount > 0),
  currency text not null,
  reason text not null check (length(trim(reason)) > 0),
  created_by uuid not null references auth.users(id),
  wallet_transaction_id uuid unique references public.wallet_transactions(id),
  created_at timestamptz not null default now()
);

create index if not exists wallet_grant_requests_created_at_idx
  on public.wallet_grant_requests(created_at desc);
create index if not exists wallet_grant_requests_citizen_idx
  on public.wallet_grant_requests(citizen_id, created_at desc);

alter table public.wallet_grant_requests enable row level security;
revoke all on public.wallet_grant_requests from anon, authenticated;

create or replace function public.mersal_admin_grant_citizen_wallet(
  p_citizen_id uuid,
  p_amount numeric,
  p_currency text,
  p_reason text,
  p_request_key uuid
) returns jsonb
language plpgsql
security definer
set search_path = public
as $function$
declare
  v_wallet public.wallets;
  v_existing public.wallet_grant_requests;
  v_grant_id uuid;
  v_wallet_tx uuid;
  v_amount numeric(14,2);
  v_currency text;
  v_reason text;
  v_balance numeric(14,2);
  v_rows integer;
begin
  if auth.uid() is null or not exists (
    select 1 from public.user_roles where user_id=auth.uid() and role='admin'
  ) then
    raise exception 'صلاحية مدير النظام مطلوبة';
  end if;

  v_amount := round(p_amount,2);
  v_currency := upper(trim(coalesce(p_currency,'ILS')));
  v_reason := left(trim(coalesce(p_reason,'')),500);

  if p_citizen_id is null then raise exception 'يجب تحديد المواطن'; end if;
  if v_amount is null or v_amount <= 0 or v_amount > 100000 then
    raise exception 'المبلغ يجب أن يكون بين 0.01 و100000';
  end if;
  if v_currency !~ '^[A-Z]{3}$' then raise exception 'رمز العملة غير صالح'; end if;
  if length(v_reason) < 5 then raise exception 'سبب الإضافة ومصدر التمويل مطلوبان'; end if;
  if p_request_key is null then raise exception 'مفتاح العملية مطلوب لمنع التكرار'; end if;

  if not exists (
    select 1 from public.profiles p
    join public.user_roles r on r.user_id=p.id and r.role='citizen'
    where p.id=p_citizen_id and p.account_status='active'
  ) then
    raise exception 'حساب المواطن غير موجود أو غير نشط';
  end if;

  select * into v_wallet
  from public.wallets
  where owner_id=p_citizen_id and wallet_type='citizen' and currency=v_currency
  for update;
  if not found then raise exception 'محفظة المواطن غير موجودة بهذه العملة'; end if;

  insert into public.wallet_grant_requests(
    request_key,citizen_id,wallet_id,amount,currency,reason,created_by
  ) values (
    p_request_key,p_citizen_id,v_wallet.id,v_amount,v_currency,v_reason,auth.uid()
  )
  on conflict(request_key) do nothing;
  get diagnostics v_rows = row_count;

  if v_rows=0 then
    select * into v_existing from public.wallet_grant_requests where request_key=p_request_key;
    if v_existing.created_by<>auth.uid()
      or v_existing.citizen_id<>p_citizen_id
      or v_existing.wallet_id<>v_wallet.id
      or v_existing.amount<>v_amount
      or v_existing.currency<>v_currency
      or v_existing.reason<>v_reason then
      raise exception 'مفتاح العملية مستخدم لطلب مختلف';
    end if;
    select balance into v_balance from public.wallets where id=v_wallet.id;
    return jsonb_build_object(
      'grant_id',v_existing.id,'citizen_id',p_citizen_id,
      'wallet_transaction_id',v_existing.wallet_transaction_id,
      'amount',v_amount,'currency',v_currency,'balance',v_balance,'duplicate',true
    );
  end if;

  update public.wallets
  set balance=balance+v_amount
  where id=v_wallet.id
  returning balance into v_balance;

  insert into public.wallet_transactions(
    wallet_id,amount,direction,kind,reference_id,description
  ) values (
    v_wallet.id,v_amount,'credit','admin_wallet_grant',
    (select id from public.wallet_grant_requests where request_key=p_request_key),
    'منحة رصيد مواطن ممولة من الشركة: '||v_reason
  ) returning id into v_wallet_tx;

  update public.wallet_grant_requests
  set wallet_transaction_id=v_wallet_tx
  where request_key=p_request_key
  returning id into v_grant_id;

  insert into public.audit_logs(user_id,action,details)
  values(auth.uid(),'admin.citizen_wallet_grant',jsonb_build_object(
    'grant_id',v_grant_id,'citizen_id',p_citizen_id,'wallet_id',v_wallet.id,
    'amount',v_amount,'currency',v_currency,'reason',v_reason,
    'wallet_transaction_id',v_wallet_tx,'request_key',p_request_key,
    'administrator_wallet_debited',false,
    'funding_treatment','company_grant_expense'
  ));

  return jsonb_build_object(
    'grant_id',v_grant_id,'citizen_id',p_citizen_id,
    'wallet_transaction_id',v_wallet_tx,
    'amount',v_amount,'currency',v_currency,'balance',v_balance,'duplicate',false
  );
end;
$function$;

revoke all on function public.mersal_admin_grant_citizen_wallet(uuid,numeric,text,text,uuid) from public, anon;
grant execute on function public.mersal_admin_grant_citizen_wallet(uuid,numeric,text,text,uuid) to authenticated;

-- Post grant credits to a dedicated company grant-expense ledger account.
-- The administrator wallet and company cash/platform wallet are not debited.
create or replace function public.mersal_journal_from_wallet_transaction()
returns trigger
language plpgsql
security definer
set search_path to public
as $function$
declare
  v_wallet public.wallets;
  v_wallet_account uuid;
  v_offset_account uuid;
  v_entry uuid;
  v_offset_code text;
begin
  select * into v_wallet from public.wallets where id=new.wallet_id;
  if not found then raise exception 'wallet not found for journal posting'; end if;

  select id into v_wallet_account
  from public.ledger_accounts where wallet_id=v_wallet.id;

  if v_wallet_account is null then
    insert into public.ledger_accounts(account_code,account_name,account_type,currency,wallet_id)
    values(
      'wallet:'||v_wallet.id::text,
      'التزام محفظة '||v_wallet.wallet_type::text||' - '||v_wallet.owner_id::text,
      'liability',v_wallet.currency,v_wallet.id
    ) returning id into v_wallet_account;
  end if;

  if new.kind='admin_wallet_grant' then
    v_offset_code := 'expense:citizen_wallet_grants:'||v_wallet.currency;
    select id into v_offset_account from public.ledger_accounts
      where account_code=v_offset_code and active=true;
    if v_offset_account is null then
      insert into public.ledger_accounts(account_code,account_name,account_type,currency)
      values(v_offset_code,'مصروفات منح أرصدة المواطنين','expense',v_wallet.currency)
      on conflict(account_code) do update set active=true
      returning id into v_offset_account;
    end if;
  else
    v_offset_account := public.mersal_ensure_clearing_account(new.kind,v_wallet.currency);
  end if;

  insert into public.journal_entries(source_type,source_id,currency,description)
  values('wallet_transaction',new.id,v_wallet.currency,coalesce(new.description,new.kind))
  on conflict(source_type,source_id) do nothing
  returning id into v_entry;
  if v_entry is null then return new; end if;

  if new.direction='credit' then
    insert into public.journal_lines(journal_entry_id,account_id,line_no,debit,credit)
    values(v_entry,v_offset_account,1,new.amount,0),
          (v_entry,v_wallet_account,2,0,new.amount);
  else
    insert into public.journal_lines(journal_entry_id,account_id,line_no,debit,credit)
    values(v_entry,v_wallet_account,1,new.amount,0),
          (v_entry,v_offset_account,2,0,new.amount);
  end if;
  return new;
end;
$function$;
