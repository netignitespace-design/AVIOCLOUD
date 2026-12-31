# AVIO CLOUD readiness audit checkpoint

**Date:** 31 December 2026  
**Base:** `main` at `5199dc712b5a347705ef4f0f7dbe2730ab495e79`  
**Mode:** Read-only production metadata inspection and repository/PR review. No deployment, database SQL, migration, backup, payment, payout, email, secret, or provider-setting action.

## Current findings

### Security and database boundaries
- Supabase project `Avio Cloud` is reported `ACTIVE_HEALTHY`.
- The current Supabase security checks completed with **zero critical findings**.
- Warning: leaked-password protection is disabled. Owner decision/configuration change is required; not changed here.
- Four public-schema SECURITY DEFINER RPCs are executable by `authenticated`: `commission_payment_is_settled(uuid)`, `get_current_affiliate_id()`, `get_current_client_id()`, and `is_admin()`. This is not automatically exploitable, but each function needs source-level review of its body, pinned search_path, explicit grants, and caller authorization. No grants/functions were changed.
- Supabase reported 22 multiple-permissive-policy performance warnings across admin, affiliate, checkout, client, invoice, project, payment, notification and service tables. These are performance/maintainability warnings, not proof of an authorization bypass. Policy consolidation must be tested before any database change.
- The inspected public application tables returned by the table inventory showed RLS enabled. This is not a complete proof of policy correctness: grants, policy expressions, storage policies and cross-tenant behaviour still require a controlled source/test review.
- Supabase reported no Edge Functions in the project at this check.
- No production SQL was run. Migration versions 0001–0013 remain deferred.

### Paystack
- Draft PR #155 contains source and regression coverage for timestamp-bound `Paystack-Signature` HMAC-SHA512 verification, 300-second tolerance, rotation candidates, raw-body verification, constant-time comparison and legacy-header handling.
- PR #155 is still draft/unmerged. Its description says an earlier rebased code head passed regression tests, TypeScript and Vite build; exact current PR-head validation and owner confirmation of production webhook-signing-secret readiness remain outstanding.
- No transaction, refund, charge, payment setting or secret was accessed or changed.

### Client portal, CRM and document access
- No new authenticated browser or cross-tenant test evidence was obtained in this run.
- Portal auth, invoice/project ownership and private document access remain release-critical acceptance areas. Existing project tests and remediation records are not treated as live browser verification.
- CRM source-of-truth and stage-history behaviour remain subject to code/test review; no live records were modified.

### Affiliates
- Draft PR #113 addresses missing/invalid bank-detail payout gating and gross-versus-net clawback preview reconciliation. It remains unmerged; the PR states exact-head CI is pending and no local test execution was available at its last recorded checkpoint.
- No commission, payout, reversal, bank transfer or banking data was accessed or changed.

### Resend / outbox
- Prior repository audit records identify a stale-worker ownership/fencing risk in the email outbox. This run did not revalidate the implementation or send mail.
- Resend's current public documentation confirms webhook delivery uses exponential retries and supports manual replay; its Email API supports idempotency keys. These provider features do not replace application-side outbox claim fencing, duplicate-send protection and event deduplication.
- Source-level outbox/retry review and regression tests remain outstanding.

### Performance and reliability
- Supabase performance checks completed and returned 22 multiple-permissive-policy warnings; no health warnings were returned.
- Open PR #154 records a public-entry bundle reduction from 618.73 kB to 276.36 kB (gzip 179.27 kB to 82.76 kB) on its prior validated source head. The PR remains draft and requires exact-head revalidation.
- GitHub Actions runner allocation and Playwright browser execution have been recurring validation constraints in current PR records. Do not count test discovery or an older preview as browser acceptance.

## Repository work and test evidence
- Reviewed current main operating guardrails in `AGENTS.md` and the Project Master.
- Reviewed open PRs #113, #154, #155, #173, #174 and #175. Website Studio PRs #173–#175 are draft and stacked; their recorded merge order and browser-validation caveats must be preserved.
- No application source changes were made in this checkpoint. No tests/build were run; this is a documented read-only checkpoint, not a code-validation pass.

## Outstanding blockers / next steps
1. Review the four exposed SECURITY DEFINER function bodies and actual EXECUTE grants from repository source; propose narrowly scoped code/database remediation only after proving intended callers.
2. Decide whether to enable leaked-password protection; requires an owner-approved Supabase Auth setting change.
3. Review RLS and storage policies for client, invoice, project, deliverable and document cross-tenant isolation; add executable negative tests without touching production data.
4. Revalidate Paystack webhook PR #155 at its exact current head; keep transactions untouched and obtain explicit confirmation of webhook signing-secret readiness before any release.
5. Revalidate affiliate payout PR #113 and its integer-cents/clawback cases; no payout actions.
6. Inspect and test outbox worker fencing, retry scheduling, idempotency and webhook event deduplication; do not send emails.
7. Re-run relevant local regression/typecheck/build suites when an isolated build environment is available; execute Playwright only in a browser environment with required dependencies.
8. Keep the launch checklist blocked on authenticated browser acceptance, cross-tenant document tests, provider configuration verification and owner go/no-go.

## Safety boundary
Vercel Hobby and Supabase Free remain the target. Backups remain paused. No deployment or production mutation is authorised by this audit. No secret values or customer/affiliate personal data are included.
