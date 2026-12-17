-- MERSAL 009: account controls, external payout switch, merchant price uplift and audited wallet reversals.
-- Additive only. Depends on the existing Mersal schema and migration 008.
-- Do NOT apply to production until the read-only audit and verified backup are reviewed.

alter table public.profiles
  add column if not exists account_status text not null default 'active',
  add column if not exists account_status_reason text,
  add column if not exists account_status_until timestamptz,
  add column if not exists account_status_updated_at timestamptz,
  add column if not exists account_status_updated_by uuid references auth.users(id);

alter table public.profiles drop constraint if exists profiles_account_status_check;
alter table public.profiles add constraint profiles_account_status_check
  check (account_status in ('active','warned','suspended'));

create table if not exists public.account_control_events (
  id uuid primary key default gen_random_uuid(),
  target_user_id uuid not null references auth.users(id),
  actor_user_id uuid not null references auth.users(id),
  previous_status text,
  new_status text not null check (new_status in ('active','warned','suspended')),
  reason text not null,
  until_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists account_control_events_target_created_idx
  on public.account_control_events(target_user_id, created_at desc);
alter table public.account_control_events enable row level security;
drop policy if exists account_control_events_admin_read on public.account_control_events;
create policy account_control_events_admin_read on public.account_control_events
  for select to authenticated using (public.is_admin());

create table if not exists public.platform_accounts (
  id uuid primary key default gen_random_uuid(),
  account_code text not null unique,
  account_name text not null,
  currency text not null default 'ILS',
  balance numeric(14,2) not null default 0 check (balance >= 0),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
insert into public.platform_accounts(account_code,account_name,currency)
values ('company_wallet','محفظة مِرسال الرئيسية','ILS')
on conflict (account_code) do nothing;

create table if not exists public.platform_account_transactions (
  id uuid primary key default gen_random_uuid(),
  platform_account_id uuid not null references public.platform_accounts(id),
  amount numeric(14,2) not null check (amount > 0),
  direction text not null check (direction in ('credit','debit')),
  kind text not null,
  reference_id uuid,
  description text not null,
  actor_user_id uuid references auth.users(id),
  created_at timestamptz not null default now()
);
create index if not exists platform_account_transactions_account_created_idx
  on public.platform_account_transactions(platform_account_id, created_at desc);
alter table public.platform_account_transactions enable row level security;
drop policy if exists platform_account_transactions_admin_read on public.platform_account_transactions;
create policy platform_account_transactions_admin_read on public.platform_account_transactions
  for select to authenticated using (public.is_admin());

-- Explicit platform-level controls and merchant price-uplift defaults.
insert into public.platform_settings(setting_key,setting_value,description)
values
 ('external_transfers_enabled','true'::jsonb,'السماح بطلبات السحب والتحويل إلى مزودي الدفع الخارجيين'),
 ('merchant_markup_enabled','false'::jsonb,'تفعيل رسوم مِرسال الإضافية على أسعار منتجات المتاجر'),
 ('merchant_markup_mode','"fixed"'::jsonb,'طريقة رسوم مِرسال على المنتج: fixed أو percent'),
 ('merchant_markup_value','5'::jsonb,'قيمة رسوم مِرسال الافتراضية على المنتج'),
 ('captain_commission_percent','0'::jsonb,'نسبة مستحق الكابتن الافتراضية؛ تضبط بعد اعتماد سياسة التوصيل')
on conflict(setting_key) do nothing;

alter table public.business_products
  add column if not exists customer_markup_enabled boolean,
  add column if not exists customer_markup_mode text,
  add column if not exists customer_markup_value numeric(12,2);

alter table public.business_products drop constraint if exists business_products_markup_mode_check;
alter table public.business_products add constraint business_products_markup_mode_check
  check (customer_markup_mode is null or customer_markup_mode in ('fixed','percent'));
alter table public.business_products drop constraint if exists business_products_markup_value_check;
alter table public.business_products add constraint business_products_markup_value_check
  check (customer_markup_value is null or customer_markup_value >= 0);

alter table public.orders
  add column if not exists merchant_markup_total numeric(14,2) not null default 0,
  add column if not exists company_commission_amount numeric(14,2) not null default 0,
  add column if not exists captain_earning numeric(14,2) not null default 0,
  add column if not exists financial_snapshot jsonb not null default '{}'::jsonb;

alter table public.withdrawal_requests
  add column if not exists wallet_id uuid references public.wallets(id);

create or replace function public.mersal_assert_account_active(p_user_id uuid)
returns void
language plpgsql
stable
security definer
set search_path = public
as $$
declare v_status text;
begin
  select account_status into v_status from public.profiles where id = p_user_id;
  if v_status = 'suspended' then
    raise exception 'تم إيقاف الحساب مؤقتًا. يرجى التواصل مع إدارة مِرسال.';
  end if;
end;
$$;
revoke all on function public.mersal_assert_account_active(uuid) from public;
-- Internal helper: callable by the SECURITY DEFINER routines and triggers only.

create or replace function public.admin_set_account_status(
  p_user_id uuid,
  p_status text,
  p_reason text,
  p_until timestamptz default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare v_old text; v_event uuid;
begin
  if auth.uid() is null or not exists (
    select 1 from public.user_roles where user_id = auth.uid() and role = 'admin'
  ) then raise exception 'صلاحية مدير النظام مطلوبة'; end if;
  if p_status not in ('active','warned','suspended') then raise exception 'حالة الحساب غير صالحة'; end if;
  if nullif(trim(p_reason),'') is null then raise exception 'سبب الإجراء مطلوب'; end if;
  if p_user_id = auth.uid() then raise exception 'لا يمكن تغيير حالة حساب المدير الحالي من هذه الشاشة'; end if;
  if not exists(select 1 from public.user_roles where user_id=p_user_id and role in ('citizen','captain','business')) then
    raise exception 'يمكن تطبيق هذا الإجراء على حسابات المواطنين والكباتن والمتاجر فقط';
  end if;
  if p_until is not null and p_until <= now() then raise exception 'تاريخ انتهاء الإيقاف يجب أن يكون في المستقبل'; end if;
  select account_status into v_old from public.profiles where id = p_user_id for update;
  if not found then raise exception 'الحساب غير موجود'; end if;
  update public.profiles set
    account_status = p_status,
    account_status_reason = left(trim(p_reason),500),
    account_status_until = p_until,
    account_status_updated_at = now(),
    account_status_updated_by = auth.uid()
  where id = p_user_id;
  insert into public.account_control_events(target_user_id,actor_user_id,previous_status,new_status,reason,until_at)
  values(p_user_id,auth.uid(),coalesce(v_old,'active'),p_status,left(trim(p_reason),500),p_until)
  returning id into v_event;
  insert into public.audit_logs(user_id,action,details)
  values(auth.uid(),'admin.account_status_changed',jsonb_build_object(
    'target_user_id',p_user_id,'previous_status',coalesce(v_old,'active'),
    'new_status',p_status,'reason',left(trim(p_reason),500),'until_at',p_until
  ));
  return v_event;
end;
$$;
revoke all on function public.admin_set_account_status(uuid,text,text,timestamptz) from public;
grant execute on function public.admin_set_account_status(uuid,text,text,timestamptz) to authenticated, service_role;

-- Admin-only reverse debit from a citizen wallet into the Mersal company wallet.
-- Both balances and both transaction records change in one database transaction.
create table if not exists public.wallet_reversal_requests (
  request_key uuid primary key,
  wallet_id uuid not null references public.wallets(id),
  citizen_id uuid not null references auth.users(id),
  amount numeric(14,2) not null check(amount>0),
  currency text not null,
  reason text not null,
  actor_user_id uuid not null references auth.users(id),
  wallet_transaction_id uuid references public.wallet_transactions(id),
  company_transaction_id uuid references public.platform_account_transactions(id),
  created_at timestamptz not null default now()
);
alter table public.wallet_reversal_requests enable row level security;
revoke all on table public.wallet_reversal_requests from anon, authenticated;
grant select on table public.wallet_reversal_requests to authenticated;
drop policy if exists wallet_reversal_requests_admin_read on public.wallet_reversal_requests;
create policy wallet_reversal_requests_admin_read on public.wallet_reversal_requests
  for select to authenticated using (public.is_admin());

-- Idempotency key prevents duplicate deductions if the client retries after a timeout.
create or replace function public.mersal_admin_reverse_citizen_wallet(
  p_wallet_id uuid,
  p_amount numeric,
  p_reason text,
  p_request_key uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_wallet public.wallets;
  v_company public.platform_accounts;
  v_existing public.wallet_reversal_requests;
  v_wallet_tx uuid;
  v_company_tx uuid;
  v_amount numeric(14,2);
  v_rows integer;
begin
  if auth.uid() is null or not exists (
    select 1 from public.user_roles where user_id = auth.uid() and role = 'admin'
  ) then raise exception 'صلاحية مدير النظام مطلوبة'; end if;
  v_amount := round(p_amount,2);
  if v_amount is null or v_amount <= 0 then raise exception 'المبلغ يجب أن يكون أكبر من صفر'; end if;
  if nullif(trim(p_reason),'') is null then raise exception 'سبب العملية العكسية مطلوب'; end if;
  if p_request_key is null then raise exception 'مفتاح العملية مطلوب لمنع التكرار'; end if;

  select * into v_wallet from public.wallets where id = p_wallet_id for update;
  if not found or v_wallet.wallet_type <> 'citizen' then raise exception 'محفظة المواطن غير موجودة'; end if;

  insert into public.wallet_reversal_requests(request_key,wallet_id,citizen_id,amount,currency,reason,actor_user_id)
  values(p_request_key,v_wallet.id,v_wallet.owner_id,v_amount,v_wallet.currency,left(trim(p_reason),500),auth.uid())
  on conflict(request_key) do nothing;
  get diagnostics v_rows = row_count;
  if v_rows = 0 then
    select * into v_existing from public.wallet_reversal_requests where request_key=p_request_key;
    if v_existing.actor_user_id <> auth.uid()
       or v_existing.wallet_id <> p_wallet_id
       or v_existing.amount <> v_amount
       or v_existing.reason <> left(trim(p_reason),500) then
      raise exception 'مفتاح العملية مستخدم لطلب مختلف';
    end if;
    return jsonb_build_object(
      'wallet_transaction_id',v_existing.wallet_transaction_id,
      'company_transaction_id',v_existing.company_transaction_id,
      'amount',v_existing.amount,'currency',v_existing.currency,'duplicate',true
    );
  end if;

  if v_wallet.balance < v_amount then raise exception 'الرصيد المتاح أقل من المبلغ المطلوب'; end if;
  select * into v_company from public.platform_accounts
    where account_code = 'company_wallet' and currency = v_wallet.currency and active = true for update;
  if not found then raise exception 'حساب مِرسال الرئيسي غير مهيأ لهذه العملة'; end if;

  update public.wallets set balance = balance - v_amount where id = v_wallet.id;
  update public.platform_accounts set balance = balance + v_amount, updated_at = now()
    where id = v_company.id;

  insert into public.wallet_transactions(wallet_id,amount,direction,kind,description)
  values(v_wallet.id,v_amount,'debit','admin_wallet_reversal',left(trim(p_reason),500))
  returning id into v_wallet_tx;

  insert into public.platform_account_transactions(platform_account_id,amount,direction,kind,reference_id,description,actor_user_id)
  values(v_company.id,v_amount,'credit','citizen_wallet_reversal',v_wallet_tx,left(trim(p_reason),500),auth.uid())
  returning id into v_company_tx;

  update public.wallet_reversal_requests set
    wallet_transaction_id=v_wallet_tx,company_transaction_id=v_company_tx
  where request_key=p_request_key;

  insert into public.audit_logs(user_id,action,details)
  values(auth.uid(),'admin.citizen_wallet_reversal',jsonb_build_object(
    'citizen_id',v_wallet.owner_id,'wallet_id',v_wallet.id,'amount',v_amount,
    'currency',v_wallet.currency,'wallet_transaction_id',v_wallet_tx,
    'company_transaction_id',v_company_tx,'reason',left(trim(p_reason),500),
    'request_key',p_request_key
  ));

  return jsonb_build_object(
    'wallet_transaction_id',v_wallet_tx,
    'company_transaction_id',v_company_tx,
    'citizen_balance',v_wallet.balance-v_amount,
    'company_balance',v_company.balance+v_amount,
    'amount',v_amount,'currency',v_wallet.currency,'duplicate',false
  );
end;
$$;
revoke all on function public.mersal_admin_reverse_citizen_wallet(uuid,numeric,text,uuid) from public;
grant execute on function public.mersal_admin_reverse_citizen_wallet(uuid,numeric,text,uuid) to authenticated, service_role;

create or replace function public.request_withdrawal(p_amount numeric,p_provider text,p_destination text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare w public.wallets; v_type public.app_role; v_id uuid; v_enabled boolean;
begin
  if auth.uid() is null or p_amount is null or p_amount <= 0
     or nullif(trim(p_provider),'') is null or nullif(trim(p_destination),'') is null
  then raise exception 'طلب سحب غير صالح'; end if;
  perform public.mersal_assert_account_active(auth.uid());
  select coalesce((select (setting_value #>> '{}')::boolean
    from public.platform_settings where setting_key='external_transfers_enabled'),true)
    into v_enabled;
  if not v_enabled then raise exception 'التحويلات الخارجية متوقفة مؤقتًا من إدارة مِرسال'; end if;

  select role into v_type from public.user_roles
    where user_id=auth.uid() and role in ('captain','business')
    order by case when role='captain' then 1 else 2 end limit 1;
  if v_type is null then raise exception 'هذه الخدمة متاحة للكابتن والمتجر فقط'; end if;
  select * into w from public.wallets where owner_id=auth.uid() and wallet_type=v_type for update;
  if not found or w.balance < p_amount then raise exception 'الرصيد غير كافٍ'; end if;

  update public.wallets set balance=balance-p_amount where id=w.id;
  insert into public.wallet_transactions(wallet_id,amount,direction,kind,description)
  values(w.id,p_amount,'debit','withdrawal_hold','حجز مبلغ طلب سحب خارجي');
  insert into public.withdrawal_requests(user_id,wallet_id,amount,provider,destination)
  values(auth.uid(),w.id,p_amount,trim(p_provider),trim(p_destination)) returning id into v_id;
  return v_id;
end;
$$;

-- Block internal transfers for suspended senders and suspended recipients.
create or replace function public.transfer_wallet_by_phone(p_recipient_phone text,p_amount numeric,p_note text default null)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare sw public.wallets; rw public.wallets; rid uuid; v_id uuid;
begin
  if auth.uid() is null or p_amount is null or p_amount <= 0 then raise exception 'بيانات التحويل غير صالحة'; end if;
  perform public.mersal_assert_account_active(auth.uid());

  if (select count(*) from public.profiles where phone=trim(p_recipient_phone) and id<>auth.uid()) <> 1
  then raise exception 'رقم المستلم غير موجود أو غير فريد'; end if;
  select id into rid from public.profiles where phone=trim(p_recipient_phone) and id<>auth.uid();
  perform public.mersal_assert_account_active(rid);

  select * into sw from public.wallets where owner_id=auth.uid()
    and wallet_type in ('citizen','captain','business')
    order by case wallet_type when 'captain' then 1 when 'business' then 2 else 3 end limit 1;
  if not found then raise exception 'محفظة المرسل غير موجودة'; end if;
  select * into rw from public.wallets where owner_id=rid
    and wallet_type in ('citizen','captain','business')
    order by case when wallet_type=sw.wallet_type then 0 when wallet_type='citizen' then 1 else 2 end limit 1;
  if not found then raise exception 'محفظة المستلم غير موجودة'; end if;

  perform 1 from public.wallets where id in (sw.id,rw.id) order by id for update;
  select * into sw from public.wallets where id=sw.id;
  select * into rw from public.wallets where id=rw.id;
  if sw.currency <> rw.currency then raise exception 'العملة غير متطابقة'; end if;
  if sw.balance < p_amount then raise exception 'الرصيد غير كافٍ'; end if;

  update public.wallets set balance=balance-p_amount where id=sw.id;
  update public.wallets set balance=balance+p_amount where id=rw.id;
  insert into public.wallet_transfers(sender_wallet_id,recipient_wallet_id,sender_user_id,recipient_user_id,amount,currency,note)
  values(sw.id,rw.id,auth.uid(),rid,p_amount,sw.currency,nullif(trim(p_note),'')) returning id into v_id;
  insert into public.wallet_transactions(wallet_id,amount,direction,kind,reference_id,description)
  values(sw.id,p_amount,'debit','internal_transfer',v_id,'تحويل داخلي صادر'),
        (rw.id,p_amount,'credit','internal_transfer',v_id,'تحويل داخلي وارد');
  insert into public.audit_logs(user_id,action,details)
  values(auth.uid(),'wallet_internal_transfer',jsonb_build_object('transfer_id',v_id,'recipient_id',rid,'amount',p_amount));
  return v_id;
end;
$$;

revoke all on function public.request_withdrawal(numeric,text,text) from public;
grant execute on function public.request_withdrawal(numeric,text,text) to authenticated, service_role;
revoke all on function public.transfer_wallet_by_phone(text,numeric,text) from public;
grant execute on function public.transfer_wallet_by_phone(text,numeric,text) to authenticated, service_role;

comment on table public.platform_accounts is 'Mersal treasury accounts, separate from customer/captain/merchant wallets.';
comment on column public.business_products.customer_markup_value is 'Optional per-product override; null inherits platform markup settings.';
comment on column public.orders.financial_snapshot is 'Immutable checkout-time snapshot of item price, merchant markup, delivery fee and payout splits.';


-- Defense in depth: even direct authenticated table writes/RPC paths cannot mutate
-- sensitive records while the acting account is suspended.
create or replace function public.mersal_guard_suspended_actor()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null then
    perform public.mersal_assert_account_active(auth.uid());
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;
revoke all on function public.mersal_guard_suspended_actor() from public;
-- Trigger helper: direct invocation is not exposed to application roles.

drop trigger if exists mersal_guard_wallet_transactions on public.wallet_transactions;
create trigger mersal_guard_wallet_transactions
before insert on public.wallet_transactions
for each row execute function public.mersal_guard_suspended_actor();

drop trigger if exists mersal_guard_wallet_transfers on public.wallet_transfers;
create trigger mersal_guard_wallet_transfers
before insert on public.wallet_transfers
for each row execute function public.mersal_guard_suspended_actor();

drop trigger if exists mersal_guard_topup_requests on public.topup_requests;
create trigger mersal_guard_topup_requests
before insert on public.topup_requests
for each row execute function public.mersal_guard_suspended_actor();

drop trigger if exists mersal_guard_withdrawal_requests on public.withdrawal_requests;
create trigger mersal_guard_withdrawal_requests
before insert on public.withdrawal_requests
for each row execute function public.mersal_guard_suspended_actor();

drop trigger if exists mersal_guard_professional_applications on public.professional_applications;
create trigger mersal_guard_professional_applications
before insert or update on public.professional_applications
for each row execute function public.mersal_guard_suspended_actor();

drop trigger if exists mersal_guard_orders on public.orders;
create trigger mersal_guard_orders
before insert or update on public.orders
for each row execute function public.mersal_guard_suspended_actor();

drop trigger if exists mersal_guard_business_products on public.business_products;
create trigger mersal_guard_business_products
before insert or update or delete on public.business_products
for each row execute function public.mersal_guard_suspended_actor();


-- Treasury data is private to administrators; service-role routines perform mutations.
alter table public.platform_accounts enable row level security;
drop policy if exists platform_accounts_admin_read on public.platform_accounts;
create policy platform_accounts_admin_read on public.platform_accounts
  for select to authenticated using (public.is_admin());
revoke all on table public.platform_accounts from anon, authenticated;
grant select on table public.platform_accounts to authenticated;
revoke all on table public.platform_account_transactions from anon, authenticated;
grant select on table public.platform_account_transactions to authenticated;

-- A catalog price preview is not sufficient to collect the fee. Keep the master
-- switch locked until the transactional checkout/settlement implementation is certified.
insert into public.platform_settings(setting_key,setting_value,description)
values ('merchant_markup_checkout_ready','false'::jsonb,'لا يتم تحصيل رسوم المنتج قبل اكتمال واختبار دورة الطلب والتسوية المالية')
on conflict(setting_key) do nothing;

create or replace function public.mersal_protect_product_markup()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null
     and not exists (select 1 from public.user_roles where user_id=auth.uid() and role='admin') then
    if tg_op = 'INSERT' then
      if new.customer_markup_enabled is not null
         or new.customer_markup_mode is not null
         or new.customer_markup_value is not null then
        raise exception 'إعداد رسوم مِرسال على المنتجات من صلاحية مدير النظام فقط';
      end if;
    elsif new.customer_markup_enabled is distinct from old.customer_markup_enabled
       or new.customer_markup_mode is distinct from old.customer_markup_mode
       or new.customer_markup_value is distinct from old.customer_markup_value then
      raise exception 'إعداد رسوم مِرسال على المنتجات من صلاحية مدير النظام فقط';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.mersal_protect_product_markup() from public;
drop trigger if exists mersal_protect_product_markup on public.business_products;
create trigger mersal_protect_product_markup
before insert or update on public.business_products
for each row execute function public.mersal_protect_product_markup();
