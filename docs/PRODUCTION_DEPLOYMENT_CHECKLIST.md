# Mersal production deployment checklist

## 1. Protect the existing data
- Do not reset the Supabase project.
- Export a verified database backup before any schema change.
- Run `supabase/audit/000_read_only_existing_database_audit.sql` in the existing project's SQL Editor.
- Save the complete results for tables, columns, constraints, policies, triggers, functions, grants, indexes, buckets, and migration history.
- Compare the live schema with migrations 001–007. Never blindly rerun those historical migrations.

## 2. Apply the operational controls migration
Only after confirming that the base tables from migrations 001–007 (or equivalent live schema) exist:
- Review `supabase/migrations/008_operational_controls.sql` against the audit output.
- Apply it once in a controlled maintenance window.
- Verify `platform_settings`, the new `delivery_zones` columns, and the new `business_profiles` columns.
- Verify the `mersal_zone_is_open(uuid)` function and its grants.

## 3. Deploy the Edge Function
From a trusted terminal with Supabase CLI authenticated:
```bash
supabase link --project-ref YOUR_PROJECT_REF
supabase functions deploy mersal-api
supabase secrets set MERSAL_PROVIDER_ENCRYPTION_KEY="GENERATE_A_LONG_RANDOM_SECRET"
```
Supabase supplies its standard URL, anon key, and service-role key to the Edge Function runtime. Never copy the service-role key into the browser or Vercel public variables.
The payment encryption key must be generated securely and backed up in the organization's secret manager. Do not send it in chat.

## 4. Configure Vercel
Set these Production and Preview variables:
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`

Import the GitHub repository and select the rebuild branch for a preview deployment. Keep the current production domain on the existing release until all checks pass. Do not merge the rebuild PR simply to test it.

## 5. Verify before opening to customers
Use separate test accounts for customer, captain, business, employee, and admin:
- Authentication, role isolation, logout, and session expiry.
- Cash, wallet, top-up, online payment and platform pause switches.
- Disable a parent city and verify its child areas are not offered.
- Disable a neighborhood/street and verify new checkout is blocked there.
- Pause a store and verify it is hidden from the customer catalog.
- Verify existing orders remain visible and are not cancelled by a pause.
- Verify every admin setting change creates an audit record.
- Test duplicate requests, concurrent actions, and insufficient wallet balance.
- Complete end-to-end payment and settlement tests in sandbox before enabling real money.

## 6. Launch gate
The current branch includes the portal foundation and operational-control interface. It is **not yet certified for live commercial checkout**. Before accepting real orders, complete the server-side order creation transaction, multi-store order grouping, delivery dispatch, double-entry accounting and settlement, provider-specific adapters/webhooks, and end-to-end tests. Keep online payments disabled until a real provider adapter is approved and tested.
