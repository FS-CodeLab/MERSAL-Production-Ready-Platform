# Supabase deployment
1. Create a Supabase project.
2. Run SQL migrations in order in the Supabase SQL Editor: `001_init.sql`, `002_operational_functions.sql`, `003_storage_and_financial_hardening.sql`, then `004_admin_control_center.sql`, and finally `005_discount_coupons.sql`.
3. Set Edge Function secrets:
```sh
supabase login
supabase link --project-ref YOUR_PROJECT_REF
supabase secrets set SUPABASE_URL="https://YOUR_PROJECT_REF.supabase.co"
supabase secrets set SUPABASE_ANON_KEY="YOUR_ANON_KEY"
supabase secrets set SUPABASE_SERVICE_ROLE_KEY="YOUR_SERVICE_ROLE_KEY"
supabase functions deploy mersal-api
```
Never expose SERVICE_ROLE_KEY to frontend code. The admin control center manages zones, route prices, payment channels, discount coupons, user directory and payout reviews. Coupon discounts are applied to the delivery fee only and are recorded against the order; they do not reduce captain or business earnings. Apply migrations in the listed order before deploying the Edge Function. Marking a payout as paid records a provider reference; it does not send money. Payment provider integration remains disabled until official credentials, signed callbacks and reconciliation procedures are supplied. Test all migrations and role permissions in a staging project before production.
