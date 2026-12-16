# Supabase deployment
1. Create a Supabase project.
2. Run `migrations/001_init.sql` in SQL Editor.
3. Set Edge Function secrets:
```sh
supabase login
supabase link --project-ref YOUR_PROJECT_REF
supabase secrets set SUPABASE_URL="https://YOUR_PROJECT_REF.supabase.co"
supabase secrets set SUPABASE_ANON_KEY="YOUR_ANON_KEY"
supabase secrets set SUPABASE_SERVICE_ROLE_KEY="YOUR_SERVICE_ROLE_KEY"
supabase functions deploy mersal-api
```
Never expose SERVICE_ROLE_KEY to frontend code. Payment provider integration is intentionally not enabled until official credentials, signed callbacks and reconciliation procedures are supplied.
