# AVIO CLOUD Readiness Audit — 15 December 2026

Repository: `netignitespace-design/AVIOCLOUD`  
Reviewed default-branch source baseline: latest commit surfaced by GitHub commit search, `4ba307ef12d11126784be8f448cbfae7ce566a17`.  
Supabase project: `pplamrgldcnslslmhdoo` (read-only Advisor inspection).  
Status: **NOT RELEASE-APPROVED**.

## Scope and safety

Read-only inspection of current default-branch source and Supabase Advisor output. No application code, production database, provider settings, payment, email, invitation, backup, or deployment changes were made. No secret values were inspected or copied. Vercel Hobby and Supabase Free remain the operating constraints. Migration-history repair for 0001–0013 remains deferred.

## Verified evidence

### Repository source

- `package.json` defines `typecheck`, `build`, and a broad sequential `test` script covering Paystack financial integrity/security, CRM, portal authentication/rate limits, affiliate auth/settings, Resend webhook lifecycle, cron, recurring billing, and Website Studio.
- The test script was inspected but **not executed in this run**. No fresh exact-head CI result was obtained; historical CI must not be treated as current validation.
- `vercel.json` has Git deployment disabled and one daily cron entry at 06:00 UTC for `/api/cron/run-daily-operations`. This is configuration evidence only; successful scheduled execution and Hobby runtime behaviour were not verified.
- Security response headers include nosniff, frame denial, strict referrer policy, a restrictive Permissions Policy, and HSTS. No Content-Security-Policy header is configured. Assess CSP compatibility with Paystack InlineJS and current asset origins before adding one.
- `portalRoutes.ts` resolves admin/client/affiliate memberships from Supabase identity-linked records, performs direct role lookups concurrently, and has guarded legacy email-linking logic. No adversarial browser/API test was run in this audit.
- `paystackRoutes.ts` uses authenticated initialization/verification routes and a public webhook endpoint. Checkout and settlement logic uses server-side invoice data and provider verification. No provider calls or transactions were performed.
- `paystackPaymentGateway.ts` verifies webhook signatures using HMAC-SHA512 against configured signing/secret keys and compares candidate signatures. A static sandbox-only fallback is present for non-production when no configured webhook secret exists. It is not used in production, but should be removed or made explicitly test-configurable to avoid shared test-environment signing material.
- `supabasePortalService.ts` records affiliate attribution with a unique-constraint race fallback, and routes commission reversals and manual EFT payout recording through atomic database RPCs with idempotency keys. Full SQL function body/permissions and end-to-end accounting tests remain required.
- `emailService.ts` queues messages with idempotency keys, conditionally claims pending/failed rows, sends the same provider idempotency key, and recovers processing rows older than ten minutes. Success/failure updates after provider calls are filtered by row ID but do not include a claim-generation/lease token. A slow original worker can therefore finish after stale recovery and a second claim; provider idempotency reduces duplicate delivery risk, but state ownership is not fenced. Add a deterministic concurrency test and use a claim token/conditional status transition before changing this logic.
- Existing Resend webhook tests cover event matching, delivery status progression and duplicate handling, but the inspected test does not exercise worker claim/recovery concurrency.

### Live Supabase Advisor (15 Dec 2026)

- Security: 11 `rls_enabled_no_policy` informational findings; 4 authenticated SECURITY DEFINER execution warnings; 1 leaked-password protection warning.
- Performance: 6 unindexed foreign-key findings; 72 unused-index observations; 23 multiple-permissive-policy warnings.
- Health: zero lints returned.
- The eleven no-policy tables were previously verified to have no direct `anon` or `authenticated` table privileges; retain the server-only design and re-check effective grants when schema changes.
- Multiple permissive policies are not automatically an access-control defect. Inspect the policy predicates and combine only where semantic equivalence is proven.
- Do not drop unused indexes based only on Advisor observations; several support payments, affiliate, recurring billing, and operational lookups.
- Leaked-password protection remains an Auth hardening item; availability/configuration constraints need confirmation before any setting change.

Advisor remediation references:
- [RLS enabled without policy](https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy)
- [Authenticated SECURITY DEFINER execution](https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable)
- [Leaked-password protection](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection)
- [Unindexed foreign keys](https://supabase.com/docs/guides/database/database-linter?lint=0001_unindexed_foreign_keys)
- [Unused indexes](https://supabase.com/docs/guides/database/database-linter?lint=0005_unused_index)
- [Multiple permissive policies](https://supabase.com/docs/guides/database/database-linter?lint=0006_multiple_permissive_policies)

## Findings requiring follow-up

| Priority | Finding | Required evidence / action |
|---|---|---|
| Critical | Cross-client portal/document isolation | Negative tests for invoice, project, document metadata, object paths and signed URL issuance |
| High | Resend stale-worker race | Deterministic slow-send + lease-expiry + second-worker test; claim-token fencing proposal |
| High | Paystack webhook replay/concurrency | Mocked HMAC, raw-body mutation, replay, duplicate and concurrent settlement tests |
| High | Affiliate financial lifecycle | Inspect atomic payout/reversal SQL, actor authorization, idempotency conflict, partial reversal and commission-to-payout reconciliation |
| High | Portal membership boundaries | Cross-role and inactive/deactivated account tests; verify no email-based account takeover |
| Medium | SECURITY DEFINER warnings | Reconfirm function definitions, search_path, grants, identity scoping and RPC negative tests |
| Medium | Six unindexed Website Studio FKs | Determine query patterns and write a reviewed source-only migration proposal; do not apply it |
| Medium | CSP | Inventory actual script/connect/image/font origins; propose report-only policy first |
| Medium | Vercel cron | Verify protected endpoint auth, execution logs, timeout/retry behaviour and overlap/idempotency |
| Final | Exact-head CI and release gate | Run typecheck, full test suite and production build on exact reviewed SHA; browser acceptance remains separate |

## Next execution plan

1. Obtain exact current main SHA, PR #88 state and exact-head CI status.
2. Inspect webhook signature handling and settlement-lock implementation in full; add only mocked tests for replay and concurrency.
3. Add deterministic Resend worker-lease concurrency coverage before modifying worker state transitions.
4. Inspect SQL definitions and grants for affiliate payout/reversal RPCs and the four flagged privileged functions.
5. Complete cross-client portal and Storage negative authorization tests.
6. Assess CSP and six foreign-key index candidates without production SQL.
7. Verify cron protection and operational history; complete the launch checklist.

## Release and change control

No deployment, merge, production SQL/migration, payment, refund, payout, customer email, invitation, secret access, backup/restore, plan upgrade, or provider configuration change was performed. No tests were executed in this run. No code fix is claimed. Migrations 0001–0013 remain deferred. Production release remains blocked pending the critical/high verification items above.
