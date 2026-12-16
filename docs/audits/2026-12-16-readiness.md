# AVIO CLOUD Readiness Audit — 16 December 2026

Repository: `netignitespace-design/AVIOCLOUD`
Audit mode: read-only source and provider inspection
Release status: **NOT CLEARED**

## Evidence collected

- Retrieved current `main` source for `server/emailService.ts`, `server/paystackRoutes.ts`, `server/paystackPaymentGateway.ts`, `scripts/test-resend-webhook-lifecycle.ts`, `scripts/test-daily-cron-schedule.ts`, `vercel.json`, `package.json`, and `docs/PROJECT_MASTER.md`.
- Retrieved fresh Supabase Security and Performance Advisor observations for project `pplamrgldcnslslmhdoo` at 2026-12-16 10:23 UTC.
- Supabase project reports ACTIVE_HEALTHY, PostgreSQL 17.11.
- No secrets or secret values were read.

## New high-priority finding: Resend outbox lease is not fenced

In `server/emailService.ts`, `deliverQueuedEmail` claims a row by changing status from pending/failed to processing. `processEmailOutbox` resets processing rows older than ten minutes to pending. The original worker's success and failure updates subsequently filter only by row ID, not by an ownership token or processing generation.

Consequences:
- A slow first worker can finish after stale recovery and overwrite the newer worker's state.
- A late failure from the first worker can return a row to pending while another worker is still sending.
- Provider idempotency keys reduce duplicate provider acceptance but do not protect the outbox state machine from stale-worker writes.

Recommended repo-only fix: add a claim token/generation or lease identifier; require it in success/failure compare-and-set updates; make stale recovery rotate/invalidate the token; test slow-success-after-recovery, slow-failure-after-recovery, concurrent claim, and crash recovery. Do not implement until the test can model conditional updates correctly. No production schema change is authorized.

## Resend webhook observations

The webhook handler first looks up a provider event ID and then inserts it, tolerating unique-violation duplicates. This is protected by the unique constraint if present, but the read-before-insert is not itself atomic. The event status rank is checked using a previously read outbox state and then updated by ID; concurrent out-of-order events can race. Add deterministic concurrency tests and consider an atomic database-side monotonic update. Do not change production SQL.

Existing `scripts/test-resend-webhook-lifecycle.ts` tests ordinary delivery, delayed, bounce, complaint and duplicate-event sequences. Its mock is sequential and does not model concurrent workers, stale leases or concurrent event ordering. It is not evidence that those races are covered.

## Paystack source observations

- `server/paystackRoutes.ts` uses authoritative invoice values and server-side verification paths; source review is not a transaction test.
- `server/paystackPaymentGateway.ts` supports a local test-only checkout URL fallback when not production and not live mode; production/live mode fails closed if a hosted authorization URL is absent.
- No charge, refund, payout, live webhook, or provider transaction was initiated.
- Continue mocked tests for webhook HMAC/raw-body tampering, replay, duplicate reference, amount/currency mismatch, concurrent settlement, refund and reversal reconciliation.
- Prior report's claim of a hardcoded sandbox webhook signing-secret fallback was **not independently substantiated in this run**; do not treat that claim as verified.

## Fresh Supabase Advisor snapshot

Security:
- 11 RLS-enabled tables without policies: service-only candidates previously inspected; continue verifying effective grants and service-role boundaries.
- 4 authenticated-executable SECURITY DEFINER functions: `commission_payment_is_settled(uuid)`, `get_current_affiliate_id()`, `get_current_client_id()`, `is_admin()`. Prior source/permission inspection found identity-scoped checks and pinned search paths; keep them under negative authorization tests rather than revoking blindly.
- Leaked-password protection disabled (plan limitation previously recorded).

Performance:
- 6 unindexed foreign keys, all in Website Studio creator/updater references.
- 72 unused-index observations. Do not drop indexes based only on advisor usage counters, especially payment, webhook, affiliate and CRM indexes.
- 23 multiple-permissive-policy warnings remain from prior observations; no policy changes made.

Advisor remediation references:
- https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy
- https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable
- https://supabase.com/docs/guides/database/database-linter?lint=0001_unindexed_foreign_keys
- https://supabase.com/docs/guides/database/database-linter?lint=0005_unused_index

## Vercel Hobby reliability

- `vercel.json` defines one daily cron at `0 6 * * *` for `/api/cron/run-daily-operations`.
- Repository config sets Git deployment to disabled.
- Existing `scripts/test-daily-cron-schedule.ts` asserts the combined daily worker, its bounded email batch, renewals, direct-order fulfillment, CRM reminders and cron authentication.
- Config/source tests do not prove the scheduled invocation succeeded in production. Runtime execution history remains unverified in this run.

## Test evidence and limitations

- Inspected test source and package scripts only.
- Did not execute a fresh local test suite, typecheck or build.
- Existing Resend lifecycle test covers sequential state transitions but not the concurrency race above.
- No fresh exact-head CI result was established.
- No PR mergeability refresh was established.

## Outstanding release gates

1. Implement and test fenced Resend outbox claims in repository code only.
2. Add concurrent/out-of-order Resend webhook tests and ensure monotonic delivery state.
3. Complete Paystack mocked webhook replay and concurrent settlement tests.
4. Complete cross-client invoice, project, Storage object and signed-URL negative tests.
5. Verify affiliate attribution uniqueness, commission reversal, payout locking and reconciliation.
6. Test CRM duplicate reminder prevention and assignment/stage concurrency.
7. Verify actual Vercel cron execution history and Hobby runtime behaviour.
8. Review six Website Studio FK index candidates using query plans/workload evidence.
9. Complete exact-head CI and launch checklist.

## Safety

No deployment, promotion, production SQL/migration, payment transaction, refund, payout, customer email, invitation, backup/restore, plan upgrade or PR merge was performed. No secrets were accessed or copied. Vercel Hobby and Supabase Free remain unchanged. Backups remain paused. Migration repair 0001–0013 remains deferred.
