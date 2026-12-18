# MERSAL V2 — Release Candidate Status

**Branch:** `mersal-v2/release-candidate`  
**Base:** `mersal-v2/production-upgrade`  
**Status:** RELEASE CANDIDATE — NOT APPROVED FOR LIVE COMMERCIAL LAUNCH  
**Last reviewed:** 2026-12-18

## What this branch is

This branch is a controlled release-candidate lane for the existing Mersal Next.js application. It preserves the existing Supabase project and data. It does not reset, seed, migrate, or mutate the production database. It adds an automated build/test gate and a single source of truth for launch blockers.

## Capability matrix

| Area | Current evidence | Release status |
|---|---|---|
| Portal structure and role guards | Existing customer, captain/business, and admin portals; server-side role checks | Implemented; role-isolation E2E still required |
| Customer and captain interfaces | Existing dashboards and operational components | Implemented; real account journeys not certified |
| Account and operational controls | Partial account controls and admin settings | Partial; verify every action and audit record |
| Wallets and statements | Wallet UI, internal transfers and Arabic statement export exist | UI/features present; ledger reconciliation not certified |
| Order creation and lifecycle | Existing secure order RPC path; full checkout and lifecycle not certified | Blocked pending isolated E2E |
| Dispatch and delivery | Secure assignment entry point exists; captain workflow requires full validation | Blocked pending race, state-transition and tracking tests |
| Financial settlement | Delivery settlement function exists; accounting invariants not certified | Blocked pending double-entry and idempotency tests |
| Real electronic payment | No provider-specific live adapter/webhook certification | Disabled until official provider sandbox and contracts |
| Jawwal Pay / PalPay automatic payouts | Provider payout adapters and callback verification incomplete | Disabled; manual review only |
| Background notifications | PWA push implementation exists; server secrets and real delivery need setup | Not verified |
| Four-role E2E suite | Audit identifies missing captain/business test identities and isolated DB | Not complete |

## Mandatory release gates

1. **Isolated database:** Create or use a disposable Supabase development branch. Do not create test identities, orders, balances or journal rows in production.
2. **Schema review:** Compare the existing live schema to the repository. Never rerun historical migrations 001–007. Review additive migrations individually; take and verify a backup before any approved schema change.
3. **Order lifecycle:** Verify citizen order creation, idempotent retries, business acceptance/readiness, dispatcher assignment, assignment race protection, captain state transitions, cancellation/refund rules and inventory/pricing snapshots.
4. **Settlement:** Verify merchant proceeds, captain earnings and company commission; debit/credit equality; per-currency reconciliation; concurrency safety; idempotent settlement; reversals and audit history.
5. **Role isolation:** Use separate citizen, captain, business, employee and admin test identities. Verify every protected page, API route, RPC and storage object.
6. **Payment providers:** Keep online collection and automatic payouts disabled until official provider credentials/contracts are provisioned securely, sandbox tests pass, signatures and webhook replay protection are verified, and reconciliation is complete.
7. **Push:** Configure VAPID and server-only secrets in the hosting secret manager; verify subscribe, unsubscribe, delivery, expired subscription cleanup and notification links.
8. **Build and browser tests:** CI must pass typecheck, lint, tests and production build. Run authenticated browser journeys on the exact preview commit.
9. **Release approval:** Promote only the exact commit SHA that passed all gates. No automatic production promotion from this branch.

## Secrets and environment variables

Client-side configuration may contain only the Supabase project URL and public anon/publishable key. Never put `SUPABASE_SERVICE_ROLE_KEY`, private VAPID keys, provider credentials, signing secrets or internal webhook secrets in a `NEXT_PUBLIC_*` variable, Expo public configuration, source files, GitHub commits or chat messages.

Use server-only environment storage for privileged values. If a provider integration is not available, leave the feature disabled rather than simulating success.

## Existing audit evidence

- `docs/MERSAL-V2-E2E-RELEASE-GATE.md`
- `docs/MERSAL-V2-SECURITY-AND-TEST-AUDIT.md`
- `docs/PRODUCTION_DEPLOYMENT_CHECKLIST.md`

These audits explicitly state that full checkout, dispatch, settlement, provider integration and four-role E2E certification are incomplete. This release-candidate branch does not relabel those features as complete.

## How to use this branch

- Push changes to this branch and review the GitHub Actions result.
- Download the `mersal-release-candidate` artifact only after CI passes.
- Deploy as a preview first and test using isolated test accounts/data.
- Do not merge to `main` or enable real payments/payouts until the release gates above are signed off.
