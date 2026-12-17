-- MERSAL SAFE DATABASE AUDIT
-- READ ONLY: this file contains SELECT statements only.
-- Run in Supabase SQL Editor against the EXISTING production project.
-- Do NOT run any migration until the output has been reviewed.

-- 1) Existing application tables and exact column definitions.
select
  c.table_schema, c.table_name, c.ordinal_position, c.column_name,
  c.data_type, c.udt_name, c.is_nullable, c.column_default,
  c.character_maximum_length, c.numeric_precision, c.numeric_scale
from information_schema.columns c
where c.table_schema in ('public')
order by c.table_name, c.ordinal_position;

-- 2) Primary keys, foreign keys, unique constraints, and checks.
select
  n.nspname as schema_name, t.relname as table_name,
  con.conname as constraint_name,
  case con.contype when 'p' then 'PRIMARY KEY'
                   when 'f' then 'FOREIGN KEY'
                   when 'u' then 'UNIQUE'
                   when 'c' then 'CHECK'
                   when 'x' then 'EXCLUSION' else con.contype::text end as constraint_type,
  pg_get_constraintdef(con.oid, true) as definition
from pg_constraint con
join pg_class t on t.oid = con.conrelid
join pg_namespace n on n.oid = t.relnamespace
where n.nspname = 'public'
order by t.relname, con.contype, con.conname;

-- 3) RLS status for every public table.
select
  n.nspname as schema_name, c.relname as table_name,
  c.relrowsecurity as rls_enabled,
  c.relforcerowsecurity as force_rls,
  coalesce(s.n_live_tup, 0) as estimated_live_rows
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
left join pg_stat_user_tables s on s.relid = c.oid
where n.nspname = 'public' and c.relkind = 'r'
order by c.relname;

-- 4) All current RLS policies.
select schemaname, tablename, policyname, permissive, roles,
       cmd, qual, with_check
from pg_policies
where schemaname = 'public'
order by tablename, policyname;

-- 5) All non-internal triggers, including auth.users triggers.
select
  event_object_schema, event_object_table, trigger_name,
  event_manipulation, action_timing, action_orientation,
  action_statement
from information_schema.triggers
where event_object_schema in ('public', 'auth', 'storage')
order by event_object_schema, event_object_table, trigger_name;

-- 6) Public functions: signatures, security mode, grants, and source.
select
  n.nspname as schema_name,
  p.proname as function_name,
  pg_get_function_identity_arguments(p.oid) as identity_arguments,
  pg_get_function_result(p.oid) as result_type,
  p.prosecdef as security_definer,
  p.provolatile as volatility,
  p.proconfig as function_settings,
  pg_get_functiondef(p.oid) as definition
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname in ('public')
order by p.proname, identity_arguments;

-- 7) Function execute grants for public functions.
select
  n.nspname as schema_name, p.proname as function_name,
  pg_get_function_identity_arguments(p.oid) as identity_arguments,
  coalesce(grantee.rolname, 'PUBLIC') as grantee,
  privilege_type
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
cross join lateral aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
left join pg_roles grantee on grantee.oid = a.grantee
where n.nspname = 'public' and a.privilege_type = 'EXECUTE'
order by p.proname, identity_arguments, grantee;

-- 8) Enum types and values.
select n.nspname as schema_name, t.typname as enum_name,
       e.enumsortorder, e.enumlabel
from pg_type t
join pg_namespace n on n.oid = t.typnamespace
join pg_enum e on e.enumtypid = t.oid
where n.nspname = 'public'
order by t.typname, e.enumsortorder;

-- 9) Indexes on public tables.
select schemaname, tablename, indexname, indexdef
from pg_indexes
where schemaname = 'public'
order by tablename, indexname;

-- 10) Migration ledger presence. If this returns a relation name,
-- inspect that table separately; this query itself is safe if absent.
select to_regclass('supabase_migrations.schema_migrations') as supabase_migration_ledger;

-- 11) Existing storage buckets (metadata only).
select id, name, public, created_at, updated_at
from storage.buckets
order by id;

-- 12) Current database extensions.
select extname, extversion, n.nspname as schema_name
from pg_extension e
join pg_namespace n on n.oid = e.extnamespace
order by extname;
