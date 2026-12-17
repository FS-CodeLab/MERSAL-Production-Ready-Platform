-- MERSAL 008: operational switches and hierarchical service coverage.
-- Additive and non-destructive: existing users, orders, wallets, transactions and zones remain intact.

create table if not exists public.platform_settings (
  setting_key text primary key,
  setting_value jsonb not null,
  description text not null default '',
  updated_by uuid references auth.users(id),
  updated_at timestamptz not null default now()
);

insert into public.platform_settings(setting_key,setting_value,description) values
 ('cash_on_delivery_enabled','true'::jsonb,'السماح بالدفع النقدي عند الاستلام'),
 ('wallet_payments_enabled','true'::jsonb,'السماح بالدفع من محفظة العميل'),
 ('manual_topups_enabled','true'::jsonb,'السماح بطلبات شحن المحافظ اليدوية'),
 ('online_payments_enabled','false'::jsonb,'السماح بالدفع الإلكتروني عبر مزود معتمد'),
 ('platform_orders_enabled','true'::jsonb,'استقبال طلبات جديدة على مستوى المنصة'),
 ('maintenance_mode','false'::jsonb,'إيقاف استقبال العمليات الجديدة للصيانة'),
 ('default_currency','"ILS"'::jsonb,'عملة التشغيل الافتراضية'),
 ('company_commission_percent','3'::jsonb,'نسبة عمولة الشركة الافتراضية')
on conflict(setting_key) do nothing;

alter table public.platform_settings enable row level security;
drop policy if exists platform_settings_admin_read on public.platform_settings;
create policy platform_settings_admin_read on public.platform_settings
 for select to authenticated using (public.is_admin());

alter table public.delivery_zones
 add column if not exists parent_id uuid references public.delivery_zones(id) on delete restrict,
 add column if not exists zone_level text not null default 'area',
 add column if not exists accepting_orders boolean not null default true,
 add column if not exists service_paused boolean not null default false,
 add column if not exists pause_reason text,
 add column if not exists sort_order integer not null default 0,
 add column if not exists updated_at timestamptz not null default now();

alter table public.delivery_zones drop constraint if exists delivery_zones_zone_level_check;
alter table public.delivery_zones add constraint delivery_zones_zone_level_check
 check(zone_level in ('city','area','neighborhood','street'));

create index if not exists delivery_zones_parent_idx on public.delivery_zones(parent_id);
create index if not exists delivery_zones_operational_idx on public.delivery_zones(active,accepting_orders,service_paused);

create or replace function public.mersal_zone_is_open(p_zone_id uuid)
returns boolean language sql stable security definer set search_path=public as $$
 with recursive chain as (
   select id,parent_id,active,accepting_orders,service_paused from public.delivery_zones where id=p_zone_id
   union all
   select z.id,z.parent_id,z.active,z.accepting_orders,z.service_paused
   from public.delivery_zones z join chain c on c.parent_id=z.id
 )
 select coalesce(bool_and(active and accepting_orders and not service_paused),false) from chain
$$;

revoke all on function public.mersal_zone_is_open(uuid) from public;
grant execute on function public.mersal_zone_is_open(uuid) to authenticated,service_role;

comment on table public.platform_settings is 'Operational switches for Mersal. Mutations must go through authenticated admin Edge Function.';
comment on column public.delivery_zones.parent_id is 'Optional parent city/area/neighborhood for hierarchical service coverage.';
comment on column public.delivery_zones.accepting_orders is 'When false, new orders are blocked for this zone and descendants.';
comment on column public.delivery_zones.service_paused is 'Emergency/temporary pause without deleting zone history.';

-- Business-level service controls (pause a store without disabling its account or deleting history).
alter table public.business_profiles
 add column if not exists accepting_orders boolean not null default true,
 add column if not exists service_paused boolean not null default false,
 add column if not exists pause_reason text,
 add column if not exists updated_at timestamptz not null default now();

create index if not exists business_profiles_operational_idx
 on public.business_profiles(accepting_orders,service_paused);
