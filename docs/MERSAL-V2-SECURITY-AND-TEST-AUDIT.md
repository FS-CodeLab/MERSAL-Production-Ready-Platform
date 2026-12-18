# MERSAL V2 — Security and Operational Audit

Audit date: 2026-12-17
Target branch: `mersal-v2/production-upgrade`
Database: existing MERSAL Supabase project (read-only audit; no schema or financial writes)

## Confirmed database state

- Existing public tables have RLS enabled in the inventory returned by Supabase.
- The database already contains the core order, wallet, transfer, withdrawal, journal, settlement, notification and tracking structures. This audit did not create duplicate tables.
- Current data counts: orders 0; order status history 0; wallet transfers 0; journal entries 0; settlement lines 0; push subscriptions 0.
- Role counts: 3 citizen accounts, 2 admin accounts, 0 captain accounts, 0 business accounts.
- Consequently, a real assignment / captain tracking / delivery settlement end-to-end test is not currently possible without first creating approved captain and business test accounts and a test order. No production order or financial record was fabricated.

## Security function review

Reviewed every public SECURITY DEFINER function exposed by the database inventory (32 functions returned in this audit).

- Admin financial and account-control entry points inspected include `admin_approve_topup`, `admin_reject_topup`, `admin_review_withdrawal`, `admin_review_professional_application`, `admin_set_account_status`, `mersal_admin_reverse_citizen_wallet`, `admin_record_captain_cash_remittance_safe`, and `admin_list_captain_cash_receivables`.
- These admin entry points contain an admin-role guard (some require the stricter `admin` role; others use `is_admin()`, which accepts admin/employee). The security advisor's finding that authenticated users can invoke SECURITY DEFINER functions is therefore a review warning, not by itself proof of privilege escalation.
- `assign_order_secure` verifies the caller identity matches `p_actor_id`, verifies admin/employee role, and checks captain role and active account status.
- `create_citizen_order_api` delegates creation to `create_citizen_order_secure`; `submit_professional_application_v2` delegates to the authenticated application function.
- `transfer_wallet_by_phone_confirmed` requires an authenticated caller and checks the recipient UUID against the normalized phone before delegating the transfer.
- Trigger/internal functions that are not user-facing are restricted to postgres/service_role in the inspected ACLs.
- All inspected SECURITY DEFINER functions set a search_path. They currently use `public`; review/standardization to a hardened `pg_catalog, public` path is a follow-up requiring per-function dependency validation. No blanket ALTER FUNCTION or GRANT/REVOKE was applied because it could break existing RPC callers or trigger execution.

## Read-only authorization smoke test

Executed a PostgreSQL DO-block in the database connection with no authenticated JWT context. It checked that:
- `is_admin()` returns false.
- `assign_order_secure` rejects an unauthenticated caller.
- `admin_set_account_status` rejects an unauthenticated caller.
- `mersal_admin_reverse_citizen_wallet` rejects an unauthenticated caller.
- `transfer_wallet_by_phone_confirmed` rejects an unauthenticated caller.
- `request_withdrawal` rejects an unauthenticated caller.

The DO-block completed successfully. It did not perform a wallet transfer, withdrawal, top-up, reversal, settlement, or other financial mutation.

## Supabase advisor findings

- Security warning: 23 SECURITY DEFINER functions are callable by `authenticated`. Each must be assessed against its intended caller and internal guard; do not revoke them wholesale.
- `captain_cash_remittances` has RLS enabled and no policies. Its current design appears admin/service-role mediated; keep it closed unless a specific authenticated read/write use case is established.
- Leaked-password protection is disabled; enable it in Supabase Auth settings after confirming the desired password policy.
- Performance advisor reports multiple permissive SELECT policies on `document_review_events` and `user_location_shares`. Consolidate only after comparing their exact predicates to avoid changing access semantics.

## Operational blockers before full integration tests

1. Create/approve a captain and business test account using the normal application approval flow.
2. Create a test order through the citizen order API using a dedicated test account and safe test fixture.
3. Verify assignment, status transitions, location-share expiry, Realtime updates, push delivery, delivery settlement, and ledger balance in a disposable test environment or inside a transaction that is rolled back.
4. Verify service-side push configuration: the web push sender requires `SUPABASE_SERVICE_ROLE_KEY` in its server environment; do not expose it to the browser. The repository's Vercel environment inventory previously showed this key missing, so background push delivery must not be declared ready until configured and tested.
5. Run application typecheck, lint, production build, and browser-level role journeys on this branch before considering deployment.

## Change safety

- No production migration was applied.
- No table, row, account, role, wallet balance, order, journal entry, or provider configuration was modified.
- No real payment provider, withdrawal, wallet transfer, or financial settlement was invoked.
- This audit is evidence for the next implementation step, not a production-readiness certification.
