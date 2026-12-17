
-- MERSAL 016: owner-scoped accounting statements and private upload hardening.

drop policy if exists ledger_accounts_admin_read on public.ledger_accounts;
create policy ledger_accounts_owner_admin_read on public.ledger_accounts
for select to authenticated
using(
 (select public.is_admin())
 or exists(select 1 from public.wallets w where w.id=wallet_id and w.owner_id=(select auth.uid()))
);

drop policy if exists journal_entries_admin_read on public.journal_entries;
create policy journal_entries_owner_admin_read on public.journal_entries
for select to authenticated
using(
 (select public.is_admin())
 or exists(
  select 1 from public.journal_lines jl
  join public.ledger_accounts la on la.id=jl.account_id
  join public.wallets w on w.id=la.wallet_id
  where jl.journal_entry_id=journal_entries.id and w.owner_id=(select auth.uid())
 )
);

drop policy if exists journal_lines_admin_read on public.journal_lines;
create policy journal_lines_owner_admin_read on public.journal_lines
for select to authenticated
using(
 (select public.is_admin())
 or exists(
  select 1 from public.ledger_accounts la
  join public.wallets w on w.id=la.wallet_id
  where la.id=journal_lines.account_id and w.owner_id=(select auth.uid())
 )
);

create or replace view public.account_statement
with (security_invoker=true) as
select
 je.id as journal_entry_id,
 je.created_at,
 je.source_type,
 je.source_id,
 je.currency,
 je.description,
 jl.line_no,
 la.account_code,
 la.account_name,
 la.account_type,
 la.wallet_id,
 jl.debit,
 jl.credit
from public.journal_entries je
join public.journal_lines jl on jl.journal_entry_id=je.id
join public.ledger_accounts la on la.id=jl.account_id;

grant select on public.account_statement to authenticated;
revoke all on public.account_statement from anon;

update storage.buckets
set public=false,file_size_limit=10485760,
 allowed_mime_types=array['application/pdf','image/jpeg','image/png']
where id='professional-documents';
update storage.buckets
set public=false,file_size_limit=5242880,
 allowed_mime_types=array['application/pdf','image/jpeg','image/png']
where id='topup-receipts';

drop policy if exists professional_docs_update_own on storage.objects;
create policy professional_docs_update_own on storage.objects
for update to authenticated
using(bucket_id='professional-documents' and ((storage.foldername(name))[1]=(select auth.uid())::text or (select public.is_admin())))
with check(bucket_id='professional-documents' and ((storage.foldername(name))[1]=(select auth.uid())::text or (select public.is_admin())));
