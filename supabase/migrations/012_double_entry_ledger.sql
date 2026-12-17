-- MERSAL 012: immutable double-entry ledger foundation.
-- Journals are generated automatically from wallet and company treasury transactions.
create table if not exists public.ledger_accounts (
 id uuid primary key default gen_random_uuid(),
 account_code text not null unique,
 account_name text not null,
 account_type text not null check(account_type in ('asset','liability','equity','revenue','expense','clearing')),
 currency text not null default 'ILS',
 wallet_id uuid unique references public.wallets(id),
 platform_account_id uuid unique references public.platform_accounts(id),
 active boolean not null default true,
 created_at timestamptz not null default now(),
 check (not (wallet_id is not null and platform_account_id is not null))
);
create table if not exists public.journal_entries (
 id uuid primary key default gen_random_uuid(),
 source_type text not null check(source_type in ('wallet_transaction','platform_account_transaction','manual_adjustment')),
 source_id uuid not null,
 currency text not null,
 description text not null,
 created_at timestamptz not null default now(),
 unique(source_type,source_id)
);
create table if not exists public.journal_lines (
 id uuid primary key default gen_random_uuid(),
 journal_entry_id uuid not null references public.journal_entries(id) on delete restrict,
 account_id uuid not null references public.ledger_accounts(id) on delete restrict,
 line_no smallint not null,
 debit numeric(14,2) not null default 0 check(debit>=0),
 credit numeric(14,2) not null default 0 check(credit>=0),
 created_at timestamptz not null default now(),
 unique(journal_entry_id,line_no),
 check ((debit>0 and credit=0) or (credit>0 and debit=0))
);
create index if not exists journal_entries_created_idx on public.journal_entries(created_at desc);
create index if not exists journal_lines_account_idx on public.journal_lines(account_id,created_at desc);
create index if not exists journal_lines_entry_idx on public.journal_lines(journal_entry_id);
alter table public.ledger_accounts enable row level security;
alter table public.journal_entries enable row level security;
alter table public.journal_lines enable row level security;
revoke all on public.ledger_accounts,public.journal_entries,public.journal_lines from anon,authenticated;
grant select on public.ledger_accounts,public.journal_entries,public.journal_lines to authenticated;
drop policy if exists ledger_accounts_admin_read on public.ledger_accounts;
create policy ledger_accounts_admin_read on public.ledger_accounts for select to authenticated using(public.is_admin());
drop policy if exists journal_entries_admin_read on public.journal_entries;
create policy journal_entries_admin_read on public.journal_entries for select to authenticated using(public.is_admin());
drop policy if exists journal_lines_admin_read on public.journal_lines;
create policy journal_lines_admin_read on public.journal_lines for select to authenticated using(public.is_admin());

create or replace function public.mersal_ensure_clearing_account(p_kind text,p_currency text)
returns uuid language plpgsql security definer set search_path=public as $$
declare v_id uuid; v_code text;
begin
 v_code := 'clearing:'||coalesce(nullif(p_kind,''),'general')||':'||p_currency;
 insert into public.ledger_accounts(account_code,account_name,account_type,currency)
 values(v_code,'حساب وسيط - '||coalesce(nullif(p_kind,''),'عام')||' - '||p_currency,'clearing',p_currency)
 on conflict(account_code) do update set account_code=excluded.account_code returning id into v_id;
 return v_id;
end; $$;

create or replace function public.mersal_ensure_wallet_ledger_account()
returns trigger language plpgsql security definer set search_path=public as $$
begin
 insert into public.ledger_accounts(account_code,account_name,account_type,currency,wallet_id)
 values('wallet:'||new.id::text,'التزام محفظة '||new.wallet_type::text||' - '||new.owner_id::text,'liability',new.currency,new.id)
 on conflict(wallet_id) do nothing;
 return new;
end; $$;
drop trigger if exists mersal_wallet_ledger_account on public.wallets;
create trigger mersal_wallet_ledger_account after insert on public.wallets for each row execute function public.mersal_ensure_wallet_ledger_account();
insert into public.ledger_accounts(account_code,account_name,account_type,currency,wallet_id)
select 'wallet:'||w.id::text,'التزام محفظة '||w.wallet_type::text||' - '||w.owner_id::text,'liability',w.currency,w.id from public.wallets w
on conflict(wallet_id) do nothing;
insert into public.ledger_accounts(account_code,account_name,account_type,currency,platform_account_id)
select 'platform:'||a.id::text,a.account_name,'asset',a.currency,a.id from public.platform_accounts a
on conflict(platform_account_id) do nothing;

create or replace function public.mersal_journal_from_wallet_transaction()
returns trigger language plpgsql security definer set search_path=public as $$
declare v_wallet public.wallets; v_wallet_account uuid; v_clearing uuid; v_entry uuid;
begin
 select * into v_wallet from public.wallets where id=new.wallet_id;
 if not found then raise exception 'wallet not found for journal posting'; end if;
 select id into v_wallet_account from public.ledger_accounts where wallet_id=v_wallet.id;
 if v_wallet_account is null then
  insert into public.ledger_accounts(account_code,account_name,account_type,currency,wallet_id)
  values('wallet:'||v_wallet.id::text,'التزام محفظة '||v_wallet.wallet_type::text||' - '||v_wallet.owner_id::text,'liability',v_wallet.currency,v_wallet.id)
  returning id into v_wallet_account;
 end if;
 v_clearing:=public.mersal_ensure_clearing_account(new.kind,v_wallet.currency);
 insert into public.journal_entries(source_type,source_id,currency,description)
 values('wallet_transaction',new.id,v_wallet.currency,coalesce(new.description,new.kind))
 on conflict(source_type,source_id) do nothing returning id into v_entry;
 if v_entry is null then return new; end if;
 if new.direction='credit' then
  insert into public.journal_lines(journal_entry_id,account_id,line_no,debit,credit) values
  (v_entry,v_clearing,1,new.amount,0),(v_entry,v_wallet_account,2,0,new.amount);
 else
  insert into public.journal_lines(journal_entry_id,account_id,line_no,debit,credit) values
  (v_entry,v_wallet_account,1,new.amount,0),(v_entry,v_clearing,2,0,new.amount);
 end if;
 return new;
end; $$;
drop trigger if exists mersal_wallet_transaction_journal on public.wallet_transactions;
create trigger mersal_wallet_transaction_journal after insert on public.wallet_transactions for each row execute function public.mersal_journal_from_wallet_transaction();

create or replace function public.mersal_journal_from_platform_transaction()
returns trigger language plpgsql security definer set search_path=public as $$
declare v_platform public.platform_accounts; v_platform_account uuid; v_clearing uuid; v_entry uuid;
begin
 select * into v_platform from public.platform_accounts where id=new.platform_account_id;
 if not found then raise exception 'platform account not found for journal posting'; end if;
 select id into v_platform_account from public.ledger_accounts where platform_account_id=v_platform.id;
 if v_platform_account is null then
  insert into public.ledger_accounts(account_code,account_name,account_type,currency,platform_account_id)
  values('platform:'||v_platform.id::text,v_platform.account_name,'asset',v_platform.currency,v_platform.id)
  returning id into v_platform_account;
 end if;
 v_clearing:=public.mersal_ensure_clearing_account(new.kind,v_platform.currency);
 insert into public.journal_entries(source_type,source_id,currency,description)
 values('platform_account_transaction',new.id,v_platform.currency,new.description)
 on conflict(source_type,source_id) do nothing returning id into v_entry;
 if v_entry is null then return new; end if;
 if new.direction='credit' then
  insert into public.journal_lines(journal_entry_id,account_id,line_no,debit,credit) values
  (v_entry,v_platform_account,1,new.amount,0),(v_entry,v_clearing,2,0,new.amount);
 else
  insert into public.journal_lines(journal_entry_id,account_id,line_no,debit,credit) values
  (v_entry,v_clearing,1,new.amount,0),(v_entry,v_platform_account,2,0,new.amount);
 end if;
 return new;
end; $$;
drop trigger if exists mersal_platform_transaction_journal on public.platform_account_transactions;
create trigger mersal_platform_transaction_journal after insert on public.platform_account_transactions for each row execute function public.mersal_journal_from_platform_transaction();

create or replace function public.mersal_assert_journal_balanced()
returns trigger language plpgsql security definer set search_path=public as $$
declare v_entry_id uuid; v_debit numeric(14,2); v_credit numeric(14,2); v_count integer;
begin
 v_entry_id:=case when tg_op='DELETE' then old.journal_entry_id else new.journal_entry_id end;
 select coalesce(sum(debit),0),coalesce(sum(credit),0),count(*) into v_debit,v_credit,v_count
 from public.journal_lines where journal_entry_id=v_entry_id;
 if v_count>0 and (v_count<2 or v_debit<>v_credit) then
  raise exception 'unbalanced journal entry %: debits %, credits %, lines %',v_entry_id,v_debit,v_credit,v_count;
 end if;
 return null;
end; $$;
drop trigger if exists mersal_journal_balance_check on public.journal_lines;
create constraint trigger mersal_journal_balance_check after insert or update or delete on public.journal_lines
deferrable initially deferred for each row execute function public.mersal_assert_journal_balanced();

create or replace function public.mersal_prevent_ledger_mutation()
returns trigger language plpgsql as $$
begin raise exception 'السجلات المحاسبية غير قابلة للتعديل أو الحذف؛ استخدم قيداً عكسياً موثقاً'; end; $$;
drop trigger if exists mersal_journal_entries_immutable on public.journal_entries;
create trigger mersal_journal_entries_immutable before update or delete on public.journal_entries for each row execute function public.mersal_prevent_ledger_mutation();
drop trigger if exists mersal_journal_lines_immutable on public.journal_lines;
create trigger mersal_journal_lines_immutable before update or delete on public.journal_lines for each row execute function public.mersal_prevent_ledger_mutation();

revoke all on function public.mersal_ensure_clearing_account(text,text) from public,anon,authenticated;
revoke all on function public.mersal_ensure_wallet_ledger_account() from public,anon,authenticated;
revoke all on function public.mersal_journal_from_wallet_transaction() from public,anon,authenticated;
revoke all on function public.mersal_journal_from_platform_transaction() from public,anon,authenticated;
revoke all on function public.mersal_assert_journal_balanced() from public,anon,authenticated;
revoke all on function public.mersal_prevent_ledger_mutation() from public,anon,authenticated;
