-- Captain-specific receivables and admin cash remittance workflow.
create or replace function public.mersal_settle_order_on_delivery()
returns trigger language plpgsql security definer set search_path=public as $$
declare
  v_business_wallet public.wallets; v_captain_wallet public.wallets;
  v_clearing uuid; v_receivable uuid; v_revenue uuid; v_entry uuid;
  v_revenue_amount numeric(14,2); v_expected_total numeric(14,2);
begin
  if new.status is distinct from 'delivered' or old.status='delivered'
     or new.payment_method is distinct from 'cash_on_delivery' then return new; end if;
  if new.settled_at is not null or new.payment_status='paid' then raise exception 'تمت تسوية هذا الطلب مسبقًا'; end if;
  if new.business_id is null or new.captain_id is null then raise exception 'لا يمكن تسوية الطلب قبل إسناده إلى منشأة وكابتن'; end if;
  if new.currency is null or new.currency not in ('ILS','USD','JOD') then raise exception 'عملة الطلب غير مدعومة في التسوية'; end if;
  v_revenue_amount:=round(coalesce(new.merchant_markup_total,0)+coalesce(new.company_commission_amount,0),2);
  v_expected_total:=round(coalesce(new.merchant_due,0)+coalesce(new.captain_due,0)+v_revenue_amount,2);
  if abs(v_expected_total-round(new.total,2))>0.01 then raise exception 'لقطة التسوية المالية لا تتوازن مع إجمالي الطلب'; end if;
  if coalesce(new.merchant_due,0)<0 or coalesce(new.captain_due,0)<0 or v_revenue_amount<0 or new.total<=0 then raise exception 'مبالغ التسوية غير صالحة'; end if;
  select * into v_business_wallet from public.wallets where owner_id=new.business_id and wallet_type='business' for update;
  if not found then raise exception 'محفظة المنشأة غير موجودة'; end if;
  select * into v_captain_wallet from public.wallets where owner_id=new.captain_id and wallet_type='captain' for update;
  if not found then raise exception 'محفظة الكابتن غير موجودة'; end if;
  if v_business_wallet.currency<>new.currency or v_captain_wallet.currency<>new.currency then raise exception 'عملة المحافظ لا تطابق عملة الطلب'; end if;
  v_clearing:=public.mersal_ensure_clearing_account('order_settlement',new.currency);
  insert into public.ledger_accounts(account_code,account_name,account_type,currency)
  values('captain_cash_receivable:'||new.captain_id::text||':'||new.currency,'ذمم نقدية مستحقة على الكابتن '||new.captain_id::text,'asset',new.currency)
  on conflict(account_code) do update set account_code=excluded.account_code returning id into v_receivable;
  insert into public.ledger_accounts(account_code,account_name,account_type,currency)
  values('mersal_order_revenue:'||new.currency,'إيرادات عمولات ورسوم طلبات مِرسال','revenue',new.currency)
  on conflict(account_code) do update set account_code=excluded.account_code returning id into v_revenue;
  if new.merchant_due>0 then
    update public.wallets set balance=balance+new.merchant_due where id=v_business_wallet.id;
    insert into public.wallet_transactions(wallet_id,amount,direction,kind,reference_id,description)
    values(v_business_wallet.id,new.merchant_due,'credit','order_settlement',new.id,'مستحقات المنشأة عن الطلب '||coalesce(new.order_number,new.id::text));
  end if;
  if new.captain_due>0 then
    update public.wallets set balance=balance+new.captain_due where id=v_captain_wallet.id;
    insert into public.wallet_transactions(wallet_id,amount,direction,kind,reference_id,description)
    values(v_captain_wallet.id,new.captain_due,'credit','order_settlement',new.id,'مستحقات الكابتن عن الطلب '||coalesce(new.order_number,new.id::text));
  end if;
  if v_revenue_amount>0 then
    insert into public.journal_entries(source_type,source_id,currency,description)
    values('order_settlement_revenue',new.id,new.currency,'إيرادات رسوم وعمولة الطلب '||coalesce(new.order_number,new.id::text))
    on conflict(source_type,source_id) do nothing returning id into v_entry;
    if v_entry is null then raise exception 'قيد إيرادات الطلب موجود مسبقًا'; end if;
    insert into public.journal_lines(journal_entry_id,account_id,line_no,debit,credit)
    values(v_entry,v_clearing,1,v_revenue_amount,0),(v_entry,v_revenue,2,0,v_revenue_amount);
  end if;
  insert into public.journal_entries(source_type,source_id,currency,description)
  values('order_cash_receivable',new.id,new.currency,'نقد محصل لدى الكابتن بانتظار توريده عن الطلب '||coalesce(new.order_number,new.id::text))
  on conflict(source_type,source_id) do nothing returning id into v_entry;
  if v_entry is null then raise exception 'قيد النقد المحصل للطلب موجود مسبقًا'; end if;
  insert into public.journal_lines(journal_entry_id,account_id,line_no,debit,credit)
  values(v_entry,v_receivable,1,new.total,0),(v_entry,v_clearing,2,0,new.total);
  insert into public.audit_logs(user_id,action,details)
  values(coalesce(auth.uid(),new.captain_id),'order_cash_on_delivery_settled',
    jsonb_build_object('order_id',new.id,'business_id',new.business_id,'captain_id',new.captain_id,
      'merchant_due',new.merchant_due,'captain_due',new.captain_due,'company_revenue',v_revenue_amount,'cash_receivable',new.total));
  new.payment_status:='paid'; new.settled_at:=now();
  return new;
end; $$;

create table if not exists public.captain_cash_remittances(
 id uuid primary key default gen_random_uuid(),
 captain_id uuid not null references auth.users(id),
 amount numeric(14,2) not null check(amount>0),
 currency text not null check(currency in ('ILS','USD','JOD')),
 reference text not null unique,
 notes text,
 received_by uuid not null references auth.users(id),
 received_at timestamptz not null default now()
);
alter table public.captain_cash_remittances enable row level security;
revoke all on public.captain_cash_remittances from anon,authenticated;

create or replace function public.admin_list_captain_cash_receivables()
returns table(captain_id uuid,full_name text,phone text,currency text,outstanding numeric)
language plpgsql security definer set search_path=public as $$
begin
 if not public.is_admin() then raise exception 'forbidden'; end if;
 return query
 select substring(la.account_code from '^captain_cash_receivable:([0-9a-f-]{36}):')::uuid,
  coalesce(p.full_name,'كابتن مِرسال'),p.phone,la.currency,
  round(coalesce(sum(jl.debit-jl.credit),0),2)
 from public.ledger_accounts la
 join public.journal_lines jl on jl.account_id=la.id
 left join public.profiles p on p.id=substring(la.account_code from '^captain_cash_receivable:([0-9a-f-]{36}):')::uuid
 where la.account_code like 'captain_cash_receivable:%'
 group by la.account_code,la.currency,p.full_name,p.phone
 having round(coalesce(sum(jl.debit-jl.credit),0),2)>0
 order by p.full_name;
end; $$;

create or replace function public.admin_record_captain_cash_remittance(
 p_captain_id uuid,p_amount numeric,p_currency text,p_reference text,p_notes text default null
) returns jsonb language plpgsql security definer set search_path=public as $$
declare
 v_amount numeric(14,2):=round(coalesce(p_amount,0),2);
 v_reference text:=btrim(coalesce(p_reference,''));
 v_account public.platform_accounts;
 v_receivable uuid; v_clearing uuid; v_remittance uuid; v_entry uuid; v_outstanding numeric(14,2);
begin
 if not public.is_admin() then raise exception 'forbidden'; end if;
 if p_captain_id is null or v_amount<=0 or p_currency not in ('ILS','USD','JOD') or length(v_reference)<3 or length(v_reference)>120 then raise exception 'بيانات توريد النقد غير صالحة'; end if;
 select * into v_account from public.platform_accounts where account_code='company_wallet' and currency=p_currency and active=true for update;
 if not found then raise exception 'حساب خزينة الشركة غير متاح لهذه العملة'; end if;
 select id into v_receivable from public.ledger_accounts where account_code='captain_cash_receivable:'||p_captain_id::text||':'||p_currency;
 if not found then raise exception 'لا توجد ذمم نقدية مسجلة لهذا الكابتن'; end if;
 select round(coalesce(sum(debit-credit),0),2) into v_outstanding from public.journal_lines where account_id=v_receivable;
 if v_amount>v_outstanding then raise exception 'المبلغ أكبر من النقد المستحق على الكابتن (%).',v_outstanding; end if;
 insert into public.captain_cash_remittances(captain_id,amount,currency,reference,notes,received_by)
 values(p_captain_id,v_amount,p_currency,v_reference,nullif(btrim(coalesce(p_notes,'')),''),auth.uid()) returning id into v_remittance;
 update public.platform_accounts set balance=balance+v_amount where id=v_account.id;
 insert into public.platform_account_transactions(platform_account_id,amount,direction,kind,reference_id,description,actor_user_id)
 values(v_account.id,v_amount,'credit','captain_cash_remittance',v_remittance,'توريد نقدي من الكابتن '||p_captain_id::text||' - مرجع '||v_reference,auth.uid());
 v_clearing:=public.mersal_ensure_clearing_account('captain_cash_remittance',p_currency);
 insert into public.journal_entries(source_type,source_id,currency,description)
 values('captain_cash_receivable_clear',v_remittance,p_currency,'تسوية ذمم نقدية للكابتن '||p_captain_id::text)
 on conflict(source_type,source_id) do nothing returning id into v_entry;
 if v_entry is null then raise exception 'قيد تسوية التوريد موجود مسبقًا'; end if;
 insert into public.journal_lines(journal_entry_id,account_id,line_no,debit,credit)
 values(v_entry,v_clearing,1,v_amount,0),(v_entry,v_receivable,2,0,v_amount);
 insert into public.audit_logs(user_id,action,details)
 values(auth.uid(),'captain_cash_remittance_recorded',jsonb_build_object('remittance_id',v_remittance,'captain_id',p_captain_id,'amount',v_amount,'currency',p_currency,'reference',v_reference));
 return jsonb_build_object('id',v_remittance,'captain_id',p_captain_id,'amount',v_amount,'currency',p_currency,'outstanding_after',round(v_outstanding-v_amount,2));
end; $$;
revoke all on function public.admin_list_captain_cash_receivables() from public,anon;
revoke all on function public.admin_record_captain_cash_remittance(uuid,numeric,text,text,text) from public,anon;
grant execute on function public.admin_list_captain_cash_receivables() to authenticated;
grant execute on function public.admin_record_captain_cash_remittance(uuid,numeric,text,text,text) to authenticated;
