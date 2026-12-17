-- Automatic COD settlement on captain-confirmed delivery.
alter table public.orders add column if not exists settled_at timestamptz;
create unique index if not exists wallet_transactions_order_settlement_uq
  on public.wallet_transactions(wallet_id,reference_id)
  where kind='order_settlement' and reference_id is not null;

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
  values('captain_cash_receivable:'||new.currency,'ذمم نقدية مستحقة على الكباتن','asset',new.currency)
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

drop trigger if exists mersal_order_cod_settlement on public.orders;
create trigger mersal_order_cod_settlement before update of status on public.orders
for each row execute function public.mersal_settle_order_on_delivery();

create or replace function public.update_order_status_secure(p_order_id uuid,p_new_status text,p_note text default null)
returns void language plpgsql security definer set search_path=public as $$
declare o public.orders;
begin
  select * into o from public.orders where id=p_order_id for update;
  if not found then raise exception 'not found'; end if;
  if not (public.is_admin() or (o.captain_id=auth.uid() and p_new_status in ('picked_up','on_the_way','delivered'))
    or (o.business_id=auth.uid() and p_new_status in ('accepted','preparing','ready','rejected'))) then raise exception 'forbidden'; end if;
  if p_new_status not in ('accepted','preparing','ready','rejected','picked_up','on_the_way','delivered') then raise exception 'invalid status'; end if;
  if p_new_status='delivered' and o.payment_method='cash_on_delivery' and coalesce(p_note,'')<>'cash_collected_confirmed' then
    raise exception 'يجب تأكيد استلام المبلغ النقدي كاملاً قبل إغلاق الطلب';
  end if;
  update public.orders set status=p_new_status,
    accepted_at=case when p_new_status='accepted' then coalesce(accepted_at,now()) else accepted_at end,
    picked_up_at=case when p_new_status='picked_up' then coalesce(picked_up_at,now()) else picked_up_at end,
    delivered_at=case when p_new_status='delivered' then coalesce(delivered_at,now()) else delivered_at end
    where id=p_order_id;
  insert into public.order_status_history(order_id,old_status,new_status,changed_by,note)
  values(p_order_id,o.status,p_new_status,auth.uid(),
    case when p_new_status='delivered' and o.payment_method='cash_on_delivery' then 'أكد الكابتن استلام المبلغ النقدي كاملاً' else p_note end);
end; $$;
