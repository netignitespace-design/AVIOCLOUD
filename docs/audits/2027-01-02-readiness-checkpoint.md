# AVIO CLOUD readiness audit checkpoint

**Date:** 2 January 2027  
**Mode:** Read-only production inspection plus safe repository-only correction.  
**Safety:** No deployment, production SQL, migration, backup, payment, payout, customer email, secret-value access, Vercel setting change or Supabase Auth setting change.

## Repository and release state

- Repository: `netignitespace-design/AVIOCLOUD`.
- Current `main` release baseline used by Website Studio PR #185: `5199dc712b5a347705ef4f0f7dbe2730ab495e79`.
- PR #185 is open/draft, 378 commits ahead of main and 0 behind at the inspected comparison. Its exact-head CI run #1904 completed TypeScript validation and the full regression script successfully; Playwright browser smoke tests were still running at the last check. Production build had not started.
- PR #186 is open/draft and targets the PR #185 integration branch. Its CI run #1908 failed in the regression suite at `scripts/test-website-builder-contract.ts:157`: the static contract expected the old global-part palette condition after the Site category was introduced.
- Corrected the Site palette condition so the NavigationLink block remains available only while editing a global header/footer, and updated the contract assertion to match the category-aware implementation. Commits: `88ec124e6c63d39d1de5b0e928f3e5178d3a9ac4` and `a249ab36c89d4f780ec9fa2b9f8e92972da7edad`. The corrected exact head has not yet produced a new CI run; do not treat the correction as validated until CI passes.
- No PR was merged and no deployment was initiated by this audit.

## Live Supabase read-only findings

Project `Avio Cloud` (`pplamrgldcnslslmhdoo`) reported `ACTIVE_HEALTHY`.

### Security
- Current Security Advisor check completed.
- Four authenticated-callable SECURITY DEFINER helpers remain flagged: `commission_payment_is_settled(uuid)`, `get_current_affiliate_id()`, `get_current_client_id()` and `is_admin()`. Project Master source review records pinned search paths, identity-scoped bodies and no anon EXECUTE grants. These are intentional RLS/application helpers; do not blanket-revoke. Continue negative caller/role testing.
- Advisor reports 18 RLS-enabled public tables with no policies. This includes server-owned operational tables and Website Studio tables. RLS enabled/no policy is not itself proof of safety: direct table grants for the newer Website Studio tables were not rechecked in this run because production SQL was prohibited. Keep this as a verification item; do not add policies merely to silence the Advisor.
- Leaked-password protection remains disabled. The current Supabase Free plan does not include the native feature; no upgrade or Auth configuration change was attempted.
- No Supabase Edge Functions are currently listed.

### Performance and health
- Performance Advisor completed with 22 multiple-permissive-policy warnings and 93 unused-index informational findings.
- These are not proof of access-control defects. No policy consolidation or index removal was attempted; doing so requires query-plan and authorization-equivalence evidence.
- Health Advisor completed with no findings.

## Application source and regression evidence

The PR #186 CI run executed the regression chain until the Website Builder contract assertion failed. Before that failure, the following suites completed successfully on the pre-correction PR #186 head:

- Paystack configuration and webhook-secret checks; financial integrity and payment security tests.
- Strict portal authentication and admin security tests.
- CRM correction/atomicity tests.
- Client tenant isolation, invoice/project ownership and private document signed-URL visibility tests.
- Affiliate login/profile and commission-reversal fail-closed tests.
- Resend webhook lifecycle and email outbox hardening tests.
- Recurring-payment engine tests.

This is repository/mock/HTTP regression evidence, not live provider transaction, payout, email-delivery or authenticated production-browser evidence. The entire chain did not pass because the later Website Builder contract assertion failed. The updated PR #186 head still needs a fresh full run.


## Additional source-level boundary review

- Express captures the original request bytes in `req.rawBody` during JSON parsing. Paystack webhook verification consumes those raw bytes and uses HMAC-SHA512 with constant-time comparison; the handler records webhook idempotency before settlement paths. No webhook was replayed or sent.
- Portal authentication verifies the bearer token with Supabase Auth, resolves the profile/available roles server-side, and applies explicit admin/affiliate/client guards. Affiliate access requires canonical `Approved` status and a linked affiliate ID.
- Client document retrieval filters by the authenticated client profile ID and visibility flag before issuing 15-minute signed URLs. Invoice/project queries are also client-scoped. This remains source/mock-test evidence; no private customer document was opened.
- Email outbox delivery uses a conditional processing claim, a timestamp fencing token, a bounded provider timeout, retry scheduling and stale-worker recovery. The Resend lifecycle tests exercise duplicate events and compare-and-set conflict recovery.
- Affiliate commission reversal and manual EFT payout use database RPC paths with idempotency keys. Banking account numbers are encrypted with the dedicated `ENCRYPTION_SECRET` in production and masked through the decrypt-and-mask helper. No bank data was read and no payout was performed.
- CRM stage history and lead conversion use atomic database RPC paths; the existing regression suite passed these mocked/HTTP cases before the Website Builder contract assertion stopped the run.

## Payments, affiliates, CRM and email

- Paystack source tests cover key-environment consistency, signed webhook secret handling, atomic invoice settlement, idempotency and failure-closed checkout behaviour. No real or test-mode transaction was initiated in this audit.
- Client portal tests cover authenticated role separation, client-scoped invoices/projects, and visible-document ownership before signed URL issuance. Live cross-account browser acceptance remains outstanding.
- Affiliate tests cover role/login separation, protected profile fields and reversal-ledger read failure. Bank details, payouts and real transfers were not accessed or performed.
- CRM regression tests cover canonical pipeline mapping, role guards, invitation/conversion separation and atomic stage-history behaviour. No live CRM records were changed.
- Resend tests cover outbox retry scheduling, bounded provider requests, event signature/deduplication and delivery-state precedence. No customer email was sent.
- The backup workflow appeared in the PR #185 run list, but its only completed job was “Validate backup scripts and workflow syntax”; the “Encrypted backup and isolated restore drill” job was skipped. No backup or restore ran. Backups remain paused.

## Hosting constraints and operational fit

- Vercel Hobby remains the required target. Current official limits include 100 GB fast data transfer, 1,000,000 function invocations, 2 build vCPUs, a 300-second function maximum and one concurrent deployment. Exceeding most free-tier allowances pauses that feature until its usage window resets. See [Vercel Hobby plan](https://vercel.com/docs/plans/hobby) (page updated 12 November 2026).
- Supabase Free currently lists 500 MB database size, 1 GB file storage, 5 GB egress and automatic pausing after one week of inactivity; it does not include automatic backups. See [Supabase pricing](https://supabase.com/pricing).
- No plan upgrades were requested or made.


## Vercel read-only release check (2 January 2027)

- Project `aviocloud` was inspected without reading environment-variable values or changing settings.
- Latest observed production deployment is READY: `dpl_C3ZGr14kfCYHcFQ3cHPnC5B7rT2f`, source `main` at `5199dc712b5a347705ef4f0f7dbe2730ab495e79`, aliases `www.aviocloud.space`, `aviocloud.vercel.app` and `aviocloud.space`, with no alias error. This is the existing production release, not a deployment created by this audit.
- Latest observed preview deployment is READY but stale relative to PR #185: `dpl_FZkDzFYzwvpYqhByFWAYMpk7nHHR`, source `integration/website-studio-2-1-reconciled-2026-12-31` at `665d028047fae733272b05121cacf17579d80504`, target `null`, with only a Vercel preview hostname. It is not the exact PR #185 head and cannot satisfy exact-head preview acceptance.
- Vercel project SSO protection is enabled for all deployments except custom domains. No access setting was changed. A fresh preview acceptance path must account for this protection without weakening it.
- No deployment, promotion, rollback, cancellation or Vercel configuration change was performed.

## Outstanding blockers and next steps

1. Obtain a fresh exact-head CI run for PR #186 and require all regression, browser and build jobs to pass. Then finish PR #185's exact-head Playwright/build validation.
2. Complete authenticated preview acceptance for Website Studio: canvas interactions, autosave/recovery, responsive layout, reusable components, global-part editing and per-site isolation. A CI pass alone is not manual acceptance.
3. Recheck the 18 no-policy tables' direct grants and the four SECURITY DEFINER helper call paths through approved read-only evidence or isolated tests. Do not change production grants, policies or functions in this run.
4. Complete Paystack test-mode lifecycle verification only under an approved test plan; verify live/test environment status without exposing key values. No charge/refund/payout.
5. Complete client/affiliate browser journeys, private document download checks, CRM role/record boundaries and Resend delivery verification using controlled test recipients only when separately authorised.
6. Keep migration versions 0001–0013 deferred. No migration repair, SQL application, backup setup or deployment until separately authorised.
7. Reassess Vercel Hobby and Supabase Free resource headroom before launch; do not upgrade without approval.

**Disposition:** Readiness work continues. The current evidence is insufficient for a launch or production release decision. No production change was made.
