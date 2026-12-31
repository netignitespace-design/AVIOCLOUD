# AVIO CLOUD Readiness Audit — 19 December 2026

## Scope and safety

Read-only inspection of the current `main` source. No local checkout/test runner or live provider execution was available in this run. No production SQL, migrations, deployment, payment transaction, payout, customer email, invitation, backup, restore, plan change, or secret-value access was performed. Legacy migration repair 0001–0013 remains deferred.

## Source evidence

- `server/emailService.ts` (blob `a9619961dbb590384dd98e4d69ddbbb562bf2d50`): `deliverQueuedEmail` conditionally claims pending/failed rows by changing status to processing and incrementing attempts. Provider success and failure updates are filtered by `id` only, not by the claim generation. `processEmailOutbox` resets processing rows older than ten minutes to pending. A slow worker can therefore finish after recovery/reclaim and overwrite the newer worker's state. This is a confirmed stale-worker fencing defect.
- The same email worker selects a row before claiming it, then performs a conditional status update. That claim prevents two workers from both winning the pending/failed transition, but does not fence later completion. Resend idempotency is useful but does not protect database state ownership.
- `server/paystackPaymentGateway.ts` (blob `65b0b17be0e36c3f66faadc4047699702a82bc33`): a static sandbox fallback signing value is used by webhook verification when no configured webhook or Paystack secret exists outside production. It is explicitly excluded in production, so this is not a confirmed production-secret exposure. It is still undesirable shared test signing material; recommend fail-closed behaviour requiring an explicit test secret.
- Paystack webhook verification computes HMAC-SHA512 over the raw body and uses timing-safe comparison. It accepts a list of configured secrets for rotation. Confirm route middleware preserves the raw body and test signature mismatch, altered body, missing configuration, and rotation cases.
- `server/paystackRoutes.ts` (blob `c2a7822ed5323930abb79898e19e23ac0180f1b1`): payment confirmation is queued after settlement in a try/catch; email failure is intentionally not allowed to reverse a confirmed payment.
- `server/portalRoutes.ts` (blob `b5c6416996d0462e1e92c381f62d26d5c323110c`): portal route module imports role/auth and client data access helpers, including invoices, projects, documents, affiliate commissions and payouts. This file-level inspection alone does not establish route-by-route authorization correctness; cross-role and cross-client tests remain required.
- `vercel.json` (blob `8d2128008a111320f9927c757a1a27c829361089`): one daily cron at 06:00 UTC, API rewrite, standard security headers, and `git.deploymentEnabled=false`. No Content-Security-Policy is configured. Assess CSP compatibility with Paystack checkout and application assets before proposing one. Configuration does not prove cron execution.
- `package.json` (blob `10fc81745d67e3bd1c69f4112ac7e2db427ebd35`): validation scripts include TypeScript, a long serial regression chain, and Vite build. The test script covers payment, portal, affiliate, CRM, Resend webhook, cron and Website Studio source/contract areas. It does not include a dedicated stale-worker fencing test in the listed chain.

## Findings and actions

### High — Resend outbox stale worker can overwrite newer state

Fix proposal: use the incremented attempt count as a fencing generation if schema semantics and tests confirm it is monotonic and safe; otherwise use a claim token requiring a schema change (not authorized). Every success/failure/configuration update after claim must include both row ID and claimed generation/status and verify exactly one row was updated. Recovery must invalidate the old generation atomically. Add deterministic tests for concurrent claim, slow success after recovery, slow failure after recovery, worker crash/recovery, and newer claim winning.

No application code was changed in this run.

### Medium — Static sandbox webhook signing fallback

Remove the shared fallback and require explicit sandbox signing configuration. Add tests proving missing test secret fails closed, configured test secret validates, production remains fail-closed, and rotation supports configured keys. Do not expose secret values in logs or documentation.

No application code was changed in this run.

### Medium — Webhook event ordering

Review Resend webhook event persistence and status transition for concurrent/out-of-order delivery. Confirm unique event identity and make state transitions monotonic/atomic. Any required database function or migration needs separate authorization.

### Medium — CSP absent

Perform a source asset and provider dependency inventory first. Propose a report-only CSP and browser acceptance plan before enforcing it. Do not change production headers without review and authorization.

## Outstanding audit gates

1. Run exact-head `npm run typecheck`, `npm test`, and `npm run build` in a controlled local/CI branch environment; no fresh execution evidence was available for this run.
2. Reproduce and diagnose the two previously reported Website Studio E2E failures; historical CI evidence is not current-head evidence.
3. Test Paystack webhook raw-body preservation, HMAC tampering/replay, concurrent settlement, amount/currency/reference mismatch, and refund/reversal reconciliation using mocks only.
4. Test client invoice/project/document object-level access, signed URL issuance/expiry, and negative cross-client access.
5. Inspect affiliate attribution uniqueness, commission reversals, payout idempotency, authorization and accounting reconciliation.
6. Test CRM reminder duplicate prevention, assignment races, time-zone boundaries and cron partial failure.
7. Test Resend worker fencing, webhook ordering, retry exhaustion and provider timeout behaviour.
8. Inspect live RLS, function grants/search paths and Storage policies read-only; no fresh live Supabase Advisor query was executed in this run.
9. Verify Vercel Hobby cron execution history and runtime limits without changing configuration.
10. Complete launch checklist and require exact-head CI plus controlled browser acceptance before sign-off.

## Validation evidence

- GitHub source files were fetched successfully from the repository default branch; blob SHAs are recorded above.
- No test suite, TypeScript check or production build was executed in this run.
- No live Supabase schema/Advisor or Vercel runtime query was executed in this run.
- No code fix or production change is claimed.

## Release decision

**NOT READY / NOT SIGNED OFF.** The Resend stale-worker fencing defect is the immediate engineering priority. Keep Vercel Hobby and Supabase Free; backups remain paused; no deployment; no production SQL/migrations; do not repair migration history 0001–0013.
