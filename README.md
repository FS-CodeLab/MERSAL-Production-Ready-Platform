# مِرسال | Mersal Logistics Platform

**مِرسال… طريقك الأسرع للوصول**

A single Next.js application with three role-aware portals, connected to the existing Supabase project.

## Portals
- `/customer` — customer experience.
- `/portal` — unified captain and business operations.
- `/admin` — central administration.

## Stack
Next.js 15 App Router, TypeScript, React 19, Supabase Auth/Postgres/Storage/Edge Functions, Vercel.

## Critical database safety
This rebuild intentionally does **not** reset, recreate, or drop the existing Supabase project. The historical SQL migrations in `supabase/migrations` are retained as reference only. **Do not run them again against an already provisioned database.**
Before any schema change, run and review `supabase/audit/000_read_only_existing_database_audit.sql`. New migrations must be additive, reviewed against the live schema, and applied only after a backup. Migration `008_operational_controls.sql` adds cash/wallet/manual-top-up/online-payment/platform switches, hierarchical city/area/neighborhood/street availability, and merchant pause controls. Migration `009_accounts_commissions_wallet_controls.sql` adds account warning/suspension controls, external payout switch, company treasury account, audited citizen-wallet reversals, merchant markup configuration, and order financial snapshots. Apply both only after the read-only audit, verified backup, and confirmation that the referenced base schema is present.

## Local setup
1. Install Node.js 20.9+.
2. Copy `.env.example` to `.env.local`.
3. Set the existing Supabase project URL and anon/publishable key.
4. Run `npm.cmd install` on Windows PowerShell if script execution blocks `npm`.
5. Run `npm run dev` (or `npm.cmd run dev`).

## Security
- The browser receives only the Supabase anon/publishable key.
- Never expose the service-role key or payment-provider secrets to browser code.
- Access is checked on the server using the authenticated Supabase user and `user_roles`.
- Sensitive financial operations must remain transactional server-side RPC/Edge Function operations.
- Do not treat a client redirect as proof of payment; verify signed provider webhooks and reconcile settlements.

## Current implementation boundary
The new application shell, authentication, server-side role guards, shared navigation, portal dashboards, and Supabase Edge Function client are implemented here. The current branch now includes admin account controls, external-transfer control, internal wallet reversal into the Mersal treasury ledger, configurable merchant markup, customer-facing catalog price calculation, and branded Arabic wallet statement export. The complete server-side checkout, dispatch, double-entry order settlement, provider adapters/webhooks, subscriptions, coupons, support, and full accounting reports must still be completed and verified against the live database audit before declaring the platform production-complete. No fake metrics or sample financial balances are displayed.

## Deployment
Import the repository into Vercel, configure the two `NEXT_PUBLIC_SUPABASE_*` variables, and deploy a preview first. Configure any server-only secrets only when a reviewed server-side feature requires them.


## Continuous integration
The `Mersal build and ZIP` GitHub Actions workflow runs TypeScript validation, linting, a production build, and packages a ZIP artifact for each update to the rebuild branch.


## Account statements
Citizens, captains, merchants, and administrators can open branded Arabic wallet statements and print/save them as PDF. Administrators can request statements for each wallet type from the account controls.

## PWA, push alerts, location and wallet transfers
- Installable Mersal PWA with a browser install prompt and service-worker push/notification-click handling.
- Per-device authenticated Web Push subscriptions. Push alerts are dispatched for order status changes, internal wallet transfers, top-up reviews, withdrawal reviews and account-status changes.
- Explicit, revocable user location sharing from the address module; the latest location expires after 24 hours.
- Internal wallet transfers require a recipient phone lookup and show the recipient's full registered name before the sender confirms. The database RPC rechecks the exact recipient ID under a row lock.
- Apply additive migration 010 and configure VAPID, server-only Supabase service role, and internal Edge Function push secrets before enabling push in production.

## External payout integration boundary
The provider toggle and withdrawal controls are present, but live automatic Jawwal Pay/PalPay payouts and administrator-initiated payouts from the Mersal treasury must remain disabled until the official provider API contract, merchant account permissions, signing/authentication method, idempotency rules, and webhook/callback verification are integrated and tested. Never mark a payout successful based only on an HTTP request being accepted.
