-- Keep recruitment records accessible only through the authenticated mersal-api Edge Function.
-- The function validates the signed-in user and checks admin/employee roles before privileged reads or writes.
drop policy if exists job_applications_deny_client_access on public.job_applications;
create policy job_applications_deny_client_access
on public.job_applications
for all
to anon, authenticated
using (false)
with check (false);
