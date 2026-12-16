-- MERSAL 006: real merchant product catalog.
create table if not exists public.business_products (
 id uuid primary key default gen_random_uuid(),
 business_id uuid not null references public.business_profiles(user_id) on delete cascade,
 name text not null,
 description text,
 category text,
 price numeric(12,2) not null check(price>0),
 image_path text,
 active boolean not null default true,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index if not exists business_products_business_idx on public.business_products(business_id,active);
alter table public.business_products enable row level security;
drop policy if exists business_products_read on public.business_products;
create policy business_products_read on public.business_products for select to authenticated
using(active or business_id=auth.uid() or public.is_admin());
drop policy if exists business_products_owner_insert on public.business_products;
create policy business_products_owner_insert on public.business_products for insert to authenticated
with check(business_id=auth.uid() and exists(select 1 from public.user_roles where user_id=auth.uid() and role='business'));
drop policy if exists business_products_owner_update on public.business_products;
create policy business_products_owner_update on public.business_products for update to authenticated
using(business_id=auth.uid() or public.is_admin())
with check(business_id=auth.uid() or public.is_admin());
drop policy if exists business_products_owner_delete on public.business_products;
create policy business_products_owner_delete on public.business_products for delete to authenticated
using(business_id=auth.uid() or public.is_admin());
