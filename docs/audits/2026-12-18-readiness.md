# AVIO CLOUD readiness audit — 18 December 2026

## Scope and safety
Read-only inspection of repository `main` and connected Supabase project. No local test runner was available in this run. No production writes, SQL, migrations, payment calls, customer emails, backup/restore, secret reads, merges or deployments were performed. Vercel Hobby and Supabase Free remain constraints. Migration repair 0001–0013 remains deferred.

## Verified source findings

### Resend outbox ownership — confirmed defect
Inspected `server/emailService.ts` at blob `a9619961dbb590384dd98e4d69ddbbb562bf2d50`.
- Claim update changes status and increments attempts, but returns only the row ID.
- Success and failure updates filter only by ID, not by claim generation.
- Stale recovery changes processing rows to pending based on updated_at older than ten minutes.
- Therefore a slow prior worker can finish after recovery/re-claim and overwrite the newer worker's state. The prior audit's concern is confirmed by current main source.
- Fix should use a fencing generation/claim token and conditional completion/failure; avoid schema migration if a safe existing monotonic generation can be proven. Add deterministic stale-success, stale-failure, recovery, concurrent-claim tests before implementation.

### Resend webhook event ordering
- Handler performs duplicate lookup, reads current outbox delivery status, inserts event and then updates status in separate operations.
- Unique event ID helps deduplicate inserts, but concurrent/out-of-order events can race between status read and update.
- Add concurrency and event-order tests; ideally use an atomic database operation only after separately authorized migration review. No production SQL is proposed here.

### Paystack webhook signing fallback — confirmed source constant and use
Inspected `server/paystackPaymentGateway.ts` at blob `65b0b17be0e36c3f66faadc4047699702a82bc33`.
- A static sandbox fallback signing string is defined in source.
- `verifyPaystackWebhook` selects configured webhook secret, then Paystack secret key, then this fallback when NODE_ENV is not production.
- It is not used in production according to the branch condition, but a shared predictable sandbox signing value is unnecessary and should be removed. Require explicit non-production test secret; fail closed when absent. Add signature tests for missing secret, correct HMAC, tampering and rotation.
- This is not evidence of a production secret leak. No secret values from Vercel were accessed or copied. No webhook was submitted.

### Website Studio CI issue
- Latest previously surfaced failing browser run #923 reported two failures in `tests/e2e/website-studio.spec.ts`: Contact page deletion did not remove the page from the list; revision conflict UI did not show the expected unsaved-changes indicator.
- Current test source at blob `a34189c977166e0c7958a0df1c7e6d7fbcf80266` asserts deletion from the list and checks the DELETE request; it also contains expected schema-extension-unavailable handling.
- The run #923 is historical evidence, not a fresh run on today's main head. Need retrieve its exact job logs and compare against current test/application commits before changing assertions.

## Supabase observations
Connected project was identified as Avio Cloud, ref `pplamrgldcnslslmhdoo`, status ACTIVE_HEALTHY, PostgreSQL 17.11. Fresh Advisor responses were retrieved on 18 December 2026:
- Health advisor: no lints.
- Performance advisor continues to report multiple permissive policies (23) and many unused-index observations. Treat OR-composed admin/self-service policies as authorization-sensitive; do not consolidate mechanically. Do not drop indexes from usage counts alone.
- Security advisor response was retrieved, but the full result was not retained in this report; prior verified findings (46/46 public tables RLS enabled, 11 policy-free tables with no browser-role table privileges, four authenticated SECURITY DEFINER helpers) require a fresh exact detail review before being called current.
- No SQL was executed.

## PR and validation state
- PR #91 is open, draft, unmerged; GitHub now reports mergeable=true. It is documentation-only. Its base SHA is `4ba307ef12d11126784be8f448cbfae7ce566a17`; head SHA `deaab012d4d4cafaee3640d3971626315677aac0`.
- No fresh local TypeScript, regression, browser or production build was run.
- The previously recorded CI #923 must not be represented as current exact-head validation.
- No new application-code PR is justified until concurrency behavior is covered by tests.

## Remaining gates / next actions
1. Add Resend claim fencing and regression tests in repository code; validate worker ownership under stale completion and retry.
2. Remove sandbox static signing fallback; require explicit test secret and add webhook signature tests.
3. Fix Website Studio page-delete and revision-conflict behavior based on current-head repro, not weakened assertions.
4. Test Paystack replay/concurrent settlement with mocks only; no provider transactions.
5. Test cross-client invoice, project and document/signed-URL isolation.
6. Complete affiliate attribution, commission reversal and payout accounting/authorization tests.
7. Test CRM reminder duplication, claim/retry and cron idempotency.
8. Verify Vercel cron execution history and current deployment configuration without reading secret values.
9. Complete exact-head CI and release checklist.

## Release decision
NOT READY. No production action is authorized by this audit. Stop before any production SQL/migration, payment/payout, customer email, backup/restore, or deployment. Keep all plans and paused backup state unchanged.
