# Mersal rebuild – implementation baseline

## Delivery decision
- Keep the existing Supabase project and all current data.
- Deliver through GitHub and a ZIP release.
- Build one application with three role-aware portals:
  - `/customer` – customer portal.
  - `/portal` – unified captain and business operations portal.
  - `/admin` – central administration.
- Preserve the current Arabic RTL experience and Royal Navy / Champagne Gold visual direction.

## Repository baseline inspected
Repository: `FS-CodeLab/MERSAL-Production-Ready-Platform`

Current default branch contains a static HTML/JavaScript application with separate `citizen/`, `captain/`, `business/`, and `admin/` pages; a shared Supabase browser client; an Edge Function at `supabase/functions/mersal-api/index.ts`; and migrations `001` through `007`.

The existing code is not yet the requested complete platform. Some order workflow, accounting, provider settlement, and operational functions remain incomplete. The old README also describes a fresh Supabase setup, which must be replaced with a safe upgrade procedure for the existing project.

## Safety gate
A new working branch was created: `rebuild/three-portals-preserve-db`.

Before changing the live database:
1. Run `supabase/audit/000_read_only_existing_database_audit.sql` in the existing Supabase SQL Editor.
2. Review exact table columns, constraints, RLS policies, triggers, function bodies/grants, enums, indexes, buckets, and migration ledger.
3. Compare the live schema with migrations `001`–`007` and the current Edge Function.
4. Prepare additive, idempotent migrations only where required. Never reset the project or drop existing business/financial data.

## Important implementation rules
- No demo balances, fake orders, placeholder metrics, or pretend payment success.
- No service-role key or provider secrets in browser code or Git.
- All financial writes must be server-side, transactional, idempotent, and auditable.
- Preserve wallet history; correct mistakes with compensating entries, not deletion.
- External payment integrations remain disabled until official credentials, signed webhooks, and reconciliation are verified.
- A migration is not considered applied merely because it exists in this repository.
