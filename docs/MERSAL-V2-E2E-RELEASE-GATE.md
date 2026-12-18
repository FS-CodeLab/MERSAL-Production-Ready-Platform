# MERSAL V2 — End-to-End Test and Release Gate

Date: 2026-12-17
Branch: `mersal-v2/production-upgrade`
Supabase production project: existing project (not modified)
Vercel preview deployment: `dpl_H78xGtKSeEbBe3zLFWbzxKTjmV2W`

## Safety boundary

All end-to-end order and accounting tests must run against a separate Supabase development branch/database. Do not seed synthetic identities, test orders, wallet balances, journal entries, or provider transactions into production. Do not use real payment providers or execute actual transfers, withdrawals, reversals, or payouts.

A Supabase development branch was requested but the API requires a cost-confirmation ID. The organization ID and quoted branch cost must be obtained and approved before creating that environment. Until then, full database E2E tests are blocked.

## Current baseline observed

- Production data currently has zero orders, zero order status history rows, zero wallet transfers, zero journal entries, zero settlement lines, and zero push subscriptions.
- There are no captain or business role accounts in the production role inventory. Therefore a complete real role journey cannot be executed against production without introducing test identities and records there.
- Current schema already has order creation, assignment, status transition, wallet, journal and settlement structures. Do not create duplicate tables or reinitialize the database.
- `create_citizen_order_api` delegates to `create_citizen_order_secure`; order creation checks citizen role, active profile, idempotency key, service availability, COD enablement, approved/accepting business, service zones, active delivery price, valid products and stock.
- `assign_order_secure` checks authenticated actor, admin/employee role, active captain role, and only assigns an unassigned `ready` order.
- `mersal_settle_order_on_delivery` exists. Its full behavior and its ledger/idempotency constraints must be exercised on the isolated test database before release.

## Test cases to execute in the isolated branch

| ID | Journey | Required assertion |
|---|---|---|
| ORD-01 | Citizen creates order | One order and its items are created; status starts pending; calculated total matches pricing snapshot |
| ORD-02 | Duplicate submission | Same idempotency key returns the original order; no duplicate order or inventory deduction |
| ORD-03 | Business sees order | Only the owning approved business can read and accept its order |
| ORD-04 | Business marks ready | Legal status transition is recorded once in order status history |
| DSP-01 | Dispatcher assigns captain | Only authorized dispatcher assigns an active approved captain to a ready unassigned order |
| DSP-02 | Double assignment race | Exactly one assignment wins; second attempt is rejected |
| TRK-01 | Captain status journey | Assigned → picked_up → on_the_way → delivered follows allowed transitions and timestamps |
| TRK-02 | Location update | Authorized assigned captain updates location; unauthorized user cannot write/read location |
| TRK-03 | Location expiry | Expired location share is no longer visible to citizen/business |
| FIN-01 | Delivery settlement | Correct merchant due, captain due and company commission are posted |
| FIN-02 | Double-entry | Sum(debit) equals sum(credit) per journal entry and currency |
| FIN-03 | Idempotent settlement | Repeating settlement produces no duplicate journal entry or wallet credit |
| FIN-04 | Wallet reconciliation | Wallet balances reconcile to their ledger control accounts |
| SEC-01 | Role isolation | Citizen, business, captain and admin cannot access each other's protected records |
| PUSH-01 | Push subscription | Subscribe/unsubscribe persists and invalid subscriptions are rejected |
| PUSH-02 | Background push | Real browser push works while app tab is closed after secrets are configured |
| REL-01 | Build and typecheck | `npm run build` and `npm run typecheck` pass |
| REL-02 | Static lint | `npm run lint` passes or remaining warnings are triaged |
| REL-03 | Preview smoke | Public entry points return expected pages; authenticated portal journeys pass |

## Current executed checks

- Database read-only inventory and function-definition inspection completed.
- Unauthenticated guard smoke test passed for admin account status, wallet reversal, wallet transfer, withdrawal and order assignment entry points. No financial mutation was performed.
- Vercel preview deployment was created from this branch. The initial build log confirms dependency installation and successful Next.js compilation; type/lint checks and final deployment readiness were still in progress at the time this report was written.
- CSS autoprefixer and React lint warnings were observed in the build output. These are not compilation failures but should be cleaned up before production release.
- No browser-based authenticated journey, live location tracking, push delivery, settlement or ledger reconciliation has yet been certified.

## Release decision

**NOT APPROVED FOR PRODUCTION RELEASE.**

Required next actions:
1. Obtain the Supabase organization ID and explicit approval of the development-branch cost after it is quoted.
2. Create an isolated Supabase branch and dedicated disposable test users for citizen, business, captain and dispatcher.
3. Execute the above test cases with automated assertions and transaction rollback/branch disposal.
4. Fix any discovered defects and rerun the full suite.
5. Verify push server secrets and background delivery.
6. Deploy the tested commit to a Vercel preview, perform authenticated smoke tests, then promote the exact tested SHA to production only after all release gates pass.

No production schema, account, wallet, order, payment, or ledger data was modified during this test phase.
