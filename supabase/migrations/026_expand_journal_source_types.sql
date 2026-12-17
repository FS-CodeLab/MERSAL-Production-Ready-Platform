alter table public.journal_entries drop constraint if exists journal_entries_source_type_check;
alter table public.journal_entries add constraint journal_entries_source_type_check
check (source_type = any (array[
 'wallet_transaction'::text,
 'platform_account_transaction'::text,
 'manual_adjustment'::text,
 'order_settlement_revenue'::text,
 'order_cash_receivable'::text,
 'captain_cash_receivable_clear'::text
]));
