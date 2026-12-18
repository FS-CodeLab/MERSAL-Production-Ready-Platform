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


-- Close the same employee-overreach path in onboarding, business-category and dispatch RPCs.
create or replace function public.admin_review_professional_application(
  p_application_id uuid,
  p_approved boolean,
  p_reason text default null
)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  a public.professional_applications;
begin
  if not public.has_employee_permission('applications.review') then
    raise exception 'forbidden';
  end if;

  select * into a
  from public.professional_applications
  where id = p_application_id
  for update;

  if not found or a.status <> 'pending' then
    raise exception 'application unavailable';
  end if;

  if not p_approved and nullif(btrim(p_reason), '') is null then
    raise exception 'سبب الرفض مطلوب';
  end if;

  update public.professional_applications
  set status = case when p_approved then 'approved' else 'rejected' end,
      review_reason = case when p_approved then null else btrim(p_reason) end,
      reviewed_by = auth.uid(),
      reviewed_at = now(),
      updated_at = now()
  where id = a.id;

  if p_approved and a.application_type = 'captain' then
    insert into public.user_roles(user_id, role)
    values (a.user_id, 'captain')
    on conflict do nothing;

    insert into public.wallets(owner_id, wallet_type)
    values (a.user_id, 'captain')
    on conflict do nothing;

    insert into public.captain_profiles(user_id, vehicle_type, city, work_zone, application_id)
    values (a.user_id, a.vehicle_type, a.city, a.work_zone, a.id)
    on conflict (user_id) do update
      set vehicle_type = excluded.vehicle_type,
          city = excluded.city,
          work_zone = excluded.work_zone,
          application_id = excluded.application_id,
          approved_at = now();
  elsif p_approved and a.application_type = 'business' then
    insert into public.user_roles(user_id, role)
    values (a.user_id, 'business')
    on conflict do nothing;

    insert into public.wallets(owner_id, wallet_type)
    values (a.user_id, 'business')
    on conflict do nothing;

    insert into public.business_profiles(
      user_id, business_name, business_type, city, address, application_id, business_data
    )
    values (
      a.user_id, a.business_name, a.business_type, a.city, a.address, a.id, a.business_data
    )
    on conflict (user_id) do update
      set business_name = excluded.business_name,
          business_type = excluded.business_type,
          city = excluded.city,
          address = excluded.address,
          application_id = excluded.application_id,
          business_data = excluded.business_data,
          approved_at = now();
  end if;

  insert into public.audit_logs(user_id, action, details)
  values (
    auth.uid(),
    'professional_application_review',
    jsonb_build_object(
      'application_id', a.id,
      'applicant_id', a.user_id,
      'type', a.application_type,
      'approved', p_approved
    )
  );
end;
$function$;

create or replace function public.admin_set_business_category_status(p_id uuid, p_active boolean)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if not public.has_employee_permission('businesses.manage') then
    raise exception 'forbidden';
  end if;

  update public.business_categories
  set active = p_active
  where id = p_id;

  if not found then
    raise exception 'التصنيف غير موجود';
  end if;

  insert into public.audit_logs(user_id, action, details)
  values (
    auth.uid(),
    'business_category_status',
    jsonb_build_object('category_id', p_id, 'active', p_active)
  );
end;
$function$;

create or replace function public.admin_upsert_business_category(
  p_id uuid,
  p_name text,
  p_slug text,
  p_description text default null,
  p_icon text default null,
  p_sort_order integer default 0
)
returns uuid
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_id uuid;
begin
  if not public.has_employee_permission('businesses.manage') then
    raise exception 'forbidden';
  end if;

  if nullif(btrim(p_name), '') is null
     or nullif(btrim(p_slug), '') is null
     or btrim(p_slug) !~ '^[a-z0-9-]{2,60}$' then
    raise exception 'اسم أو رمز التصنيف غير صالح';
  end if;

  if p_id is null then
    insert into public.business_categories(name, slug, description, icon, sort_order, active)
    values (
      btrim(p_name), btrim(p_slug), nullif(btrim(p_description), ''),
      nullif(btrim(p_icon), ''), greatest(0, p_sort_order), true
    )
    returning id into v_id;
  else
    update public.business_categories
    set name = btrim(p_name),
        slug = btrim(p_slug),
        description = nullif(btrim(p_description), ''),
        icon = nullif(btrim(p_icon), ''),
        sort_order = greatest(0, p_sort_order)
    where id = p_id
    returning id into v_id;

    if v_id is null then
      raise exception 'التصنيف غير موجود';
    end if;
  end if;

  insert into public.audit_logs(user_id, action, details)
  values (
    auth.uid(),
    'business_category_upsert',
    jsonb_build_object('category_id', v_id, 'slug', p_slug)
  );

  return v_id;
end;
$function$;

create or replace function public.assign_order_secure(
  p_order_id uuid,
  p_captain_id uuid,
  p_actor_id uuid
)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if auth.uid() is null
     or p_actor_id is distinct from auth.uid()
     or not public.has_employee_permission('orders.assign') then
    raise exception 'forbidden';
  end if;

  if not exists (
    select 1
    from public.user_roles ur
    join public.profiles p on p.id = ur.user_id
    where ur.user_id = p_captain_id
      and ur.role = 'captain'
      and coalesce(p.account_status, 'active') = 'active'
  ) then
    raise exception 'captain unavailable';
  end if;

  update public.orders
  set captain_id = p_captain_id, status = 'assigned'
  where id = p_order_id and status = 'ready' and captain_id is null;

  if not found then
    raise exception 'يجب أن يكون الطلب جاهزًا للاستلام وغير مسند إلى كابتن آخر';
  end if;

  insert into public.order_status_history(order_id, old_status, new_status, changed_by, note)
  values (p_order_id, 'ready', 'assigned', auth.uid(), 'تم إسناد الطلب إلى كابتن');
end;
$function$;

-- Employees must not use the global override in order-state RPCs; ownership transitions remain unchanged.
create or replace function public.update_order_status_secure(
  p_order_id uuid,
  p_new_status text,
  p_note text default null
)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  o public.orders;
  v_allowed boolean := false;
begin
  select * into o
  from public.orders
  where id = p_order_id
  for update;

  if not found then
    raise exception 'not found';
  end if;

  if p_new_status not in ('accepted', 'preparing', 'ready', 'rejected', 'picked_up', 'on_the_way', 'delivered') then
    raise exception 'invalid status';
  end if;

  if p_new_status = 'delivered'
     and o.payment_method = 'cash_on_delivery'
     and coalesce(p_note, '') <> 'cash_collected_confirmed' then
    raise exception 'يجب تأكيد استلام المبلغ النقدي كاملاً قبل إغلاق الطلب';
  end if;

  if exists (
    select 1 from public.user_roles
    where user_id = auth.uid() and role = 'admin'
  ) then
    v_allowed := true;
  elsif o.business_id = auth.uid() then
    v_allowed := (o.status = 'pending' and p_new_status in ('accepted', 'rejected'))
      or (o.status = 'accepted' and p_new_status = 'preparing')
      or (o.status = 'preparing' and p_new_status = 'ready');
  elsif o.captain_id = auth.uid() then
    v_allowed := (o.status = 'assigned' and p_new_status = 'picked_up')
      or (o.status = 'picked_up' and p_new_status = 'on_the_way')
      or (o.status = 'on_the_way' and p_new_status = 'delivered');
  end if;

  if not v_allowed then
    raise exception 'انتقال حالة الطلب غير مسموح من الحالة الحالية';
  end if;

  update public.orders
  set status = p_new_status,
      accepted_at = case when p_new_status = 'accepted' then coalesce(accepted_at, now()) else accepted_at end,
      picked_up_at = case when p_new_status = 'picked_up' then coalesce(picked_up_at, now()) else picked_up_at end,
      delivered_at = case when p_new_status = 'delivered' then coalesce(delivered_at, now()) else delivered_at end
  where id = p_order_id;

  insert into public.order_status_history(order_id, old_status, new_status, changed_by, note)
  values (
    p_order_id, o.status, p_new_status, auth.uid(),
    case when p_new_status = 'delivered' and o.payment_method = 'cash_on_delivery'
      then 'أكد الكابتن استلام المبلغ النقدي كاملاً' else p_note end
  );
end;
$function$;
