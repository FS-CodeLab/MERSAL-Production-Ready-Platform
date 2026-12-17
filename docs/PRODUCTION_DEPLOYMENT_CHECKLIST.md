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

## 3. Apply the finance and account-controls migration
Only after migration 008 is verified and the live audit confirms the referenced base schema:
- Review `supabase/migrations/009_accounts_commissions_wallet_controls.sql` against the live database.
- Confirm the new profile account-status fields, account-control event log, company wallet ledger, merchant markup columns, and order financial snapshot columns.
- Test account warning/suspension/reactivation, external withdrawal blocking, internal transfers, and citizen wallet reversal using test accounts only.
- Confirm every reversal changes the citizen wallet and company account in one transaction and creates both transaction records.
- Keep the merchant markup master switch disabled until the final checkout and settlement transaction is implemented and verified. Catalog price previews alone do not authorize collection of money.

## 4. Deploy the Edge Function
From a trusted terminal with Supabase CLI authenticated:
```bash
supabase link --project-ref YOUR_PROJECT_REF
supabase functions deploy mersal-api
supabase secrets set MERSAL_PROVIDER_ENCRYPTION_KEY="GENERATE_A_LONG_RANDOM_SECRET"
```
Supabase supplies its standard URL, anon key, and service-role key to the Edge Function runtime. Never copy the service-role key into the browser or Vercel public variables.
The payment encryption key must be generated securely and backed up in the organization's secret manager. Do not send it in chat.

## 5. Configure Vercel
Set these Production and Preview variables:
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`

Import the GitHub repository and select the rebuild branch for a preview deployment. Keep the current production domain on the existing release until all checks pass. Do not merge the rebuild PR simply to test it.

## 6. Verify before opening to customers
Use separate test accounts for customer, captain, business, employee, and admin:
- Authentication, role isolation, logout, and session expiry.
- Cash, wallet, top-up, online payment and platform pause switches.
- Disable a parent city and verify its child areas are not offered.
- Disable a neighborhood/street and verify new checkout is blocked there.
- Pause a store and verify it is hidden from the customer catalog.
- Verify existing orders remain visible and are not cancelled by a pause.
- Verify every admin setting change creates an audit record.
- Warn, suspend, and reactivate citizen, captain, and merchant test accounts; verify suspended actors cannot submit top-ups, transfers, withdrawals, product changes, or order updates.
- Disable external transfers and verify provider withdrawals are blocked while internal transfers remain governed separately.
- Reverse part of a test citizen wallet balance and reconcile both the citizen and Mersal company account statements.
- Verify the Arabic branded statement preview and Save as PDF output on desktop and Android.
- Verify product markup math, merchant proceeds, Mersal fee, delivery fee, and captain earnings independently before enabling markup.
- Test duplicate requests, concurrent actions, and insufficient wallet balance.
- Complete end-to-end payment and settlement tests in sandbox before enabling real money.

## 7. Launch gate
The current branch includes the portal foundation, account controls, payout switch, wallet reversal, markup settings, customer price preview, and Arabic wallet statement export. It is **not yet certified for live commercial checkout**. Before accepting real orders, complete the server-side order creation transaction, multi-store order grouping, delivery dispatch, double-entry accounting and settlement, provider-specific adapters/webhooks, and end-to-end tests. Keep online payments disabled until a real provider adapter is approved and tested.

## PWA push notifications and location permissions

1. Generate VAPID keys locally with `npx web-push generate-vapid-keys`.
2. Set `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, and the server-only `SUPABASE_SERVICE_ROLE_KEY` in Vercel. Never expose the private VAPID key or service-role key to browser code.
3. Apply additive migration `010_pwa_push_location.sql` only after reviewing the live read-only audit and confirming a backup.
4. Deploy the new app over HTTPS. Users must install/open the PWA, sign in, and explicitly enable notifications on each device. Browser/OS notification settings and battery restrictions can affect delivery.
5. Authenticated admins can deliver a test/targeted push through `POST /api/push/send` with `user_id`, `title`, `body`, and an internal relative `url`. The route removes expired subscriptions (HTTP 404/410).
6. Order/payment event hooks must call the push delivery service when the transactional checkout/order workflow is completed; this is not a substitute for wiring and testing each business event.

Location sharing is opt-in. The address module requests geolocation only after the user taps the button, stores the latest point with a 24-hour expiry, and allows immediate revocation. A PWA cannot guarantee continuous background GPS tracking after the app is closed; use a native app if continuous background tracking is a hard requirement.

7. Set Supabase Edge Function secrets `MERSAL_APP_URL` (the deployed HTTPS origin) and `MERSAL_PUSH_INTERNAL_SECRET` (a long random secret matching the Vercel server environment). This authenticated internal channel dispatches order-status, wallet-transfer, top-up, withdrawal, and account-status alerts to subscribed devices.
8. Configure Vercel server-side `SUPABASE_SERVICE_ROLE_KEY`, `VAPID_PRIVATE_KEY`, and `MERSAL_PUSH_INTERNAL_SECRET`; only the VAPID public key may be exposed as `NEXT_PUBLIC_VAPID_PUBLIC_KEY`.

## First administrator invitation

- Add `http://localhost:3000/auth/callback` to Supabase Auth's allowed redirect URLs for local development.
- When sending the first administrator invitation, set its **Redirect To** URL to `http://localhost:3000/auth/callback`. Do not use the root URL; the callback page consumes the one-time invite session and lets the invited user choose a password.
- After password setup, the account intentionally remains outside `/admin` until an operator verifies the Auth user and explicitly assigns the `admin` role by the verified Auth UUID. The automatic new-user trigger may initially assign `citizen`; remove that role when promoting the first administrator.
- Once deployed, replace the local callback URL with the exact HTTPS production callback and add it to Supabase Auth's allowed redirect URLs. Do not send or paste invite tokens into tickets, chat, or source control.
