# AVIO CLOUD Readiness Audit — 14 December 2026

**Mode:** read-only source/provider audit. **Release status:** NOT APPROVED.  
**Constraints honored:** Vercel Hobby and Supabase Free; no deployment, backup activity, upgrades, production SQL/migrations, payment transactions, customer emails, or secret-value access. Migration repair 0001–0013 remains deferred.

## Evidence collected this run

### Repository
- Read current default-branch files through GitHub: `package.json`, `server/paystackRoutes.ts`, `server/emailService.ts`, `server/portalRoutes.ts`, `vercel.json`, and `docs/PROJECT_MASTER.md`.
- Current package scripts define `build` as `tsc --noEmit && vite build`; `test` runs a long serial TSX regression chain covering Paystack, financial integrity, CRM, portal auth/rate limits, affiliate auth, Resend webhook lifecycle, cron, recurring payments, Website Studio and CMS.
- No fresh local execution was available in this run. Historical CI claims in older project notes are not treated as current test evidence.
- `vercel.json` still disables Git deployments and defines one daily cron at 06:00 UTC (`/api/cron/run-daily-operations`). Configuration was inspected; cron execution history and runtime success were not verified.
- Supabase Edge Function inventory returned empty. This does not mean there are no serverless API routes on Vercel.

### Supabase live read-only observations
Project `pplamrgldcnslslmhdoo` is ACTIVE_HEALTHY, PostgreSQL 17.11, eu-north-1.
- Security Advisor observed 11 RLS-enabled tables with no policies: `api_rate_limits`, `email_delivery_events`, `email_outbox`, `portal_invitations`, `recurring_payment_attempts`, `service_agreements`, `service_payment_authorizations`, `website_assets`, `website_page_revisions`, `website_pages`, `website_sites`. Prior direct privilege inspection reported no anon/authenticated table privileges for these server-only tables; recheck grants if access architecture changes.
- Four authenticated-executable SECURITY DEFINER functions remain flagged: `commission_payment_is_settled(uuid)`, `get_current_affiliate_id()`, `get_current_client_id()`, `is_admin()`. Prior code/definition inspection reported pinned search paths and identity-scoped checks. Advisor warning alone is not proof of exploitability; keep caller/role tests and review EXECUTE grants.
- Leaked-password protection remains disabled. Do not upgrade plan under current constraint.
- Performance Advisor currently reports six unindexed Website Studio foreign keys: created_by/updated_by references on website_assets, website_page_revisions, website_pages and website_sites. Treat as candidate source-only migration work; do not apply production SQL.
- Advisor reports 72 unused indexes and multiple permissive policy warnings. Do not drop indexes or consolidate policies without workload and semantic review.
- Edge Functions inventory returned none.

### Source-level observations
- `server/paystackRoutes.ts` imports authoritative Supabase settlement, checkout-session, recurring-attempt and notification operations; the inspected initialization/verification path has previously documented server-side amount/ownership validation. This run did not execute webhook replay or concurrent-settlement tests. No transactions initiated.
- `server/emailService.ts` queues before delivery with idempotency key, conditional worker claim, retry metadata and provider idempotency header. A concern to test: fixed processing-lease recovery can overlap a genuinely long provider request; verify the actual stale-processing recovery path and lease extension/timeout assumptions before changing it. No email sent.
- `server/portalRoutes.ts` resolves admin/client/affiliate memberships concurrently from Supabase and retains ownership-conflict checks. This is source inspection, not proof of all endpoint-level access boundaries.
- `vercel.json` contains baseline security headers (nosniff, frame denial, strict referrer policy, restrictive permissions policy, HSTS). CSP is not present in the inspected header list; assess whether a nonce/hash-compatible CSP can be introduced without breaking InlineJS, Vite assets or portal integrations.
- `package.json` uses npm script commands and dependencies but the project master has historical Bun lockfile/package-manager references. Confirm the canonical lockfile and CI install path before dependency updates.

## Prior findings retained (not newly retested)
- Client document Storage policy was previously inspected and appeared to enforce client ownership, client-visible status, bucket/path binding and admin-only writes. Signed URL issuance and cross-client negative tests remain unverified.
- PR #88 was previously reported open/draft with mergeability blocked; this run did not obtain a fresh PR snapshot, so do not treat that state as current.
- Earlier reports describe hardening for invoice ownership, client project visibility, Resend recovery, affiliate attribution and CRM reminders. Those are historical claims until exact current-head diffs/tests are reviewed.
- Project Master contains older status statements and audit snapshots (November 2026). Treat provider state and current source as authoritative, and update stale status sections only after evidence.

## Outstanding release gates
1. Run the complete regression suite and production build against the exact current main SHA in a safe CI/local environment; record exact commit and results.
2. Exercise negative cross-client document access, signed URL expiry/revocation, invoice/project ownership, admin/client/affiliate role-conflict cases.
3. Test Paystack webhook signature rejection, replay/idempotency, amount/currency mismatch, duplicate and concurrent settlement, refund/reversal reconciliation using mocks or approved test mode only.
4. Complete affiliate commission accrual, reversal, payout batch/idempotency and failed-payout reconciliation review; no payout execution.
5. Test Resend duplicate enqueue, simultaneous worker claim, long-running delivery vs stale recovery, provider timeout, webhook replay and max-attempt exhaustion with mocks.
6. Test CRM reminder duplicate prevention, timezone boundaries, assignment changes, retry and idempotent completion.
7. Verify Vercel Hobby cron execution history and runtime limits without triggering production jobs; inspect logs only.
8. Review six missing Website Studio FK indexes and CSP feasibility as repository-only proposals. No production migrations.
9. Complete launch checklist: current deployment/source SHA alignment, browser/mobile acceptance, Paystack test-mode proof, Resend domain/webhook verification, cron reliability, incident/rollback plan and unresolved security risk acceptance.

## Actions this run
- Read-only GitHub source inspection and Supabase Advisor/Edge Function queries.
- No code changes, PRs, merges, deployments, database changes, backup activity, transactions, emails, or secret inspection.
- Fresh local tests were not run; no CI run was retrieved for the current head.

## Project-lead decision
Do not approve launch. Prioritize exact-head CI evidence and adversarial authorization/payment/email concurrency tests. Keep all production changes gated by separate explicit authorization.