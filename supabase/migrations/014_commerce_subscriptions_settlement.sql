
-- MERSAL 014: commerce, subscriptions, settlement, payment audit, documents and notifications.
-- Additive only: does not drop or rewrite existing business data.

create table if not exists public.business_categories (
 id uuid primary key default gen_random_uuid(),
 name text not null unique,
 slug text not null unique,
 description text,
 icon text,
 sort_order integer not null default 0,
 active boolean not null default true,
 created_at timestamptz not null default now()
);

create table if not exists public.product_categories (
 id uuid primary key default gen_random_uuid(),
 business_id uuid not null references public.business_profiles(user_id) on delete cascade,
 name text not null,
 sort_order integer not null default 0,
 active boolean not null default true,
 created_at timestamptz not null default now(),
 unique(business_id,name),
 unique(id,business_id)
);

create table if not exists public.product_variants (
 id uuid primary key default gen_random_uuid(),
 product_id uuid not null references public.business_products(id) on delete cascade,
 variant_name text not null,
 sku text,
 price_delta numeric(12,2) not null default 0 check(price_delta>=0),
 stock_quantity integer check(stock_quantity is null or stock_quantity>=0),
 active boolean not null default true,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(product_id,variant_name),
 unique(sku)
);

create table if not exists public.product_images (
 id uuid primary key default gen_random_uuid(),
 product_id uuid not null references public.business_products(id) on delete cascade,
 storage_path text not null unique,
 alt_text text,
 sort_order integer not null default 0,
 is_primary boolean not null default false,
 created_at timestamptz not null default now()
);

create table if not exists public.inventory_movements (
 id uuid primary key default gen_random_uuid(),
 product_id uuid not null references public.business_products(id) on delete restrict,
 variant_id uuid references public.product_variants(id) on delete restrict,
 quantity_delta integer not null check(quantity_delta<>0),
 movement_type text not null check(movement_type in ('opening','purchase','sale','return','damage','correction','reservation','release')),
 reference_type text,
 reference_id uuid,
 reason text,
 actor_user_id uuid references public.profiles(id) on delete set null,
 created_at timestamptz not null default now()
);

create table if not exists public.cart_sessions (
 id uuid primary key default gen_random_uuid(),
 citizen_id uuid not null references public.profiles(id) on delete cascade,
 business_id uuid not null references public.business_profiles(user_id) on delete cascade,
 status text not null default 'active' check(status in ('active','converted','abandoned')),
 currency text not null default 'ILS',
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(citizen_id,business_id,status)
);

create table if not exists public.cart_items (
 id uuid primary key default gen_random_uuid(),
 cart_id uuid not null references public.cart_sessions(id) on delete cascade,
 product_id uuid not null references public.business_products(id) on delete restrict,
 variant_id uuid references public.product_variants(id) on delete set null,
 quantity integer not null check(quantity>0),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(cart_id,product_id,variant_id)
);

create table if not exists public.order_items (
 id uuid primary key default gen_random_uuid(),
 order_id uuid not null references public.orders(id) on delete restrict,
 product_id uuid references public.business_products(id) on delete set null,
 variant_id uuid references public.product_variants(id) on delete set null,
 product_name_snapshot text not null,
 variant_name_snapshot text,
 sku_snapshot text,
 quantity integer not null check(quantity>0),
 merchant_unit_price numeric(12,2) not null check(merchant_unit_price>=0),
 customer_markup_unit numeric(12,2) not null default 0 check(customer_markup_unit>=0),
 customer_unit_price numeric(12,2) not null check(customer_unit_price>=0),
 line_total numeric(14,2) not null check(line_total>=0),
 merchant_line_total numeric(14,2) not null check(merchant_line_total>=0),
 created_at timestamptz not null default now()
);

create table if not exists public.coupons (
 id uuid primary key default gen_random_uuid(),
 code text not null unique,
 title text not null,
 description text,
 discount_type text not null check(discount_type in ('fixed','percent','free_delivery')),
 discount_value numeric(12,2) not null default 0 check(discount_value>=0),
 max_discount numeric(12,2),
 minimum_order numeric(12,2) not null default 0,
 total_usage_limit integer,
 per_user_limit integer not null default 1,
 usage_count integer not null default 0,
 starts_at timestamptz,
 ends_at timestamptz,
 active boolean not null default true,
 created_by uuid references public.profiles(id) on delete set null,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 check(discount_type<>'percent' or discount_value<=100),
 check(max_discount is null or max_discount>=0),
 check(total_usage_limit is null or total_usage_limit>=0),
 check(per_user_limit>0)
);

create table if not exists public.coupon_redemptions (
 id uuid primary key default gen_random_uuid(),
 coupon_id uuid not null references public.coupons(id) on delete restrict,
 user_id uuid not null references public.profiles(id) on delete restrict,
 order_id uuid not null unique references public.orders(id) on delete restrict,
 discount_amount numeric(12,2) not null check(discount_amount>=0),
 created_at timestamptz not null default now()
);

create table if not exists public.subscription_plans (
 id uuid primary key default gen_random_uuid(),
 code text not null unique,
 name text not null,
 description text,
 billing_period text not null check(billing_period in ('monthly','quarterly','yearly','one_time')),
 price numeric(12,2) not null check(price>=0),
 currency text not null default 'ILS',
 trial_days integer not null default 0 check(trial_days>=0),
 features jsonb not null default '{}'::jsonb,
 active boolean not null default true,
 sort_order integer not null default 0,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);

create table if not exists public.subscriptions (
 id uuid primary key default gen_random_uuid(),
 subscriber_user_id uuid not null references public.profiles(id) on delete restrict,
 plan_id uuid not null references public.subscription_plans(id) on delete restrict,
 status text not null default 'pending' check(status in ('pending','trialing','active','past_due','cancelled','expired','suspended')),
 starts_at timestamptz,
 current_period_start timestamptz,
 current_period_end timestamptz,
 cancel_at_period_end boolean not null default false,
 cancelled_at timestamptz,
 payment_method text,
 metadata jsonb not null default '{}'::jsonb,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);

create table if not exists public.subscription_payments (
 id uuid primary key default gen_random_uuid(),
 subscription_id uuid not null references public.subscriptions(id) on delete restrict,
 user_id uuid not null references public.profiles(id) on delete restrict,
 amount numeric(12,2) not null check(amount>=0),
 currency text not null default 'ILS',
 status text not null check(status in ('pending','paid','failed','refunded')),
 provider_code text,
 provider_reference text,
 period_start timestamptz,
 period_end timestamptz,
 paid_at timestamptz,
 created_at timestamptz not null default now(),
 unique(provider_code,provider_reference)
);

create table if not exists public.fee_rules (
 id uuid primary key default gen_random_uuid(),
 code text not null unique,
 title text not null,
 applies_to text not null check(applies_to in ('order','delivery','wallet_topup','wallet_transfer','withdrawal','subscription','merchant_markup')),
 calculation text not null check(calculation in ('fixed','percent')),
 value numeric(12,4) not null check(value>=0),
 minimum_amount numeric(12,2),
 maximum_amount numeric(12,2),
 currency text not null default 'ILS',
 payer text not null check(payer in ('citizen','captain','business','platform','split')),
 active boolean not null default true,
 valid_from timestamptz,
 valid_until timestamptz,
 created_by uuid references public.profiles(id) on delete set null,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 check(maximum_amount is null or minimum_amount is null or maximum_amount>=minimum_amount)
);

create table if not exists public.order_settlements (
 id uuid primary key default gen_random_uuid(),
 order_id uuid not null unique references public.orders(id) on delete restrict,
 currency text not null default 'ILS',
 gross_amount numeric(14,2) not null default 0 check(gross_amount>=0),
 merchant_due numeric(14,2) not null default 0 check(merchant_due>=0),
 captain_due numeric(14,2) not null default 0 check(captain_due>=0),
 company_revenue numeric(14,2) not null default 0 check(company_revenue>=0),
 coupon_cost numeric(14,2) not null default 0 check(coupon_cost>=0),
 status text not null default 'pending' check(status in ('pending','posted','reversed','disputed')),
 posted_at timestamptz,
 reversed_at timestamptz,
 created_at timestamptz not null default now(),
 check(round(merchant_due+captain_due+company_revenue,2)<=round(gross_amount,2) or status='disputed')
);

create table if not exists public.settlement_lines (
 id uuid primary key default gen_random_uuid(),
 settlement_id uuid not null references public.order_settlements(id) on delete restrict,
 beneficiary_user_id uuid references public.profiles(id) on delete restrict,
 beneficiary_type text not null check(beneficiary_type in ('business','captain','company','coupon_sponsor','other')),
 amount numeric(14,2) not null check(amount>=0),
 currency text not null default 'ILS',
 wallet_transaction_id uuid references public.wallet_transactions(id) on delete restrict,
 journal_entry_id uuid references public.journal_entries(id) on delete restrict,
 created_at timestamptz not null default now()
);

create table if not exists public.payment_transactions (
 id uuid primary key default gen_random_uuid(),
 user_id uuid references public.profiles(id) on delete set null,
 order_id uuid references public.orders(id) on delete restrict,
 provider_code text not null,
 transaction_type text not null check(transaction_type in ('collection','payout','refund','verification')),
 amount numeric(14,2) not null check(amount>0),
 currency text not null default 'ILS',
 status text not null default 'created' check(status in ('created','pending','succeeded','failed','cancelled','reversed')),
 merchant_reference text not null unique,
 provider_reference text,
 idempotency_key text not null unique,
 request_payload jsonb not null default '{}'::jsonb,
 response_payload jsonb not null default '{}'::jsonb,
 failure_code text,
 failure_message text,
 initiated_at timestamptz not null default now(),
 completed_at timestamptz,
 created_at timestamptz not null default now(),
 unique(provider_code,provider_reference)
);

create table if not exists public.provider_webhook_events (
 id uuid primary key default gen_random_uuid(),
 provider_code text not null,
 provider_event_id text not null,
 event_type text not null,
 signature_valid boolean not null default false,
 processing_status text not null default 'received' check(processing_status in ('received','verified','processed','ignored','failed')),
 payload jsonb not null default '{}'::jsonb,
 received_at timestamptz not null default now(),
 processed_at timestamptz,
 error_message text,
 unique(provider_code,provider_event_id)
);

create table if not exists public.user_documents (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references public.profiles(id) on delete cascade,
 document_type text not null,
 storage_path text not null unique,
 original_file_name text,
 mime_type text,
 file_size_bytes bigint check(file_size_bytes is null or file_size_bytes>=0),
 status text not null default 'pending' check(status in ('pending','approved','rejected','expired')),
 review_reason text,
 reviewed_by uuid references public.profiles(id) on delete set null,
 reviewed_at timestamptz,
 expires_at timestamptz,
 created_at timestamptz not null default now()
);

create table if not exists public.document_review_events (
 id uuid primary key default gen_random_uuid(),
 document_id uuid not null references public.user_documents(id) on delete restrict,
 actor_user_id uuid references public.profiles(id) on delete set null,
 old_status text,
 new_status text not null,
 reason text,
 created_at timestamptz not null default now()
);

create table if not exists public.notification_outbox (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references public.profiles(id) on delete cascade,
 channel text not null check(channel in ('in_app','push','email','sms')),
 template_key text not null,
 payload jsonb not null default '{}'::jsonb,
 status text not null default 'queued' check(status in ('queued','processing','sent','failed','cancelled')),
 attempts integer not null default 0 check(attempts>=0),
 scheduled_at timestamptz not null default now(),
 sent_at timestamptz,
 last_error text,
 created_at timestamptz not null default now()
);

create table if not exists public.idempotency_records (
 id uuid primary key default gen_random_uuid(),
 user_id uuid references public.profiles(id) on delete cascade,
 scope text not null,
 idempotency_key text not null,
 request_hash text not null,
 response_body jsonb,
 status text not null default 'processing' check(status in ('processing','completed','failed')),
 created_at timestamptz not null default now(),
 expires_at timestamptz,
 unique(scope,idempotency_key)
);

-- Extend order header with immutable checkout/settlement snapshot fields.
alter table public.orders
 add column if not exists order_number text,
 add column if not exists currency text not null default 'ILS',
 add column if not exists payment_method text,
 add column if not exists payment_status text not null default 'unpaid',
 add column if not exists discount_total numeric(14,2) not null default 0,
 add column if not exists platform_fee_total numeric(14,2) not null default 0,
 add column if not exists merchant_due numeric(14,2) not null default 0,
 add column if not exists captain_due numeric(14,2) not null default 0,
 add column if not exists idempotency_key text,
 add column if not exists cancel_reason text,
 add column if not exists accepted_at timestamptz,
 add column if not exists picked_up_at timestamptz,
 add column if not exists updated_at timestamptz not null default now();

create unique index if not exists orders_order_number_uq on public.orders(order_number) where order_number is not null;
create unique index if not exists orders_idempotency_key_uq on public.orders(idempotency_key) where idempotency_key is not null;
create index if not exists order_items_order_idx on public.order_items(order_id);
create index if not exists inventory_movements_product_date_idx on public.inventory_movements(product_id,created_at desc);
create index if not exists coupons_active_dates_idx on public.coupons(active,starts_at,ends_at);
create index if not exists subscriptions_user_status_idx on public.subscriptions(subscriber_user_id,status);
create index if not exists payment_transactions_user_date_idx on public.payment_transactions(user_id,created_at desc);
create index if not exists provider_events_status_date_idx on public.provider_webhook_events(processing_status,received_at);
create index if not exists user_documents_user_status_idx on public.user_documents(user_id,status);
create index if not exists notification_outbox_queue_idx on public.notification_outbox(status,scheduled_at);
create index if not exists settlement_lines_beneficiary_idx on public.settlement_lines(beneficiary_user_id,created_at desc);

-- RLS everywhere. Financial/provider writes are reserved for trusted server-side functions.
do $$
declare t text;
begin
 foreach t in array array[
 'business_categories','product_categories','product_variants','product_images','inventory_movements',
 'cart_sessions','cart_items','order_items','coupons','coupon_redemptions','subscription_plans',
 'subscriptions','subscription_payments','fee_rules','order_settlements','settlement_lines',
 'payment_transactions','provider_webhook_events','user_documents','document_review_events',
 'notification_outbox','idempotency_records'
 ] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from anon,authenticated',t);
 end loop;
end $$;

grant select on public.business_categories,public.product_categories,public.product_variants,public.product_images,
 public.coupons,public.subscription_plans to anon,authenticated;
grant select,insert,update,delete on public.product_categories,public.product_variants,public.product_images,
 public.cart_sessions,public.cart_items to authenticated;
grant select on public.inventory_movements,public.order_items,public.coupon_redemptions,
 public.subscriptions,public.subscription_payments,public.order_settlements,public.settlement_lines,
 public.payment_transactions,public.user_documents,public.document_review_events,
 public.notification_outbox,public.idempotency_records to authenticated;
grant select on public.fee_rules,public.provider_webhook_events to authenticated;

drop policy if exists business_categories_public_read on public.business_categories;
create policy business_categories_public_read on public.business_categories for select to anon,authenticated using(active or (select public.is_admin()));
drop policy if exists product_categories_public_read on public.product_categories;
create policy product_categories_public_read on public.product_categories for select to anon,authenticated
 using(active or business_id=(select auth.uid()) or (select public.is_admin()));
drop policy if exists product_categories_owner_write on public.product_categories;
create policy product_categories_owner_write on public.product_categories for all to authenticated
 using(business_id=(select auth.uid()) or (select public.is_admin()))
 with check(business_id=(select auth.uid()) or (select public.is_admin()));
drop policy if exists product_variants_public_read on public.product_variants;
create policy product_variants_public_read on public.product_variants for select to anon,authenticated
 using(active and exists(select 1 from public.business_products p where p.id=product_id and p.active=true)
 or exists(select 1 from public.business_products p where p.id=product_id and p.business_id=(select auth.uid()))
 or (select public.is_admin()));
drop policy if exists product_variants_owner_write on public.product_variants;
create policy product_variants_owner_write on public.product_variants for all to authenticated
 using(exists(select 1 from public.business_products p where p.id=product_id and p.business_id=(select auth.uid())) or (select public.is_admin()))
 with check(exists(select 1 from public.business_products p where p.id=product_id and p.business_id=(select auth.uid())) or (select public.is_admin()));
drop policy if exists product_images_public_read on public.product_images;
create policy product_images_public_read on public.product_images for select to anon,authenticated
 using(exists(select 1 from public.business_products p where p.id=product_id and p.active=true)
 or exists(select 1 from public.business_products p where p.id=product_id and p.business_id=(select auth.uid()))
 or (select public.is_admin()));
drop policy if exists product_images_owner_write on public.product_images;
create policy product_images_owner_write on public.product_images for all to authenticated
 using(exists(select 1 from public.business_products p where p.id=product_id and p.business_id=(select auth.uid())) or (select public.is_admin()))
 with check(exists(select 1 from public.business_products p where p.id=product_id and p.business_id=(select auth.uid())) or (select public.is_admin()));
drop policy if exists inventory_movements_owner_read on public.inventory_movements;
create policy inventory_movements_owner_read on public.inventory_movements for select to authenticated
 using(exists(select 1 from public.business_products p where p.id=product_id and p.business_id=(select auth.uid())) or (select public.is_admin()));

drop policy if exists cart_sessions_owner_all on public.cart_sessions;
create policy cart_sessions_owner_all on public.cart_sessions for all to authenticated
 using(citizen_id=(select auth.uid()) or (select public.is_admin()))
 with check(citizen_id=(select auth.uid()) or (select public.is_admin()));
drop policy if exists cart_items_owner_all on public.cart_items;
create policy cart_items_owner_all on public.cart_items for all to authenticated
 using(exists(select 1 from public.cart_sessions c where c.id=cart_id and c.citizen_id=(select auth.uid())) or (select public.is_admin()))
 with check(exists(select 1 from public.cart_sessions c where c.id=cart_id and c.citizen_id=(select auth.uid())) or (select public.is_admin()));
drop policy if exists order_items_participant_read on public.order_items;
create policy order_items_participant_read on public.order_items for select to authenticated
 using(exists(select 1 from public.orders o where o.id=order_id and
 (o.citizen_id=(select auth.uid()) or o.business_id=(select auth.uid()) or o.captain_id=(select auth.uid()) or (select public.is_admin()))));

drop policy if exists coupons_public_read on public.coupons;
create policy coupons_public_read on public.coupons for select to anon,authenticated
 using(active and (starts_at is null or starts_at<=now()) and (ends_at is null or ends_at>now()) or (select public.is_admin()));
drop policy if exists coupon_redemptions_owner_read on public.coupon_redemptions;
create policy coupon_redemptions_owner_read on public.coupon_redemptions for select to authenticated
 using(user_id=(select auth.uid()) or (select public.is_admin()));

drop policy if exists subscription_plans_public_read on public.subscription_plans;
create policy subscription_plans_public_read on public.subscription_plans for select to anon,authenticated using(active or (select public.is_admin()));
drop policy if exists subscriptions_owner_read on public.subscriptions;
create policy subscriptions_owner_read on public.subscriptions for select to authenticated
 using(subscriber_user_id=(select auth.uid()) or (select public.is_admin()));
drop policy if exists subscription_payments_owner_read on public.subscription_payments;
create policy subscription_payments_owner_read on public.subscription_payments for select to authenticated
 using(user_id=(select auth.uid()) or (select public.is_admin()));

drop policy if exists fee_rules_admin_read on public.fee_rules;
create policy fee_rules_admin_read on public.fee_rules for select to authenticated using((select public.is_admin()));
drop policy if exists order_settlements_admin_read on public.order_settlements;
create policy order_settlements_admin_read on public.order_settlements for select to authenticated using((select public.is_admin()));
drop policy if exists settlement_lines_beneficiary_read on public.settlement_lines;
create policy settlement_lines_beneficiary_read on public.settlement_lines for select to authenticated
 using(beneficiary_user_id=(select auth.uid()) or (select public.is_admin()));
drop policy if exists payment_transactions_owner_read on public.payment_transactions;
create policy payment_transactions_owner_read on public.payment_transactions for select to authenticated
 using(user_id=(select auth.uid()) or (select public.is_admin()));
drop policy if exists provider_webhook_events_admin_read on public.provider_webhook_events;
create policy provider_webhook_events_admin_read on public.provider_webhook_events for select to authenticated using((select public.is_admin()));

drop policy if exists user_documents_owner_read on public.user_documents;
create policy user_documents_owner_read on public.user_documents for select to authenticated
 using(user_id=(select auth.uid()) or (select public.is_admin()));
drop policy if exists document_review_events_owner_read on public.document_review_events;
create policy document_review_events_owner_read on public.document_review_events for select to authenticated
 using(exists(select 1 from public.user_documents d where d.id=document_id and (d.user_id=(select auth.uid()) or (select public.is_admin()))));
drop policy if exists notification_outbox_owner_read on public.notification_outbox;
create policy notification_outbox_owner_read on public.notification_outbox for select to authenticated
 using(user_id=(select auth.uid()) or (select public.is_admin()));
drop policy if exists idempotency_records_owner_read on public.idempotency_records;
create policy idempotency_records_owner_read on public.idempotency_records for select to authenticated
 using(user_id=(select auth.uid()) or (select public.is_admin()));

-- Public clients may not directly write order/payment/accounting records.
revoke insert,update,delete on public.orders,public.order_items,public.wallets,public.wallet_transactions,
 public.wallet_transfers,public.topup_requests,public.withdrawal_requests,public.order_settlements,
 public.settlement_lines,public.payment_transactions,public.provider_webhook_events,
 public.subscription_payments,public.coupon_redemptions,public.inventory_movements,
 public.user_documents,public.document_review_events,public.notification_outbox,public.idempotency_records
from anon,authenticated;


-- Correct cart uniqueness: allow unlimited historical carts, one active cart per user/store.
alter table public.cart_sessions drop constraint if exists cart_sessions_citizen_id_business_id_status_key;
create unique index if not exists cart_sessions_one_active_per_store
on public.cart_sessions(citizen_id,business_id) where status='active';
create unique index if not exists cart_items_one_variant_or_base
on public.cart_items(cart_id,product_id,variant_id) nulls not distinct;
create unique index if not exists subscriptions_one_current_per_user
on public.subscriptions(subscriber_user_id) where status in ('pending','trialing','active','past_due');

alter table public.orders add constraint orders_payment_status_check
check(payment_status in ('unpaid','pending','paid','failed','refunded','partially_refunded')) not valid;
alter table public.orders validate constraint orders_payment_status_check;
alter table public.orders add constraint orders_currency_check
check(currency in ('ILS','USD','JOD')) not valid;
alter table public.orders validate constraint orders_currency_check;
alter table public.fee_rules add constraint fee_rules_percent_limit_check
check(calculation<>'percent' or value<=100) not valid;
alter table public.fee_rules validate constraint fee_rules_percent_limit_check;

-- Provider credentials must never be exposed through the client Data API.
create or replace view public.payment_provider_status with (security_invoker=false) as
select id,provider_code,display_name,mode,enabled,adapter_status,last_test_at,last_test_status,updated_at
from public.payment_provider_configs where public.is_admin();
revoke all on public.payment_provider_configs from anon,authenticated;
grant select on public.payment_provider_status to authenticated;


-- Cover foreign keys for efficient joins and deletes.
create index if not exists cart_items_product_fk_idx on public.cart_items(product_id);
create index if not exists cart_items_variant_fk_idx on public.cart_items(variant_id);
create index if not exists cart_sessions_business_fk_idx on public.cart_sessions(business_id);
create index if not exists coupon_redemptions_coupon_fk_idx on public.coupon_redemptions(coupon_id);
create index if not exists coupon_redemptions_user_fk_idx on public.coupon_redemptions(user_id);
create index if not exists coupons_created_by_fk_idx on public.coupons(created_by);
create index if not exists document_review_events_actor_fk_idx on public.document_review_events(actor_user_id);
create index if not exists document_review_events_document_fk_idx on public.document_review_events(document_id);
create index if not exists fee_rules_created_by_fk_idx on public.fee_rules(created_by);
create index if not exists idempotency_records_user_fk_idx on public.idempotency_records(user_id);
create index if not exists inventory_movements_actor_fk_idx on public.inventory_movements(actor_user_id);
create index if not exists inventory_movements_variant_fk_idx on public.inventory_movements(variant_id);
create index if not exists notification_outbox_user_fk_idx on public.notification_outbox(user_id);
create index if not exists order_items_product_fk_idx on public.order_items(product_id);
create index if not exists order_items_variant_fk_idx on public.order_items(variant_id);
create index if not exists payment_transactions_order_fk_idx on public.payment_transactions(order_id);
create index if not exists product_images_product_fk_idx on public.product_images(product_id);
create index if not exists settlement_lines_journal_fk_idx on public.settlement_lines(journal_entry_id);
create index if not exists settlement_lines_settlement_fk_idx on public.settlement_lines(settlement_id);
create index if not exists settlement_lines_wallet_tx_fk_idx on public.settlement_lines(wallet_transaction_id);
create index if not exists subscription_payments_subscription_fk_idx on public.subscription_payments(subscription_id);
create index if not exists subscription_payments_user_fk_idx on public.subscription_payments(user_id);
create index if not exists subscriptions_plan_fk_idx on public.subscriptions(plan_id);
create index if not exists user_documents_reviewed_by_fk_idx on public.user_documents(reviewed_by);

-- Split catalog read and write policies to avoid overlapping permissive SELECT policies.
drop policy if exists product_categories_owner_write on public.product_categories;
create policy product_categories_owner_insert on public.product_categories for insert to authenticated
with check(business_id=(select auth.uid()) or (select public.is_admin()));
create policy product_categories_owner_update on public.product_categories for update to authenticated
using(business_id=(select auth.uid()) or (select public.is_admin()))
with check(business_id=(select auth.uid()) or (select public.is_admin()));
create policy product_categories_owner_delete on public.product_categories for delete to authenticated
using(business_id=(select auth.uid()) or (select public.is_admin()));
drop policy if exists product_variants_owner_write on public.product_variants;
create policy product_variants_owner_insert on public.product_variants for insert to authenticated
with check(exists(select 1 from public.business_products p where p.id=product_id and p.business_id=(select auth.uid())) or (select public.is_admin()));
create policy product_variants_owner_update on public.product_variants for update to authenticated
using(exists(select 1 from public.business_products p where p.id=product_id and p.business_id=(select auth.uid())) or (select public.is_admin()))
with check(exists(select 1 from public.business_products p where p.id=product_id and p.business_id=(select auth.uid())) or (select public.is_admin()));
create policy product_variants_owner_delete on public.product_variants for delete to authenticated
using(exists(select 1 from public.business_products p where p.id=product_id and p.business_id=(select auth.uid())) or (select public.is_admin()));
drop policy if exists product_images_owner_write on public.product_images;
create policy product_images_owner_insert on public.product_images for insert to authenticated
with check(exists(select 1 from public.business_products p where p.id=product_id and p.business_id=(select auth.uid())) or (select public.is_admin()));
create policy product_images_owner_update on public.product_images for update to authenticated
using(exists(select 1 from public.business_products p where p.id=product_id and p.business_id=(select auth.uid())) or (select public.is_admin()))
with check(exists(select 1 from public.business_products p where p.id=product_id and p.business_id=(select auth.uid())) or (select public.is_admin()));
create policy product_images_owner_delete on public.product_images for delete to authenticated
using(exists(select 1 from public.business_products p where p.id=product_id and p.business_id=(select auth.uid())) or (select public.is_admin()));


revoke select on public.payment_provider_configs from authenticated;
grant select (
 id,provider_code,display_name,mode,endpoint_url,merchant_id,public_key,
 enabled,adapter_status,last_test_at,last_test_status,created_at,updated_at
) on public.payment_provider_configs to authenticated;
