# AVIO CLOUD — Resend delivery reliability hardening

**Date:** 22 December 2026  
**PR:** [#97 — fix(resend): harden outbox workers and webhook transitions](https://github.com/netignitespace-design/AVIOCLOUD/pull/97)  
**Branch:** `fix/resend-delivery-reliability-2026-12-22`  
**Base:** `main` at `4ba307ef12d11126784be8f448cbfae7ce566a17`  
**Application/test source head before documentation:** `9d8fde39b4673a0e2cc9dd4f53fdcba94cddb1a0`.

## Scope

This standalone PR salvages only the Resend delivery-reliability work from the broader draft candidate, so it can receive the repository's normal pull-request CI against `main`.

## Source changes

- Worker claims remain conditional on pending/failed status and due retry time.
- Claim timestamp fencing prevents a stale worker from overwriting a newer worker's success or failure state.
- Duplicate idempotent enqueue does not bypass the existing retry schedule.
- The bounded worker recovers abandoned processing leases and handles legacy null retry timestamps.
- Resend webhook status reconciliation now uses compare-and-set on the observed `delivery_status` and `updated_at`, re-reads after conflicts, preserves severity precedence, and returns an error after five unresolved conflicts so provider delivery can retry.
- Existing event ID deduplication and replay repair are preserved.
- No schema change or migration is required.

## Regression coverage

- Prevent future-due messages from being sent early.
- Verify due and null-scheduled rows can be claimed and delivered.
- Verify duplicate enqueue does not bypass retry schedule.
- Verify stale worker success and failure cannot overwrite a newer worker state.
- Verify abandoned processing leases are recovered without exceeding attempt limits.
- Verify delivered, delayed, bounced and complained event precedence.
- Simulate lower-priority and higher-priority concurrent webhook races.
- Verify duplicate event replay repairs a prior partial reconciliation without inserting a second event.

The new outbox hardening test is registered in the standard `npm test` chain.

## Validation

- Exact PR diff compared against current `main`; scope is four application/test files before documentation.
- CI workflow in `main` triggers on pull requests targeting `main`; this standalone PR is intended to run the normal validation pipeline.
- No local checkout or test runtime was available in this session; no local test pass is claimed.
- Exact-head GitHub Actions result must be checked after PR creation and after the final documentation commit.

## Safety

- No Resend API request or real email was sent.
- No production database writes, SQL, migrations, RLS, grants, Auth or Storage changes.
- No provider settings or secrets accessed.
- No payments, refunds, payouts, customer emails, invitations, backups, restores or deployments.
- No PR merge or branch deletion.
- Migration repair 0001–0013 remains deferred. Backups remain paused. Vercel Hobby and Supabase Free constraints remain unchanged.
