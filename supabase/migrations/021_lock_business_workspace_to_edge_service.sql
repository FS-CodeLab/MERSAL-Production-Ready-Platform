-- Merchant workspace tables are accessed only by the JWT-verified mersal-api Edge Function.
-- The function enforces the business role and scopes every read/write to auth.uid().
do $$ declare t text; begin
 foreach t in array array['business_hours','business_staff','business_conversations','business_messages'] loop
  execute format('drop policy if exists %I on public.%I',t||'_deny_client_access',t);
  execute format('create policy %I on public.%I for all to anon, authenticated using (false) with check (false)',t||'_deny_client_access',t);
 end loop;
end $$;
