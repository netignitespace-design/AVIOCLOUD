# AVIO CLOUD — Project deliverable write-privilege hardening

**Date:** 23 December 2026  
**PR:** Pending creation  
**Branch:** `fix/project-deliverable-client-write-privileges-2026-12-23`  
**Base:** `main`.

## Finding

Migration `0006_rls_and_security.sql` grants `SELECT, UPDATE` on `public.project_deliverables` to the entire `authenticated` role. Its client UPDATE policy checks only that the deliverable belongs to the caller's client profile. PostgreSQL table-level UPDATE permission is not column-limited by that policy, so an authenticated client can potentially update any column on their own deliverable, including workflow state and approval metadata, using the direct Supabase Data API.

The application currently exposes client approval and feedback through authenticated server routes; the server-side service functions scope writes by both deliverable ID and project ID. The UI path inspected does not directly call Supabase for project deliverable writes.

## Proposed forward migration

`supabase/migrations/20261223090000_restrict_project_deliverable_client_updates.sql`:
- Revoke UPDATE from PUBLIC, anon and authenticated.
- Keep SELECT for authenticated users.
- Explicitly retain ALL privileges for service_role.
- Remove the now-unneeded client UPDATE policy.
- Document server-only mutation expectations.

This is a new forward migration; no existing migration is rewritten. It is committed for review only and has NOT been executed against production.

## Regression test

`scripts/test-project-deliverable-write-privileges.ts` verifies the historical grant, forward revoke, read-only authenticated grant, service-role grant, policy removal and continued server-route write path. It is registered in the standard test chain.

## Validation and safety

- Source, migration and test diffs inspected.
- No local checkout/test execution available; exact-head CI pending.
- No production SQL, migration, RLS, grant, Auth or Storage changes.
- No user/customer data, emails, payments, secrets, backups, restores or deployments.
- Migration repair 0001–0013 remains deferred; backups remain paused; Vercel Hobby and Supabase Free constraints remain unchanged.
- Draft PR only; no merge or migration execution is authorised.
