# MERSAL 2027 — Operations & Launch Notes

## Identity and approvals
- Citizen signup uses phone + password + SMS OTP. The database bootstrap trigger creates the profile, citizen role, and wallet automatically.
- Captain and merchant applications are created as pending. Their dashboards remain unavailable until an admin approves them.
- The first admin is claimed only by the pre-authorized, email-confirmed owner account from the admin portal bootstrap panel. No public admin registration exists.
- Admin block records the normalized phone number, disables the profile, applies an Auth ban, and blocks future signups with that phone at the Auth insert trigger. Unblock reverses those controls.

## Dispatch
- Citizen request modes: all available approved captains, a bounded number, or captains assigned to the selected zone.
- Admin can re-dispatch a pending order to all, a number, selected zones, or manually selected captains.
- Captains must be approved, active, and not already busy with an assigned/in-progress order.
- Captain zone assignments are maintained in Admin → Mersal 2027 Control Center.
- Dispatch offers are persisted per captain. Acceptance is atomic: the first eligible captain to accept wins; remaining offers expire.

## Notifications
- New offers and account-review results are inserted into the recipient's notification inbox.
- The portals subscribe to Supabase Realtime and show a centered in-app modal while the portal is open.
- Background / closed-app Web Push still requires VAPID keys, service-worker subscription registration, and a push sender configuration.

## Menus and Excel
- Merchant portal and admin portal accept XLSX/XLS/CSV imports, validate up to 1,000 rows, and show a preview before import.
- The downloadable Excel template includes Arabic column labels, adjusted widths/heights, colored headers, and alternating row fills.
- Required columns: product name and price. Optional: category, description, platform markup, availability.

## Partner store API
- A merchant submits a partner contract request from its business portal.
- Admin approves or rejects the request.
- Once approved, the merchant generates a live API key from the business portal. The raw key is shown once; only its hash is stored.
- Admin can revoke active keys; the merchant can rotate its key.
- See docs/partner-api-2027.md, integrations/node/mersal-client.js, and integrations/php/MersalClient.php.

## Production launch gates
1. Create and confirm the authorized first-admin account; claim it from the admin portal.
2. Create real citizen, captain, and merchant accounts; approve the professional applications.
3. Assign captain service zones and run real end-to-end order/dispatch/acceptance/settlement tests.
4. Configure official payment/payout provider credentials and test their signed callbacks in sandbox before production.
5. Configure Web Push/VAPID if notifications must arrive when the app is closed.
6. Deploy the latest GitHub main commit to the existing Vercel production project and verify all four portals.

The Supabase schema and Edge Functions are updated, but this document does not certify the website as production-live. The latest frontend commit still needs a Vercel deployment and real-account acceptance testing.
