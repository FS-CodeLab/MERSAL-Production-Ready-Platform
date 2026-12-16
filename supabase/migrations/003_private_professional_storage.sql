-- MERSAL 003: private KYC/application document storage.
insert into storage.buckets(id,name,public)
values('professional-documents','professional-documents',false)
on conflict(id) do update set public=false;

drop policy if exists professional_docs_insert_own on storage.objects;
create policy professional_docs_insert_own on storage.objects
for insert to authenticated
with check(bucket_id='professional-documents' and (storage.foldername(name))[1]=auth.uid()::text);

drop policy if exists professional_docs_read_own on storage.objects;
create policy professional_docs_read_own on storage.objects
for select to authenticated
using(bucket_id='professional-documents' and ((storage.foldername(name))[1]=auth.uid()::text or public.is_admin()));

drop policy if exists professional_docs_delete_own on storage.objects;
create policy professional_docs_delete_own on storage.objects
for delete to authenticated
using(bucket_id='professional-documents' and ((storage.foldername(name))[1]=auth.uid()::text or public.is_admin()));

-- Private manual top-up receipts.
insert into storage.buckets(id,name,public)
values('topup-receipts','topup-receipts',false)
on conflict(id) do update set public=false;

drop policy if exists topup_receipts_insert_own on storage.objects;
create policy topup_receipts_insert_own on storage.objects
for insert to authenticated
with check(bucket_id='topup-receipts' and (storage.foldername(name))[1]=auth.uid()::text);

drop policy if exists topup_receipts_read_own on storage.objects;
create policy topup_receipts_read_own on storage.objects
for select to authenticated
using(bucket_id='topup-receipts' and ((storage.foldername(name))[1]=auth.uid()::text or public.is_admin()));
