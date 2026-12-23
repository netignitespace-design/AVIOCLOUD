# AVIO CLOUD — Client tenant isolation regression coverage

**Date:** 23 December 2026  
**PR:** [#98 — test(security): cover client tenant isolation and signed URLs](https://github.com/netignitespace-design/AVIOCLOUD/pull/98)  
**Branch:** `test/client-tenant-isolation-2026-12-23`  
**Base:** `main` at the current default branch.

## Scope

This is a focused test-only change. It does not alter production application code, database schema, RLS policies, storage configuration or customer data.

## Regression coverage added

A mock Supabase client seeds records for two distinct client profiles and verifies:

- Client A's document listing returns only Client A's visible document.
- Signed URL generation is called only for the visible document owned by Client A; no URL is issued for Client B or Client A's hidden document.
- Client A's invoice query returns only Client A's invoice and includes the explicit `client_id` filter.
- Client A's project query returns only Client A's project and includes the explicit `client_id` filter.
- Route contracts retain client ownership checks for project detail, invoice listing, document listing and receipt access.
- Project workspace detail checks both the requested project ID and caller client ID.
- Storage RLS contract binds the exact storage object to a visible document row and the authenticated client profile.

The new script is registered in the standard `npm test` chain.

## Findings from source review

- Client profile identity resolution sets the selected client portal's `id` to the canonical `client_profiles.id`; `clientId` is also populated with that profile ID. Current project and invoice listing routes pass the selected client profile ID.
- Client invoice listing is filtered by `client_id`.
- Project detail and workspace message routes check the project against the authenticated client ID before returning or mutating client-visible messages.
- Receipt access requires matching payment owner, invoice owner and client record identity for non-admin callers.
- Client document listing filters by client ID and visible status before signing 15-minute URLs.
- Existing Storage RLS requires an exact metadata row, visible flag, client folder and authenticated user match.

These source checks are not a substitute for applying the deferred migration or testing against a real production database.

## Validation status

- Test source and package diff inspected.
- No local checkout/test execution available; no local pass is claimed.
- Exact-head CI pending.
- PR is draft and must remain unmerged until CI passes and review is complete.

## Safety

- No production database writes, SQL, migrations, RLS, grants, Auth or Storage changes.
- No signed URLs were generated against real storage; test uses a mock storage client.
- No customer data, emails, payments, secrets, backups, restores or deployments were accessed or changed.
- Migration repair 0001–0013 remains deferred. Backups remain paused. Vercel Hobby and Supabase Free constraints remain unchanged.
